// Capa de datos. Interfaz pequeña e independiente del motor (hoy IndexedDB).

const NOMBRE = 'finanzas';
const VERSION_BD = 3;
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
};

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
    pet.onsuccess = () => { conexion = pet.result; ok(conexion); };
    pet.onerror = () => mal(pet.error);
  });
}

function prom(pet) {
  return new Promise((ok, mal) => { pet.onsuccess = () => ok(pet.result); pet.onerror = () => mal(pet.error); });
}

function fin(tx) {
  return new Promise((ok, mal) => { tx.oncomplete = () => ok(); tx.onerror = () => mal(tx.error); tx.onabort = () => mal(tx.error); });
}

export async function obtener(almacen, id) {
  const bd = await abrir();
  return prom(bd.transaction(almacen).objectStore(almacen).get(id));
}

export async function todos(almacen, indice, valor) {
  const bd = await abrir();
  const al = bd.transaction(almacen).objectStore(almacen);
  return prom(indice ? al.index(indice).getAll(valor) : al.getAll());
}

export async function contar(almacen) {
  const bd = await abrir();
  return prom(bd.transaction(almacen).objectStore(almacen).count());
}

export async function guardar(almacen, ...registros) {
  const bd = await abrir();
  const tx = bd.transaction(almacen, 'readwrite');
  for (const r of registros) tx.objectStore(almacen).put(r);
  return fin(tx);
}

export async function borrar(almacen, id) {
  const bd = await abrir();
  const tx = bd.transaction(almacen, 'readwrite');
  tx.objectStore(almacen).delete(id);
  return fin(tx);
}

// Importación atómica: el lote y sus movimientos se guardan juntos o nada.
export async function guardarLote(lote, movimientos) {
  const bd = await abrir();
  const tx = bd.transaction(['lotes', 'movimientos'], 'readwrite');
  tx.objectStore('lotes').put(lote);
  for (const m of movimientos) tx.objectStore('movimientos').put({ ...m, lote: lote.id });
  return fin(tx);
}

// Deshacer un lote: borra sus movimientos y el propio lote.
export async function deshacerLote(idLote) {
  const bd = await abrir();
  const ids = await prom(bd.transaction('movimientos').objectStore('movimientos').index('lote').getAllKeys(idLote));
  const tx = bd.transaction(['lotes', 'movimientos'], 'readwrite');
  for (const id of ids) tx.objectStore('movimientos').delete(id);
  tx.objectStore('lotes').delete(idLote);
  return fin(tx);
}

export async function vaciar(almacen) {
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

// Restaura una copia. modo 'reemplazar' vacía antes; 'fusionar' solo añade lo que falta.
export async function restaurar(datos, modo) {
  const bd = await abrir();
  const nombres = Object.keys(ALMACENES).filter((a) => Array.isArray(datos[a]));
  const existentes = {};
  if (modo === 'fusionar') for (const a of nombres) existentes[a] = new Set(await prom(bd.transaction(a).objectStore(a).getAllKeys()));
  const tx = bd.transaction(nombres, 'readwrite');
  let n = 0;
  for (const a of nombres) {
    const al = tx.objectStore(a);
    if (modo === 'reemplazar') al.clear();
    const clave = ALMACENES[a].keyPath;
    for (const r of datos[a]) {
      if (modo === 'fusionar' && existentes[a].has(r[clave])) continue;
      al.put(r);
      n++;
    }
  }
  await fin(tx);
  return n;
}
