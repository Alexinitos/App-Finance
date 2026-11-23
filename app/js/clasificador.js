// Puente entre el motor de categorización y la base de datos.
import * as db from './db.js';
import { CATALOGO, conTonos, GRUPOS_BASE, GRUPO_V24, NOMBRE_ANTERIOR, NUEVAS_V24, GRUPO_ANTERIOR, grupoPorTipo, tonosDe } from './categorias.js';
import { categorizar, aplicar, memoriaDe, detectarTitular } from './categorizar.js';
import { entrenar } from './modelo.js';
import { medir, calcularUmbral, conUmbral } from './medir.js';

export { calcularUmbral };

export async function sembrarCategorias() {
  if ((await db.contar('categorias')) === 0) await db.guardar('categorias', ...CATALOGO);
  await migrarGrupos();
}

// B-122: grupos (editables en Ajustes › Categorías). Sin guardar aún, los de serie.
export async function grupos() {
  const g = (await db.obtener('ajustes', 'grupos'))?.valor;
  return (Array.isArray(g) && g.length ? g : GRUPOS_BASE).slice().sort((a, b) => a.orden - b.orden);
}
export async function guardarGrupos(lista) {
  await db.guardar('ajustes', { clave: 'grupos', valor: lista.map((g, orden) => ({ ...g, orden })) });
}

// B-122: migración idempotente (también al cargar una copia antigua). Cada categoría pasa a un grupo nuevo;
// los nombres del catálogo anterior que cambian se renombran si el usuario no los tocó; se añaden las subcategorías nuevas
// (salvo que se hubieran borrado) y el presupuesto por categoría se suma en el de su grupo.
export async function migrarGrupos() {
  const lista = await grupos();
  if (!(await db.obtener('ajustes', 'grupos'))) await guardarGrupos(lista);
  const ids = new Set(lista.map((g) => g.id));
  const cats = await db.todos('categorias');
  const cambiadas = [];
  for (const c of cats) {
    if (ids.has(c.grupo)) continue;
    const grupo = GRUPO_V24[c.id] || GRUPO_ANTERIOR[c.grupo] || grupoPorTipo(c.tipo);
    const n = { ...c, grupo: ids.has(grupo) ? grupo : grupoPorTipo(c.tipo) };
    if (NOMBRE_ANTERIOR[c.id] && c.nombre === NOMBRE_ANTERIOR[c.id]) n.nombre = CATALOGO.find((x) => x.id === c.id).nombre;
    cambiadas.push(n);
  }
  if (cambiadas.length) {
    const lapidas = new Set((await db.todos('lapidas')).map((l) => l.id));
    const hay = new Set(cats.map((c) => c.id));
    const nuevas = CATALOGO.filter((c) => NUEVAS_V24.includes(c.id) && !hay.has(c.id) && !lapidas.has('categorias|' + c.id))
      .map((c) => ({ ...c, orden: 100 + c.orden }));
    await db.guardar('categorias', ...cambiadas, ...nuevas);
  }
  if (!(await db.obtener('ajustes', 'presupuestoGrupos'))?.valor) {
    const todas = await db.todos('categorias');
    const grupoDe = new Map(todas.map((c) => [c.id, c.grupo]));
    const pres = await db.todos('presupuestos');
    if (!pres.some((p) => String(p.id).startsWith('g:'))) {
      const suma = new Map();
      for (const p of pres) { const g = grupoDe.get(p.id); if (g) suma.set(g, (suma.get(g) || 0) + p.importe); }
      if (suma.size) await db.guardar('presupuestos', ...[...suma].map(([g, importe]) => ({ id: 'g:' + g, importe })));
    }
    await db.guardar('ajustes', { clave: 'presupuestoGrupos', valor: true });
  }
}

// Categorías con el nombre y el color de su grupo (el color lo da el grupo), ordenadas por grupo.
export async function categorias() {
  const gs = await grupos();
  const porId = new Map(gs.map((g) => [g.id, g]));
  return (await db.todos('categorias')).map(conTonos).map((c) => {
    const g = porId.get(c.grupo) || porId.get(grupoPorTipo(c.tipo)) || gs[gs.length - 1];
    const [fondo, tinta] = tonosDe(g.color);
    return { ...c, grupo: g.id, grupoNombre: g.nombre, fondo, tinta, ordenGrupo: g.orden };
  }).sort((a, b) => (a.ordenGrupo - b.ordenGrupo) || (a.orden - b.orden));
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
  const mesSiguiente = (await db.obtener('ajustes', 'mesSiguiente'))?.valor || [];
  return { reglas, modelo: modeloDe(movs), aprendizaje, excel: reglas.filter((x) => x.origen === 'excel'), ...memoriaDe(movs), titular, alias, unir, mesSiguiente };
}

// B-128: «hacerlo siempre»: lo de este comercio que llega a partir de un día cuenta en el mes siguiente.
export function ajustarMes(m, reglas = []) {
  if (m.mesCuentaManual) return m;
  const r = reglas.find((x) => x.comercio === m.comercio);
  if (!r) return m;
  const dia = Number(m.fecha.slice(8));
  const [a, mm] = m.fecha.slice(0, 7).split('-').map(Number);
  const siguiente = new Date(Date.UTC(a, mm, 1)).toISOString().slice(0, 7);
  return { ...m, mesCuenta: dia >= r.desdeDia ? siguiente : null };
}

// Categoriza movimientos nuevos antes de guardarlos.
export async function categorizarNuevos(nuevos) {
  await consolidarImplicitos().catch(() => {});
  await calibrar().catch(() => {}); // B-143
  const ctx = await contexto(nuevos);
  return nuevos.map((m) => ajustarMes(aplicar(m, categorizar(m, ctx)), ctx.mesSiguiente));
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
  // No pisa lo que el usuario haya confirmado mientras tanto (p. ej. al arrancar la app).
  if (cambiados.length) return db.guardarSiNoCambia('movimientos', cambiados, new Map(pendientes.map((m) => [m.id, m])));
  return 0;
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
// recordar: true | 'siempre' (regla general) · 'cuenta' (B-127: solo para la cuenta de estos movimientos) · false.
// dieta (B-125): true/false marca los gastos como dieta de empresa; undefined no la toca.
export async function confirmarGrupo(movs, categoria, recordar, { dieta } = {}) {
  const previos = movs.map((m) => ({ ...m }));
  await aprender(movs, categoria);
  await db.guardar('movimientos', ...movs.map((m) => ({ ...m, categoria, sugerencia: null, revisado: true, confianza: 'alta', motivo: 'usuario',
    ...(dieta !== undefined && m.importe < 0 ? { dieta: !!dieta } : {}), dietaSugerida: undefined })));
  const m = movs[0];
  const soloCuenta = recordar === 'cuenta' && m.banco;
  const idRegla = 'u:' + m.comercio + (soloCuenta ? '@' + m.banco : '');
  const previa = m.comercio ? await db.obtener('reglas', idRegla) : null;
  const general = m.comercio ? await db.obtener('reglas', 'u:' + m.comercio) : null;
  let reglaCreada = false;
  if (recordar && m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio) && !general?.preguntar) {
    await db.guardar('reglas', { id: idRegla, clave: m.comercio, categoria, origen: 'usuario', creada: new Date().toISOString(), ...(soloCuenta ? { cuenta: m.banco } : {}) });
    reglaCreada = true;
  }
  const n = await recategorizarPendientes();
  return { n, deshacer: async () => {
    await db.guardar('movimientos', ...previos);
    if (reglaCreada) { if (previa) await db.guardar('reglas', previa); else await db.borrar('reglas', idRegla); }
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
  await db.guardar('ajustes', { clave: 'aprendizaje', valor: { ...prev, fuentes, muestras: recortadas, umbral: elegirUmbral(recortadas, prev.umbralMedido) } });
}

// Lo asignado solo y no corregido en 14 días cuenta como acierto (una vez).
export async function consolidarImplicitos(hoy = new Date().toISOString().slice(0, 10)) {
  const limite = new Date(Date.parse(hoy) - 14 * 86400000).toISOString().slice(0, 10);
  const movs = (await db.todos('movimientos')).filter((m) => !m.aprendido && !m.revisado && m.categoria && typeof m.prob === 'number' && m.fecha <= limite);
  if (!movs.length) return 0;
  const prev = (await db.obtener('ajustes', 'aprendizaje'))?.valor || { fuentes: {}, muestras: [], umbral: 0.85 };
  const muestras = prev.muestras.concat(movs.map((m) => [m.prob, true])).slice(-MUESTRAS_MAX);
  await db.guardar('ajustes', { clave: 'aprendizaje', valor: { ...prev, muestras, umbral: elegirUmbral(muestras, prev.umbralMedido) } });
  await db.guardar('movimientos', ...movs.map((m) => ({ ...m, aprendido: true })));
  return movs.length;
}

// B-143: el umbral para asignar sola. Con pocas confirmaciones propias registradas (< 50), el que da la medición
// hacia atrás (lo que ya confirmaste, recategorizado como si fuera nuevo); con más, el de tus confirmaciones.
export const MUESTRAS_PROPIAS = 50;
export function elegirUmbral(muestras, umbralMedido) {
  if (muestras.length >= MUESTRAS_PROPIAS || umbralMedido == null) return calcularUmbral(muestras);
  return umbralMedido;
}

// Calibra con la medición y guarda el umbral medido (al importar y al abrir Ajustes › Aprendizaje).
export async function calibrar() {
  const ap = (await db.obtener('ajustes', 'aprendizaje'))?.valor || { fuentes: {}, muestras: [], umbral: 0.85 };
  const ctx = await contexto();
  const movs = await db.todos('movimientos');
  const medida = medir(movs, { excel: ctx.excel, titular: ctx.titular, alias: ctx.alias, unir: ctx.unir, aprendizaje: { umbral: 0.85 } });
  const umbralMedido = medida ? medida.umbralSugerido : null;
  const nuevo = { ...ap, umbralMedido, umbral: elegirUmbral(ap.muestras || [], umbralMedido) };
  if (nuevo.umbral !== ap.umbral || nuevo.umbralMedido !== ap.umbralMedido) await db.guardar('ajustes', { clave: 'aprendizaje', valor: nuevo });
  return { ap: nuevo, medida, ctx };
}

export async function estadoAprendizaje() {
  const { ap, medida, ctx } = await calibrar();
  // La medida que se enseña usa el umbral con el que la app asigna ahora.
  return { ...ap, medida: conUmbral(medida, ap.umbral), entrenados: ctx.modelo.n };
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
