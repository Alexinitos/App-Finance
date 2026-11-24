// Capa de datos. Interfaz pequeña e independiente del motor (hoy IndexedDB).

const NOMBRE = 'finanzas';
const VERSION_BD = 6;
export const ESQUEMA = VERSION_BD; // número de esquema de las copias
export const ALMACENES = {
  cuentas: { keyPath: 'id' },
  movimientos: { keyPath: 'id', indices: { fecha: 'fecha', lote: 'lote', categoria: 'categoria' } },
  categorias: { keyPath: 'id' },
  reglas: { keyPath: 'id' },
  lotes: { keyPath: 'id' },
  presupuestos: { keyPath: 'id' },
  ajustes: { keyPath: 'clave' },
  // v0.5
  recurrentes: { keyPath: 'id' },
  saldos: { keyPath: 'id', indices: { cuenta: 'cuenta' } },
  objetivos: { keyPath: 'id' },
  // v0.8
  ideas: { keyPath: 'id' },
  comercios: { keyPath: 'id' },
  // v2.0: lápidas de lo borrado, para fusionar copias sin resucitar datos
  lapidas: { keyPath: 'id' },
  // v2.2 (esquema 5): inversiones (operaciones de compra y venta) y precios guardados de cada activo
  operaciones: { keyPath: 'id', indices: { isin: 'isin', lote: 'lote' } },
  precios: { keyPath: 'id' },
  // v2.9 (esquema 6, B-041): fotos de tickets y facturas (PDF) de cada movimiento, como data URL
  adjuntos: { keyPath: 'id', indices: { movimiento: 'movimiento' } },
};
// Almacenes pesados: no se guardan en la caché de lecturas.
const SIN_CACHE = new Set(['adjuntos']);

let conexion = null;

export function abrir() {
  if (conexion) return Promise.resolve(conexion);
  return new Promise((ok, mal) => {
    const pet = indexedDB.open(NOMBRE, VERSION_BD);
    pet.onupgradeneeded = () => {
      const bd = pet.result;
      for (const [nombre, def] of Object.entries(ALMACENES)) {
        if (bd.objectStoreNames.contains(nombre)) continue;
        const al = bd.createObjectStore(nombre, { keyPath: def.keyPath });
        for (const [ind, ruta] of Object.entries(def.indices || {})) al.createIndex(ind, ruta);
      }
    };
    pet.onsuccess = () => {
      conexion = pet.result;
      // Otra pestaña con una versión nueva de la app sube el esquema: esta cede la conexión.
      conexion.onversionchange = () => { conexion.close(); conexion = null; };
      ok(conexion);
    };
    pet.onerror = () => mal(pet.error);
  });
}

function prom(pet) {
  return new Promise((ok, mal) => { pet.onsuccess = () => ok(pet.result); pet.onerror = () => mal(pet.error); });
}

function fin(tx) {
  const almacenes = [...tx.objectStoreNames];
  return new Promise((ok, mal) => {
    tx.oncomplete = () => { invalidar(...almacenes); ok(); };
    tx.onerror = () => { invalidar(...almacenes); mal(tx.error); };
    tx.onabort = () => { invalidar(...almacenes); mal(tx.error); };
  });
}

export async function obtener(almacen, id) {
  const bd = await abrir();
  return prom(bd.transaction(almacen).objectStore(almacen).get(id));
}

// Caché en memoria de las lecturas completas: varias pantallas leen los mismos movimientos al pintar.
// Se invalida en cada escritura del almacén. Se devuelve una copia del array (los objetos se comparten).
const cache = new Map();
const invalidar = (...almacenes) => { for (const a of almacenes) cache.delete(a); };

export async function todos(almacen, indice, valor) {
  if (indice) {
    const bd = await abrir();
    return prom(bd.transaction(almacen).objectStore(almacen).index(indice).getAll(valor));
  }
  if (SIN_CACHE.has(almacen)) return abrir().then((bd) => prom(bd.transaction(almacen).objectStore(almacen).getAll()));
  if (!cache.has(almacen)) {
    const p = abrir().then((bd) => prom(bd.transaction(almacen).objectStore(almacen).getAll()));
    cache.set(almacen, p);
    p.catch(() => cache.delete(almacen));
  }
  return (await cache.get(almacen)).slice();
}

// Valores distintos de un índice, sin leer los registros (p. ej. qué movimientos tienen adjuntos).
export async function clavesIndice(almacen, indice) {
  const bd = await abrir();
  return new Promise((ok, mal) => {
    const vistos = new Set();
    const pet = bd.transaction(almacen).objectStore(almacen).index(indice).openKeyCursor(null, 'nextunique');
    pet.onsuccess = () => { const c = pet.result; if (!c) return ok(vistos); vistos.add(c.key); c.continue(); };
    pet.onerror = () => mal(pet.error);
  });
}

export async function contar(almacen) {
  const bd = await abrir();
  return prom(bd.transaction(almacen).objectStore(almacen).count());
}

// Cada registro guardado lleva la fecha de su último cambio (para fusionar copias).
const sello = (r) => ({ ...r, actualizado: Date.now() });
const lapida = (almacen, clave) => ({ id: `${almacen}|${clave}`, almacen, clave, fecha: Date.now() });

export async function guardar(almacen, ...registros) {
  invalidar(almacen);
  const bd = await abrir();
  const tx = bd.transaction(almacen, 'readwrite');
  for (const r of registros) tx.objectStore(almacen).put(almacen === 'lapidas' ? r : sello(r));
  return fin(tx);
}

// Guarda solo los registros que nadie ha cambiado desde que se leyeron (mismo «actualizado»), comprobando y
// guardando en la misma transacción. Para procesos en segundo plano (recategorizar) que no deben pisar lo que
// el usuario acaba de confirmar. originales: Map id → registro leído. Devuelve cuántos guardó.
export async function guardarSiNoCambia(almacen, registros, originales, clave = 'id') {
  invalidar(almacen);
  const bd = await abrir();
  const tx = bd.transaction(almacen, 'readwrite');
  const st = tx.objectStore(almacen);
  let n = 0;
  for (const r of registros) {
    const pet = st.get(r[clave]);
    pet.onsuccess = () => {
      const ahora = pet.result;
      const antes = originales.get(r[clave]);
      if (ahora && antes && (ahora.actualizado || 0) === (antes.actualizado || 0)) { st.put(sello(r)); n++; }
    };
  }
  await fin(tx);
  return n;
}

export async function borrar(almacen, id) {
  invalidar(almacen, 'lapidas');
  const bd = await abrir();
  const tx = bd.transaction([almacen, 'lapidas'], 'readwrite');
  tx.objectStore(almacen).delete(id);
  tx.objectStore('lapidas').put(lapida(almacen, id));
  return fin(tx);
}

// Importación atómica: el lote y sus movimientos se guardan juntos o nada. B-119: los provisionales casados
// se quitan (con lápida) y se guardan en el lote para devolverlos si se deshace.
export async function guardarLote(lote, movimientos, operaciones = [], casados = []) {
  invalidar('lotes', 'movimientos', 'operaciones', 'lapidas');
  const bd = await abrir();
  const tx = bd.transaction(['lotes', 'movimientos', 'operaciones', 'lapidas'], 'readwrite');
  tx.objectStore('lotes').put(sello(casados.length ? { ...lote, casados } : lote));
  for (const m of movimientos) tx.objectStore('movimientos').put(sello({ ...m, lote: lote.id }));
  for (const o of operaciones) tx.objectStore('operaciones').put(sello({ ...o, lote: lote.id }));
  for (const p of casados) { tx.objectStore('movimientos').delete(p.id); tx.objectStore('lapidas').put(lapida('movimientos', p.id)); }
  return fin(tx);
}

// Deshacer un lote: borra sus movimientos y el propio lote (dejando lápidas) y devuelve los provisionales casados.
export async function deshacerLote(idLote) {
  invalidar('lotes', 'movimientos', 'operaciones', 'lapidas');
  const bd = await abrir();
  const ids = await prom(bd.transaction('movimientos').objectStore('movimientos').index('lote').getAllKeys(idLote));
  const ops = await prom(bd.transaction('operaciones').objectStore('operaciones').index('lote').getAllKeys(idLote));
  const lote = await prom(bd.transaction('lotes').objectStore('lotes').get(idLote));
  const tx = bd.transaction(['lotes', 'movimientos', 'operaciones', 'lapidas'], 'readwrite');
  for (const p of lote?.casados || []) tx.objectStore('movimientos').put(sello(p)); // vuelven los provisionales
  for (const id of ids) { tx.objectStore('movimientos').delete(id); tx.objectStore('lapidas').put(lapida('movimientos', id)); }
  for (const id of ops) { tx.objectStore('operaciones').delete(id); tx.objectStore('lapidas').put(lapida('operaciones', id)); }
  tx.objectStore('lotes').delete(idLote);
  tx.objectStore('lapidas').put(lapida('lotes', idLote));
  return fin(tx);
}

export async function vaciar(almacen) {
  invalidar(almacen);
  const bd = await abrir();
  const tx = bd.transaction(almacen, 'readwrite');
  tx.objectStore(almacen).clear();
  return fin(tx);
}

// Todo el contenido, para la copia de seguridad.
export async function volcar() {
  const datos = {};
  for (const a of Object.keys(ALMACENES)) datos[a] = await todos(a);
  return datos;
}

// Restaura una copia.
// 'reemplazar': vacía y carga la copia.
// 'fusionar': por cada registro gana el cambio más reciente; una lápida solo borra lo que es anterior a ella.
export async function restaurar(datos, modo) {
  invalidar(...Object.keys(ALMACENES));
  const bd = await abrir();
  const nombres = Object.keys(ALMACENES).filter((a) => Array.isArray(datos[a]));
  if (!nombres.includes('lapidas')) nombres.push('lapidas');
  const locales = {};
  if (modo === 'fusionar') for (const a of nombres) locales[a] = new Map((await prom(bd.transaction(a).objectStore(a).getAll())).map((r) => [r[ALMACENES[a].keyPath], r]));
  const tx = bd.transaction(nombres, 'readwrite');
  let n = 0;
  if (modo === 'reemplazar') {
    for (const a of nombres) {
      const al = tx.objectStore(a);
      al.clear();
      for (const r of datos[a] || []) { al.put(r); n++; }
    }
    await fin(tx);
    return n;
  }
  // Lápidas de ambos lados (la más reciente de cada registro).
  const lapidas = new Map(locales.lapidas);
  for (const l of datos.lapidas || []) if (!lapidas.has(l.id) || lapidas.get(l.id).fecha < l.fecha) lapidas.set(l.id, l);
  for (const a of nombres) {
    if (a === 'lapidas') continue;
    const al = tx.objectStore(a);
    const clave = ALMACENES[a].keyPath;
    for (const r of datos[a] || []) {
      const id = r[clave];
      const lap = lapidas.get(`${a}|${id}`);
      if (lap && (r.actualizado || 0) <= lap.fecha) continue; // borrado después de este cambio
      const local = locales[a].get(id);
      if (local && (local.actualizado || 0) >= (r.actualizado || 0)) continue; // lo de aquí es igual o más reciente
      al.put(r);
      n++;
    }
    // Lápidas de la copia que borran registros de aquí más antiguos que ellas.
    for (const [id, local] of locales[a]) {
      const lap = lapidas.get(`${a}|${id}`);
      if (lap && (local.actualizado || 0) < lap.fecha) { al.delete(id); n++; }
    }
  }
  const alL = tx.objectStore('lapidas');
  for (const l of lapidas.values()) alL.put(l);
  await fin(tx);
  return n;
}
