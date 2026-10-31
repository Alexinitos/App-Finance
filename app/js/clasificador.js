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
  return { reglas: await db.todos('reglas'), historial: historialDe(movs), titular };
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
