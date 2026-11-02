// Puente entre el motor de categorización y la base de datos.
import * as db from './db.js';
import { CATALOGO, conTonos } from './categorias.js';
import { categorizar, aplicar, historialDe, detectarTitular } from './categorizar.js';
import { entrenar, evaluar } from './modelo.js';

export async function sembrarCategorias() {
  if ((await db.contar('categorias')) === 0) await db.guardar('categorias', ...CATALOGO);
}

export async function categorias() {
  return (await db.todos('categorias')).map(conTonos).sort((a, b) => a.orden - b.orden);
}

export async function contexto(extra = []) {
  const movs = await db.todos('movimientos');
  const todos = movs.concat(extra);
  let titular = (await db.obtener('ajustes', 'titular'))?.valor ?? null;
  if (!titular) {
    titular = detectarTitular(todos);
    if (titular) await db.guardar('ajustes', { clave: 'titular', valor: titular });
  }
  const comercios = await db.todos('comercios');
  const alias = new Map(comercios.filter((c) => c.nombre).map((c) => [c.id, c.nombre]));
  const unir = new Map(comercios.filter((c) => c.uneA).map((c) => [c.id, c.uneA]));
  const reglas = await db.todos('reglas');
  const aprendizaje = (await db.obtener('ajustes', 'aprendizaje'))?.valor || null;
  return { reglas, modelo: modeloDe(movs), aprendizaje, excel: reglas.filter((x) => x.origen === 'excel'), historial: historialDe(movs), titular, alias, unir };
}

// Categoriza movimientos nuevos antes de guardarlos.
export async function categorizarNuevos(nuevos) {
  await consolidarImplicitos().catch(() => {});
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
  await aprender([m], categoria);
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
  await aprender(movs, categoria);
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

// B-074: categorías más usadas en los últimos 30 días (por fecha de cambio o, si no hay, por fecha del movimiento).
export async function categoriasRecientes(n = 4) {
  const movs = await db.todos('movimientos');
  const desde = Date.now() - 30 * 86400000;
  const ultimaFecha = movs.reduce((a, m) => (m.fecha > a ? m.fecha : a), '');
  const desdeFecha = ultimaFecha ? new Date(Date.parse(ultimaFecha) - 30 * 86400000).toISOString().slice(0, 10) : '';
  const cuenta = new Map();
  for (const m of movs) {
    if (!m.categoria) continue;
    if ((m.revisado && (m.actualizado || 0) >= desde) || m.fecha >= desdeFecha) cuenta.set(m.categoria, (cuenta.get(m.categoria) || 0) + (m.revisado ? 2 : 1));
  }
  return [...cuenta.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]);
}

// B-065: unir varios comercios en uno (sus movimientos, reglas y los que se importen después).
export async function unirComercios(origenes, destino, nombre) {
  const movs = (await db.todos('movimientos')).filter((m) => origenes.includes(m.comercio) || m.comercio === destino);
  const previos = movs.map((m) => ({ ...m }));
  const comPrevios = (await Promise.all([...origenes, destino].map((c) => db.obtener('comercios', c)))).filter(Boolean);
  const reglaDestino = await db.obtener('reglas', 'u:' + destino);
  const reglasOrigen = (await Promise.all(origenes.map((c) => db.obtener('reglas', 'u:' + c)))).filter(Boolean);
  for (const o of origenes) if (o !== destino) await db.guardar('comercios', { id: o, uneA: destino });
  await db.guardar('comercios', { id: destino, nombre });
  let reglaCopiada = null;
  if (!reglaDestino && reglasOrigen.length) {
    reglaCopiada = { ...reglasOrigen[0], id: 'u:' + destino, clave: destino };
    delete reglaCopiada.actualizado;
    await db.guardar('reglas', reglaCopiada);
  }
  if (movs.length) await db.guardar('movimientos', ...movs.map((m) => ({ ...m, comercio: destino, nombre })));
  await recategorizarPendientes();
  return { n: movs.length, deshacer: async () => {
    if (previos.length) await db.guardar('movimientos', ...previos);
    for (const o of origenes) if (o !== destino) await db.borrar('comercios', o);
    await db.borrar('comercios', destino);
    for (const c of comPrevios) await db.guardar('comercios', c);
    if (reglaCopiada) await db.borrar('reglas', 'u:' + destino);
    await recategorizarPendientes();
  } };
}

// Posibles duplicados: comercios cuya primera palabra (4+ letras) coincide. Destino = palabras comunes.
export function sugerirUniones(claves) {
  const grupos = new Map();
  for (const c of claves) {
    const p = c.split(' ')[0];
    if (p.length < 4 || /^(BIZUM|TRANSFERENCIA|CAFE|BAR|RESTAURANTE|HOTEL|PANADERIA|FARMACIA|ESTANCO|SUPERMERCADO|TIENDA|LA|EL|LES|LOS|LAS)$/.test(p)) continue;
    (grupos.get(p) || grupos.set(p, []).get(p)).push(c);
  }
  const salida = [];
  for (const lista of grupos.values()) {
    if (lista.length < 2) continue;
    const partes = lista.map((c) => c.split(' '));
    const comun = [];
    for (let i = 0; i < Math.min(...partes.map((x) => x.length)); i++) {
      if (partes.every((x) => x[i] === partes[0][i])) comun.push(partes[0][i]); else break;
    }
    salida.push({ claves: lista.sort(), destino: comun.join(' ') });
  }
  return salida;
}

// ── B-087 / B-089: modelo y autoajuste ─────────────────────────────────────
let modeloCache = { firma: null, modelo: null };
function modeloDe(movs) {
  const conf = movs.filter((m) => m.revisado && m.categoria);
  const firma = conf.length + ':' + conf.reduce((x, m) => Math.max(x, m.actualizado || 0), 0);
  if (modeloCache.firma !== firma) modeloCache = { firma, modelo: entrenar(conf) };
  return modeloCache.modelo;
}

const MUESTRAS_MAX = 400;
const OBJETIVO = 0.95;

// Umbral para asignar sola: el menor que, con lo confirmado, acierta al menos el 95 % (mínimo 15 casos).
export function calcularUmbral(muestras, objetivo = OBJETIVO) {
  for (let t = 0.6; t <= 0.981; t += 0.02) {
    const sobre = muestras.filter(([p]) => p >= t);
    if (sobre.length < 15) break;
    const ok = sobre.filter(([, a]) => a).length / sobre.length;
    if (ok >= objetivo) return Math.round(t * 100) / 100;
  }
  return 0.85;
}

// Registra lo que confirmas: qué fuente acertó y con qué probabilidad venía la propuesta.
export async function aprender(movs, categoria) {
  const prev = (await db.obtener('ajustes', 'aprendizaje'))?.valor || { fuentes: {}, muestras: [], umbral: 0.85 };
  const fuentes = { ...prev.fuentes };
  const muestras = prev.muestras.slice();
  for (const m of movs) {
    for (const [f, c] of Object.entries(m.fuentes || {})) {
      const s = fuentes[f] || { a: 0, t: 0 };
      fuentes[f] = { a: s.a + (c === categoria ? 1 : 0), t: s.t + 1 };
    }
    const propuesta = m.categoria || m.sugerencia;
    if (typeof m.prob === 'number' && propuesta) muestras.push([m.prob, propuesta === categoria]);
  }
  const recortadas = muestras.slice(-MUESTRAS_MAX);
  await db.guardar('ajustes', { clave: 'aprendizaje', valor: { fuentes, muestras: recortadas, umbral: calcularUmbral(recortadas) } });
}

// Lo asignado solo y no corregido en 14 días cuenta como acierto (una vez).
export async function consolidarImplicitos(hoy = new Date().toISOString().slice(0, 10)) {
  const limite = new Date(Date.parse(hoy) - 14 * 86400000).toISOString().slice(0, 10);
  const movs = (await db.todos('movimientos')).filter((m) => !m.aprendido && !m.revisado && m.categoria && typeof m.prob === 'number' && m.fecha <= limite);
  if (!movs.length) return 0;
  const prev = (await db.obtener('ajustes', 'aprendizaje'))?.valor || { fuentes: {}, muestras: [], umbral: 0.85 };
  const muestras = prev.muestras.concat(movs.map((m) => [m.prob, true])).slice(-MUESTRAS_MAX);
  await db.guardar('ajustes', { clave: 'aprendizaje', valor: { ...prev, muestras, umbral: calcularUmbral(muestras) } });
  await db.guardar('movimientos', ...movs.map((m) => ({ ...m, aprendido: true })));
  return movs.length;
}

export async function estadoAprendizaje() {
  const ap = (await db.obtener('ajustes', 'aprendizaje'))?.valor || { fuentes: {}, muestras: [], umbral: 0.85 };
  const movs = await db.todos('movimientos');
  return { ...ap, evaluacion: evaluar(movs), entrenados: modeloDe(movs).n };
}

// Enlaza un ingreso con el gasto que devuelve y marca el gasto como compartido.
// B-086
export async function enlazarDevolucion(ingreso, sug) {
  const g = await db.obtener('movimientos', sug.gasto.id);
  if (!g.compartido && sug.personas > 1) await db.guardar('movimientos', { ...g, compartido: { personas: sug.personas }, partes: null });
  await db.guardar('movimientos', { ...ingreso, reembolsa: g.id, categoria: g.categoria || 'reembolsos', sugerencia: null, revisado: true, confianza: 'alta', motivo: 'reembolso' });
}

// B-095: guardar una separación hecha en Revisar. cambios: [{ m, categoria }] o [{ m, partes: [{ categoria, importe }] }].
export async function guardarSeparacion(cambios) {
  const previos = cambios.map((c) => ({ ...c.m }));
  for (const c of cambios) if (c.categoria) await aprender([c.m], c.categoria);
  const base = { sugerencia: null, revisado: true, confianza: 'alta', motivo: 'usuario' };
  await db.guardar('movimientos', ...cambios.map((c) => (c.partes
    ? { ...c.m, ...base, partes: c.partes, categoria: c.partes[0].categoria }
    : { ...c.m, ...base, categoria: c.categoria, partes: null })));
  await recategorizarPendientes();
  return { deshacer: async () => { await db.guardar('movimientos', ...previos); await recategorizarPendientes(); } };
}
