// Puente entre el motor de categorización y la base de datos.
import * as db from './db.js';
import { CATALOGO } from './categorias.js';
import { categorizar, aplicar, historialDe, detectarTitular } from './categorizar.js';

export async function sembrarCategorias() {
  if ((await db.contar('categorias')) === 0) await db.guardar('categorias', ...CATALOGO);
}

export async function categorias() {
  return (await db.todos('categorias')).sort((a, b) => a.orden - b.orden);
}

export async function contexto(extra = []) {
  const movs = await db.todos('movimientos');
  const todos = movs.concat(extra);
  let titular = (await db.obtener('ajustes', 'titular'))?.valor ?? null;
  if (!titular) {
    titular = detectarTitular(todos);
    if (titular) await db.guardar('ajustes', { clave: 'titular', valor: titular });
  }
  const alias = new Map((await db.todos('comercios')).filter((c) => c.nombre).map((c) => [c.id, c.nombre]));
  const reglas = await db.todos('reglas');
  return { reglas, excel: reglas.filter((x) => x.origen === 'excel'), historial: historialDe(movs), titular, alias };
}

// Categoriza movimientos nuevos antes de guardarlos.
export async function categorizarNuevos(nuevos) {
  const ctx = await contexto(nuevos);
  return nuevos.map((m) => aplicar(m, categorizar(m, ctx)));
}

// Recalcula los pendientes ya guardados (tras crear reglas o cargar la biblioteca).
export async function recategorizarPendientes() {
  const ctx = await contexto();
  const pendientes = (await db.todos('movimientos')).filter((m) => !m.revisado);
  const cambiados = [];
  for (const m of pendientes) {
    const n = aplicar(m, categorizar(m, ctx));
    if (n.categoria !== m.categoria || n.sugerencia !== m.sugerencia || n.comercio !== m.comercio) cambiados.push(n);
  }
  if (cambiados.length) await db.guardar('movimientos', ...cambiados);
  return cambiados.length;
}

// Confirmación del usuario (pantalla Revisar). Con recordar, crea regla y la aplica al resto.
export async function confirmar(m, categoria, recordar) {
  await db.guardar('movimientos', { ...m, categoria, sugerencia: null, revisado: true, confianza: 'alta', motivo: 'usuario' });
  const previa = m.comercio ? await db.obtener('reglas', 'u:' + m.comercio) : null;
  let reglaCreada = false;
  if (recordar && m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio) && !previa?.preguntar) {
    await db.guardar('reglas', { id: 'u:' + m.comercio, clave: m.comercio, categoria, origen: 'usuario', creada: new Date().toISOString() });
    reglaCreada = true;
  }
  const n = await recategorizarPendientes();
  // Para deshacer: el movimiento tal como estaba y la regla anterior (o ninguna).
  return { n, deshacer: async () => {
    await db.guardar('movimientos', m);
    if (reglaCreada) { if (previa) await db.guardar('reglas', previa); else await db.borrar('reglas', 'u:' + m.comercio); }
    await recategorizarPendientes();
  } };
}

// Biblioteca personal desde el Excel del usuario (hoja "Base de Mapeo": Descripción, Categoria).
export async function cargarBiblioteca(entradas) {
  const reglas = new Map();
  for (const e of entradas) reglas.set(e.clave, { id: 'x:' + e.clave, clave: e.clave, categoria: e.categoria, origen: 'excel' });
  await db.guardar('reglas', ...reglas.values());
  return { reglas: reglas.size, recategorizados: await recategorizarPendientes() };
}

// "Preguntar siempre": el comercio irá siempre a Revisar, con la última categoría como propuesta.
export async function preguntarSiempre(m, categoria) {
  await db.guardar('movimientos', { ...m, categoria, sugerencia: null, revisado: true, confianza: 'alta', motivo: 'usuario' });
  await db.guardar('reglas', { id: 'u:' + m.comercio, clave: m.comercio, categoria, origen: 'usuario', preguntar: true, creada: new Date().toISOString() });
  return recategorizarPendientes();
}

// Revisar por grupos: confirma varios movimientos iguales de una vez.
export async function confirmarGrupo(movs, categoria, recordar) {
  const previos = movs.map((m) => ({ ...m }));
  await db.guardar('movimientos', ...movs.map((m) => ({ ...m, categoria, sugerencia: null, revisado: true, confianza: 'alta', motivo: 'usuario' })));
  const m = movs[0];
  const previa = m.comercio ? await db.obtener('reglas', 'u:' + m.comercio) : null;
  let reglaCreada = false;
  if (recordar && m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio) && !previa?.preguntar) {
    await db.guardar('reglas', { id: 'u:' + m.comercio, clave: m.comercio, categoria, origen: 'usuario', creada: new Date().toISOString() });
    reglaCreada = true;
  }
  const n = await recategorizarPendientes();
  return { n, deshacer: async () => {
    await db.guardar('movimientos', ...previos);
    if (reglaCreada) { if (previa) await db.guardar('reglas', previa); else await db.borrar('reglas', 'u:' + m.comercio); }
    await recategorizarPendientes();
  } };
}

// Biblioteca: renombrar un comercio y/o fijar su categoría para todos sus movimientos.
export async function editarComercio(clave, { nombre, categoria }) {
  const movs = (await db.todos('movimientos')).filter((m) => m.comercio === clave);
  const previos = movs.map((m) => ({ ...m }));
  const aliasPrevio = await db.obtener('comercios', clave);
  const reglaPrevia = await db.obtener('reglas', 'u:' + clave);
  if (nombre !== undefined) await db.guardar('comercios', { id: clave, nombre: nombre || null });
  if (categoria) await db.guardar('reglas', { id: 'u:' + clave, clave, categoria, origen: 'usuario', creada: new Date().toISOString() });
  const cambiados = movs.map((m) => ({ ...m,
    ...(nombre ? { nombre } : {}),
    ...(categoria && !m.partes?.length ? { categoria, sugerencia: null, revisado: true, confianza: 'alta', motivo: 'regla' } : {}) }));
  if (cambiados.length) await db.guardar('movimientos', ...cambiados);
  return { n: cambiados.length, deshacer: async () => {
    if (previos.length) await db.guardar('movimientos', ...previos);
    if (aliasPrevio) await db.guardar('comercios', aliasPrevio); else await db.borrar('comercios', clave);
    if (categoria) { if (reglaPrevia) await db.guardar('reglas', reglaPrevia); else await db.borrar('reglas', 'u:' + clave); }
  } };
}
