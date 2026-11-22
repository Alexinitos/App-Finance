// v2.4 · cálculos puros para Inicio (ritmo y equilibrio, B-129) y Análisis (frente a otros meses, «llama la atención», B-135).
// Importes en céntimos. Si no hay datos suficientes devuelven null y la pantalla lo dice (no se inventa nada).
import { totales, diasDelMes, mesRelativo, rangoMes, porGrupo, fechaCuenta, dietasPendientes, sumarDias } from './calculos.js';

const pad = (n) => String(n).padStart(2, '0');
const delMes = (movs, mes) => movs.filter((m) => fechaCuenta(m).startsWith(mes));
const hayDatos = (movs, mes) => movs.some((m) => m.fecha.startsWith(mes));

// Gasto acumulado día a día del mes de «hoy» (para la gráfica de ritmo).
export function acumuladoMes(movs, tipos, hoy) {
  const mes = hoy.slice(0, 7);
  const lista = delMes(movs, mes);
  const n = Number(hoy.slice(8));
  const serie = [];
  let acc = 0;
  for (let d = 1; d <= n; d++) { const f = `${mes}-${pad(d)}`; acc += totales(lista, tipos, f, f).gastos; serie.push(acc); }
  return serie;
}

// B-129: equilibrio. Lo gastado frente a lo que tocaría a esta altura del mes con el presupuesto repartido por igual.
export function equilibrio(totalPres, gastado, hoy) {
  if (!totalPres) return null;
  const dias = diasDelMes(hoy.slice(0, 7));
  const esperado = Math.round((totalPres * Number(hoy.slice(8))) / dias);
  return { esperado, diferencia: gastado - esperado, fraccion: Math.max(-1, Math.min(1, (gastado - esperado) / Math.max(1, totalPres * 0.25))) };
}

// Frente a tus meses anteriores, por grupo de gasto y a la misma altura del mes (media de los 3 anteriores con datos).
export function frenteAMeses(movs, cats, hoy) {
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  const mes = hoy.slice(0, 7);
  const dia = Number(hoy.slice(8));
  const previos = [1, 2, 3].map((i) => mesRelativo(mes, -i)).filter((m) => hayDatos(movs, m));
  if (!previos.length) return null;
  const actual = porGrupo(totales(movs, tipos, `${mes}-01`, hoy).gasto, cats);
  const suma = new Map();
  for (const m of previos) {
    const tope = `${m}-${pad(Math.min(dia, diasDelMes(m)))}`;
    for (const [g, v] of porGrupo(totales(movs, tipos, `${m}-01`, tope).gasto, cats)) suma.set(g, (suma.get(g) || 0) + v);
  }
  const grupos = [...new Set(cats.filter((c) => c.tipo === 'gasto').map((c) => c.grupo))];
  return { dia, meses: previos.length, filas: grupos.map((g) => ({ grupo: g, actual: actual.get(g) || 0, media: Math.round((suma.get(g) || 0) / previos.length) }))
    .map((f) => ({ ...f, dif: f.actual - f.media })).filter((f) => f.actual || f.media).sort((a, b) => b.dif - a.dif) };
}

// Últimos n meses cerrados antes del de hoy.
const cerrados = (hoy, n) => Array.from({ length: n }, (_, i) => mesRelativo(hoy.slice(0, 7), -(i + 1)));

// Cuándo gastas: reparto del gasto variable (sin cargos fijos) por día de la semana en los 3 últimos meses cerrados.
export function cuandoGastas(movs, tipos, hoy, idsFijos = new Set()) {
  const meses = new Set(cerrados(hoy, 3));
  const lista = movs.filter((m) => meses.has(m.fecha.slice(0, 7)) && m.importe < 0 && !idsFijos.has(m.id) && !m.dieta && tipos.get(m.categoria) === 'gasto');
  if (lista.length < 20) return null;
  const dias = [0, 0, 0, 0, 0, 0, 0];
  for (const m of lista) dias[(new Date(m.fecha + 'T12:00:00').getDay() + 6) % 7] -= m.importe;
  const total = dias.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const orden = dias.map((v, i) => [i, v]).sort((a, b) => b[1] - a[1]);
  const top = orden.slice(0, 2).map((x) => x[0]).sort((a, b) => a - b);
  const pct = Math.round(((orden[0][1] + orden[1][1]) / total) * 100);
  return { dias, top, pct, puntuacion: (pct - 29) / 29 }; // 2 de 7 días repartidos por igual serían un 29 %
}

// Tu cesta: el comercio habitual cuyo ticket medio más ha cambiado (3 últimos meses frente a los 3 anteriores).
export function tuCesta(movs, tipos, hoy) {
  const recientes = new Set(cerrados(hoy, 3));
  const antes = new Set(cerrados(hoy, 6).slice(3));
  const por = new Map();
  for (const m of movs) {
    if (m.importe >= 0 || !m.comercio || /^(BIZUM|TRANSFERENCIA)/.test(m.comercio) || tipos.get(m.categoria) !== 'gasto') continue;
    const k = m.fecha.slice(0, 7);
    const lado = recientes.has(k) ? 'a' : antes.has(k) ? 'b' : null;
    if (!lado) continue;
    const x = por.get(m.comercio) || por.set(m.comercio, { nombre: m.nombre || m.comercio, a: [], b: [] }).get(m.comercio);
    x[lado].push(-m.importe);
  }
  let mejor = null;
  for (const x of por.values()) {
    if (x.a.length < 3 || x.b.length < 3) continue;
    const ma = x.a.reduce((s, v) => s + v, 0) / x.a.length;
    const mb = x.b.reduce((s, v) => s + v, 0) / x.b.length;
    const pct = Math.round(((ma - mb) / mb) * 100);
    if (Math.abs(pct) < 5) continue;
    if (!mejor || Math.abs(pct) * Math.log(x.a.length + x.b.length) > Math.abs(mejor.pct) * Math.log(mejor.n)) mejor = { nombre: x.nombre, actual: Math.round(ma), antes: Math.round(mb), pct, n: x.a.length + x.b.length };
  }
  return mejor ? { ...mejor, puntuacion: Math.abs(mejor.pct) / 10 } : null;
}

// Comprometido: qué parte del sueldo se va en cargos fijos al mes.
export function comprometido(movs, recurrentes, hoy) {
  const fijos = recurrentes.filter((r) => r.importe < 0).reduce((s, r) => s - mensual(r), 0);
  const meses = cerrados(hoy, 3);
  const sueldos = meses.map((m) => movs.filter((x) => x.categoria === 'sueldo' && x.importe > 0 && fechaCuenta(x).startsWith(m)).reduce((s, x) => s + x.importe, 0)).filter(Boolean);
  if (!fijos || !sueldos.length) return null;
  const sueldo = Math.round(sueldos.reduce((a, b) => a + b, 0) / sueldos.length);
  const pct = Math.round((fijos / sueldo) * 100);
  return { fijos: Math.round(fijos), sueldo, pct, puntuacion: pct >= 50 ? 1.5 : pct / 50 };
}
// Importe al mes de un cargo fijo según su periodo.
export function mensual(r) {
  const f = { semanal: 52 / 12, mensual: 1, bimestral: 1 / 2, trimestral: 1 / 3, anual: 1 / 12 }[r.periodo] ?? 1;
  return Math.round(r.importe * f);
}

// Dietas por cobrar y lo que suele tardar la empresa en pagarlas.
export function dietasPorCobrar(movs) {
  const { lista, total } = dietasPendientes(movs);
  const porId = new Map(movs.map((m) => [m.id, m]));
  const esperas = [];
  for (const m of movs) if (m.importe > 0 && m.dietas?.length) for (const id of m.dietas) { const d = porId.get(id); if (d) esperas.push((Date.parse(m.fecha) - Date.parse(d.fecha)) / 86400000); }
  if (!total && !esperas.length) return null;
  const dias = esperas.length ? Math.round(esperas.reduce((a, b) => a + b, 0) / esperas.length) : null;
  return { total, n: lista.length, dias, puntuacion: total ? 1 + Math.min(1, lista.length / 5) : 0 };
}

// Meses más caros del último año (solo con 12 meses de datos).
export function mesesCaros(movs, tipos, hoy) {
  const meses = cerrados(hoy, 12);
  if (!meses.every((m) => hayDatos(movs, m))) return null;
  const v = meses.map((m) => ({ mes: m, gasto: totales(movs, tipos, ...rangoMes(m)).gastos }));
  const media = v.reduce((s, x) => s + x.gasto, 0) / v.length;
  const top = [...v].sort((a, b) => b.gasto - a.gasto).slice(0, 2);
  const pct = Math.round(((top[0].gasto - media) / media) * 100);
  return { top, media: Math.round(media), pct, puntuacion: pct / 20 };
}

// Por cuenta: gasto del mes por banco.
export function porCuenta(movs, tipos, hoy) {
  const mes = hoy.slice(0, 7);
  const r = new Map();
  for (const m of delMes(movs, mes)) {
    if (!m.banco || m.importe >= 0 || m.dieta || tipos.get(m.categoria) !== 'gasto') continue;
    r.set(m.banco, (r.get(m.banco) || 0) - m.importe);
  }
  return r.size ? [...r.entries()].sort((a, b) => b[1] - a[1]) : null;
}

// «Llama la atención»: las 3 cosas que más se salen de lo normal (solo las que tienen datos).
export function llamaLaAtencion(todo) {
  return Object.entries(todo).filter(([, v]) => v && v.puntuacion > 0.3).sort((a, b) => b[1].puntuacion - a[1].puntuacion).slice(0, 3).map(([k]) => k);
}

// Semana de hoy: gasto por día (null en los días futuros) y total.
export function semanaDe(movs, tipos, hoy, lunes) {
  const porDia = [0, 1, 2, 3, 4, 5, 6].map((i) => { const d = sumarDias(lunes, i); return d > hoy ? null : totales(movs, tipos, d, d).gastos; });
  return { porDia, total: porDia.reduce((s, v) => s + (v || 0), 0) };
}
