// v0.6 Insights: cálculos puros (sin DOM) para la pestaña Análisis.
import { totales, rangoMes, mesRelativo, diasDelMes } from './calculos.js';

const anual = { semanal: 52, mensual: 12, bimestral: 6, trimestral: 4, anual: 1 };

// B-044: este mes frente a la media de los 3 anteriores (solo meses con datos).
export function comparativa(movs, tipos, mes) {
  const actual = totales(movs, tipos, ...rangoMes(mes));
  const previos = [1, 2, 3].map((d) => mesRelativo(mes, -d)).filter((m) => movs.some((x) => x.fecha.startsWith(m)));
  const sumas = new Map();
  for (const m of previos) for (const [id, v] of totales(movs, tipos, ...rangoMes(m)).gasto) sumas.set(id, (sumas.get(id) || 0) + v);
  const ids = new Set([...actual.gasto.keys(), ...sumas.keys()]);
  const filas = [];
  for (const id of ids) {
    const ahora = actual.gasto.get(id) || 0;
    const media = previos.length ? Math.round((sumas.get(id) || 0) / previos.length) : 0;
    if (Math.max(ahora, media) < 1000) continue; // menos de 10 €: ruido
    filas.push({ id, ahora, media, dif: ahora - media, pct: media ? Math.round(((ahora - media) / media) * 100) : null });
  }
  filas.sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif));
  const mediaTotal = previos.length ? Math.round(previos.reduce((s, m) => s + totales(movs, tipos, ...rangoMes(m)).gastos, 0) / previos.length) : 0;
  return { filas, meses: previos.length, total: actual.gastos, mediaTotal };
}

// B-045: gasto por mes (total o de una categoría), del más antiguo al más reciente.
export function tendencia(movs, tipos, mes, meses = 12, categoria = null) {
  const puntos = [];
  for (let i = meses - 1; i >= 0; i--) {
    const m = mesRelativo(mes, -i);
    const t = totales(movs, tipos, ...rangoMes(m));
    puntos.push({ mes: m, valor: categoria ? t.gasto.get(categoria) || 0 : t.gastos, conDatos: movs.some((x) => x.fecha.startsWith(m)) });
  }
  return puntos;
}

// B-046: tasa de ahorro = (ingresos − gastos) / ingresos. El ahorro e inversión cuentan como ahorrado.
export function tasaAhorro(movs, tipos, mes, meses = 6) {
  const salida = [];
  for (let i = meses - 1; i >= 0; i--) {
    const m = mesRelativo(mes, -i);
    const t = totales(movs, tipos, ...rangoMes(m));
    salida.push({ mes: m, ingresos: t.ingresos, ahorro: t.ingresos - t.gastos, tasa: t.ingresos > 0 ? (t.ingresos - t.gastos) / t.ingresos : null, conDatos: movs.some((x) => x.fecha.startsWith(m)) });
  }
  return salida;
}

// B-047: ritmo. Proyección lineal del gasto variable + cargos fijos que faltan este mes.
export function ritmo(movs, tipos, hoy, recurrentes = []) {
  const mes = hoy.slice(0, 7);
  const dia = Number(hoy.slice(8, 10));
  const dias = diasDelMes(mes);
  const t = totales(movs, tipos, `${mes}-01`, hoy);
  const idsFijos = new Set(recurrentes.flatMap((r) => r.ids || []));
  const fijosHechos = movs.filter((m) => idsFijos.has(m.id) && m.fecha.startsWith(mes) && m.fecha <= hoy && m.importe < 0 && tipos.get(m.categoria) === 'gasto').reduce((s, m) => s - m.importe, 0);
  const fijosPendientes = recurrentes.filter((r) => r.importe < 0 && r.proxima > hoy && r.proxima.startsWith(mes)).reduce((s, r) => s - r.importe, 0);
  const variable = t.gastos - fijosHechos;
  const proyeccion = Math.round(t.gastos + (variable / dia) * (dias - dia) + fijosPendientes);
  return { gastado: t.gastos, proyeccion, dia, dias };
}

// B-048: lo que cuestan al año los cargos fijos confirmados (solo gastos).
export function suscripcionesAlAño(recurrentes) {
  const filas = recurrentes.filter((r) => r.importe < 0).map((r) => ({ ...r, alAño: -r.importe * (anual[r.periodo] || 12) })).sort((a, b) => b.alAño - a.alAño);
  return { filas, total: filas.reduce((s, r) => s + r.alAño, 0) };
}

// B-049: gasto hormiga. Comercios con importe medio < 10 € y 4+ compras al mes de media (últimos 3 meses).
export function gastoHormiga(movs, hoy, umbral = 1000, porMes = 4) {
  const desde = new Date(Date.parse(hoy) - 90 * 86400000).toISOString().slice(0, 10);
  const grupos = new Map();
  for (const m of movs) {
    if (m.importe >= 0 || m.fecha < desde || m.fecha > hoy || !m.comercio || /^(BIZUM|TRANSFERENCIA)/.test(m.comercio)) continue;
    (grupos.get(m.comercio) || grupos.set(m.comercio, []).get(m.comercio)).push(m);
  }
  const meses = Math.max(1, Math.min(3, new Set(movs.filter((m) => m.fecha >= desde && m.fecha <= hoy).map((m) => m.fecha.slice(0, 7))).size));
  const filas = [];
  for (const [comercio, ms] of grupos) {
    const total = ms.reduce((s, m) => s - m.importe, 0);
    const media = total / ms.length;
    const vecesMes = ms.length / meses;
    if (media < umbral && vecesMes >= porMes) filas.push({ comercio, nombre: ms[0].nombre || comercio, veces: ms.length, media: Math.round(media), alAño: Math.round((total / meses) * 12), categoria: ms[ms.length - 1].categoria });
  }
  filas.sort((a, b) => b.alAño - a.alAño);
  return { filas, total: filas.reduce((s, f) => s + f.alAño, 0) };
}

// B-050: top comercios por importe y por visitas en un rango.
export function topComercios(movs, desde, hasta, n = 5) {
  const g = new Map();
  for (const m of movs) {
    if (m.importe >= 0 || m.fecha < desde || m.fecha > hasta || !m.comercio || /^(BIZUM|TRANSFERENCIA)/.test(m.comercio)) continue;
    const x = g.get(m.comercio) || g.set(m.comercio, { comercio: m.comercio, nombre: m.nombre || m.comercio, total: 0, veces: 0, categoria: m.categoria }).get(m.comercio);
    x.total -= m.importe;
    x.veces++;
  }
  const lista = [...g.values()];
  return {
    porImporte: [...lista].sort((a, b) => b.total - a.total).slice(0, n),
    porVisitas: [...lista].sort((a, b) => b.veces - a.veces || b.total - a.total).slice(0, n),
  };
}

// B-081: resumen semanal (lunes a domingo). No inventa nada: si la semana no tiene movimientos, vacia = true.
const sumarDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

export function resumenSemana(movs, tipos, lunes, presupuestoMensual = 0) {
  const domingo = sumarDias(lunes, 6);
  const t = totales(movs, tipos, lunes, domingo);
  const vacia = !movs.some((m) => m.fecha >= lunes && m.fecha <= domingo);
  const dias = Array.from({ length: 7 }, (_, i) => {
    const f = sumarDias(lunes, i);
    return { fecha: f, valor: totales(movs, tipos, f, f).gastos, conDatos: true, mes: f.slice(0, 7) };
  });
  // Semanas anteriores con datos (hasta 8) para la media.
  const previas = [];
  for (let i = 1; i <= 8; i++) {
    const l = sumarDias(lunes, -7 * i);
    const d = sumarDias(l, 6);
    if (movs.some((m) => m.fecha >= l && m.fecha <= d)) previas.push(totales(movs, tipos, l, d));
  }
  const media = previas.length ? Math.round(previas.reduce((s, x) => s + x.gastos, 0) / previas.length) : null;
  // Categoría que más sube frente a su media semanal.
  let sube = null;
  if (previas.length) {
    for (const [id, v] of t.gasto) {
      const m = previas.reduce((s, x) => s + (x.gasto.get(id) || 0), 0) / previas.length;
      const dif = v - m;
      if (dif > 1000 && (!sube || dif > sube.dif)) sube = { id, valor: v, media: Math.round(m), dif: Math.round(dif) };
    }
  }
  // Top comercios de la semana.
  const top = topComercios(movs, lunes, domingo, 3).porImporte;
  // Días dentro del presupuesto diario (presupuesto mensual / días del mes).
  let diasDentro = null;
  if (presupuestoMensual > 0) {
    diasDentro = dias.filter((d) => d.valor <= presupuestoMensual / diasDelMes(d.mes)).length;
  }
  return { lunes, domingo, vacia, total: t.gastos, ingresos: t.ingresos, media, pct: media ? Math.round(((t.gastos - media) / media) * 100) : null, dias, sube, top, diasDentro };
}

// Racha: semanas seguidas (hasta la indicada) con el gasto dentro del presupuesto semanal.
export function rachaSemanas(movs, tipos, lunes, presupuestoMensual) {
  if (!presupuestoMensual) return 0;
  const semanal = (presupuestoMensual * 12) / 52;
  let n = 0;
  for (let i = 0; i < 52; i++) {
    const l = sumarDias(lunes, -7 * i);
    const d = sumarDias(l, 6);
    if (!movs.some((m) => m.fecha >= l && m.fecha <= d)) break;
    if (totales(movs, tipos, l, d).gastos > semanal) break;
    n++;
  }
  return n;
}

// Lunes de la última semana terminada (si hoy es domingo, la semana en curso).
export function ultimoLunes(hoy) {
  const d = new Date(hoy + 'T12:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7; // 0 lunes … 6 domingo
  return sumarDias(hoy, dow === 6 ? -6 : -dow - 7);
}
