// v2.2 · análisis que ayudan a decidir (B-102 a B-108). Cálculos puros; las pantallas solo los pintan.
// Importes en céntimos. Si no hay datos suficientes, devuelven null (y la pantalla lo dice).
import { totales, rangoMes, diasDelMes, mesRelativo } from './calculos.js';
import { ritmo } from './analisis.js';

const DIA = 86400000;
const masDias = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * DIA).toISOString().slice(0, 10);
const finDe = (mes) => `${mes}-${String(diasDelMes(mes)).padStart(2, '0')}`;
const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const tieneDatos = (movs, mes) => movs.some((m) => m.fecha.startsWith(mes));

// Cargos e ingresos fijos que faltan de aquí a fin de mes (de los confirmados).
function pendientes(recurrentes, tipos, hoy) {
  const fin = finDe(hoy.slice(0, 7));
  const r = recurrentes.filter((x) => x.proxima > hoy && x.proxima <= fin);
  return {
    gastos: r.filter((x) => x.importe < 0 && tipos.get(x.categoria) !== 'traspaso' && tipos.get(x.categoria) !== 'ahorro').reduce((s, x) => s - x.importe, 0),
    ingresos: r.filter((x) => x.importe > 0 && tipos.get(x.categoria) === 'ingreso').reduce((s, x) => s + x.importe, 0),
    lista: r,
  };
}

// B-102: cuánto puedes gastar al día hasta fin de mes.
// Con presupuesto: lo que queda del presupuesto de gasto menos los cargos fijos que aún no han llegado.
// Sin presupuesto: ingresos del mes (recibidos + fijos pendientes) − ahorro previsto − gastado − cargos pendientes.
export function gastarAlDia({ movs, tipos, pres = new Map(), recurrentes = [], hoy }) {
  const mes = hoy.slice(0, 7);
  const fin = finDe(mes);
  const t = totales(movs, tipos, `${mes}-01`, hoy);
  const p = pendientes(recurrentes, tipos, hoy);
  const presGasto = [...pres.entries()].filter(([id]) => tipos.get(id) === 'gasto').reduce((s, [, v]) => s + v, 0);
  const presAhorro = [...pres.entries()].filter(([id]) => tipos.get(id) === 'ahorro').reduce((s, [, v]) => s + v, 0);
  let base;
  let modo;
  if (presGasto > 0) { base = presGasto; modo = 'presupuesto'; }
  else {
    // Solo con un ingreso principal (nómina este mes o un ingreso fijo pendiente): con intereses sueltos no tiene sentido.
    const principal = movs.some((m) => m.categoria === 'sueldo' && m.fecha.startsWith(mes) && m.importe > 0) || p.ingresos > 0;
    const ingresos = t.ingresos + p.ingresos;
    if (!principal || ingresos <= 0) return null;
    base = ingresos - Math.max(presAhorro, t.ahorrado);
    modo = 'ingresos';
  }
  const libre = base - t.gastos - p.gastos;
  const dias = diasDelMes(mes) - Number(hoy.slice(8)) + 1;
  return { porDia: Math.max(0, Math.floor(libre / dias)), libre, dias, pendientes: p.gastos, hasta: fin, modo };
}

// B-103: cómo acabarás el mes. Gasto previsto con el ritmo actual (y los cargos fijos que faltan),
// ingresos previstos y resultado; se compara con la media de los 3 meses anteriores con datos.
export function finDeMes({ movs, tipos, recurrentes = [], hoy }) {
  const mes = hoy.slice(0, 7);
  const dia = Number(hoy.slice(8));
  if (!tieneDatos(movs, mes)) return null;
  const r = ritmo(movs, tipos, hoy, recurrentes);
  const t = totales(movs, tipos, `${mes}-01`, hoy);
  const p = pendientes(recurrentes, tipos, hoy);
  const ingresos = t.ingresos + p.ingresos;
  const anteriores = [1, 2, 3].map((i) => mesRelativo(mes, -i)).filter((m) => tieneDatos(movs, m)).map((m) => totales(movs, tipos, ...rangoMes(m)).gastos);
  const media = anteriores.length ? Math.round(anteriores.reduce((s, x) => s + x, 0) / anteriores.length) : null;
  return { gasto: r.proyeccion, gastado: r.gastado, ingresos, resultado: ingresos - r.proyeccion - t.ahorrado, media, fiable: dia >= 7, dia, dias: r.dias };
}

// B-104: avisos de suscripciones a partir de los cargos fijos detectados (recurrentes.detectar).
// aprobados: los confirmados; todos: detectados (confirmados o no).
export function avisosSuscripciones({ movs, aprobados = [], todos = [], hoy }) {
  const avisos = [];
  for (const r of aprobados) {
    if (r.subida) avisos.push({ id: `sub:${r.id}:${r.ultimaFecha}`, tipo: 'subida', nombre: r.nombre, importe: -r.ultimoImporte, antes: -r.ultimoImporte - r.subida, fecha: r.ultimaFecha });
    // Dejó de cobrarse: la próxima fecha ya pasó con margen (un cuarto del periodo, mínimo 6 días).
    const margen = Math.max(6, Math.round(r.dias * 0.25));
    if (r.importe < 0 && masDias(r.proxima, margen) < hoy) avisos.push({ id: `fin:${r.id}:${r.proxima}`, tipo: 'sin-cobro', nombre: r.nombre, importe: -r.importe, fecha: r.proxima });
  }
  // Nueva: cargo fijo detectado cuyo primer cargo es de los últimos 75 días.
  const porId = new Map(movs.map((m) => [m.id, m]));
  for (const r of todos) {
    if (r.importe >= 0) continue;
    const primera = (r.ids || []).map((id) => porId.get(id)?.fecha).filter(Boolean).sort()[0];
    if (primera && primera >= masDias(hoy, -75)) avisos.push({ id: `nueva:${r.id}`, tipo: 'nueva', nombre: r.nombre, importe: -r.importe, fecha: primera, periodo: r.periodo });
  }
  // Cobro doble: dos cargos del mismo comercio de un cargo fijo, mismo importe, a 3 días o menos (últimos 45 días).
  const fijos = new Set(todos.map((r) => r.id.split('|')[0]));
  const recientes = movs.filter((m) => m.importe < 0 && m.fecha >= masDias(hoy, -45) && m.comercio && fijos.has(m.comercio)).sort((a, b) => (a.fecha > b.fecha ? 1 : -1));
  for (let i = 0; i < recientes.length; i++) {
    for (let j = i + 1; j < recientes.length; j++) {
      const a = recientes[i], b = recientes[j];
      if ((Date.parse(b.fecha) - Date.parse(a.fecha)) / DIA > 3) break;
      if (a.comercio === b.comercio && a.importe === b.importe) avisos.push({ id: `doble:${a.id}:${b.id}`, tipo: 'doble', nombre: a.nombre || a.comercio, importe: -a.importe, fecha: b.fecha });
    }
  }
  return avisos.sort((a, b) => (b.fecha > a.fecha ? 1 : -1));
}

// B-105: gastos raros: mucho más caros que lo habitual en el comercio (×3 la mediana, ≥ 20 €) y cargos repetidos el mismo día.
export function gastosRaros(movs, hoy, dias = 45) {
  const desde = masDias(hoy, -dias);
  const porComercio = new Map();
  for (const m of movs) {
    if (m.importe >= 0 || !m.comercio || /^(BIZUM|TRANSFERENCIA)/.test(m.comercio) || m.partes?.length) continue;
    (porComercio.get(m.comercio) || porComercio.set(m.comercio, []).get(m.comercio)).push(m);
  }
  const salida = [];
  for (const [, lista] of porComercio) {
    for (const m of lista) {
      if (m.fecha < desde) continue;
      const otros = lista.filter((x) => x.id !== m.id).map((x) => -x.importe);
      if (otros.length >= 3) {
        const med = mediana(otros);
        if (-m.importe >= med * 3 && -m.importe - med >= 2000) salida.push({ id: `caro:${m.id}`, tipo: 'caro', mov: m, normal: Math.round(med) });
      }
    }
    const recientes = lista.filter((m) => m.fecha >= desde);
    const vistos = new Map();
    for (const m of recientes) {
      const k = `${m.fecha}|${m.importe}`;
      if (vistos.has(k)) salida.push({ id: `repe:${vistos.get(k).id}:${m.id}`, tipo: 'repetido', mov: m, normal: -m.importe });
      else vistos.set(k, m);
    }
  }
  return salida.sort((a, b) => (b.mov.fecha > a.mov.fecha ? 1 : -1));
}

// Gasto medio al mes de los últimos `n` meses completos con datos.
export function gastoMedio(movs, tipos, hoy, n = 6) {
  const mes = hoy.slice(0, 7);
  const meses = Array.from({ length: n }, (_, i) => mesRelativo(mes, -(i + 1))).filter((m) => tieneDatos(movs, m));
  if (!meses.length) return null;
  return { media: Math.round(meses.map((m) => totales(movs, tipos, ...rangoMes(m)).gastos).reduce((s, x) => s + x, 0) / meses.length), meses: meses.length };
}

// B-106: colchón. Meses que podrías vivir con el efectivo (cuentas y ahorro; no la cartera) a tu gasto medio.
export function colchon(cuentas, movs, tipos, hoy) {
  const efectivo = cuentas.filter((c) => c.tipo !== 'inversion').reduce((s, c) => s + Math.max(0, c.actual), 0);
  const g = gastoMedio(movs, tipos, hoy);
  if (!g || g.media <= 0) return null;
  return { efectivo, gastoMedio: g.media, meses: efectivo / g.media, mesesDatos: g.meses };
}

// B-107: ahorro real del mes: lo que no gastas, separando lo que va a inversión del que queda en la cuenta.
export function ahorroReal(movs, tipos, mes, idsInversion = ['inversiones']) {
  if (!tieneDatos(movs, mes)) return null;
  const t = totales(movs, tipos, ...rangoMes(mes));
  if (t.ingresos <= 0) return null;
  const invertido = idsInversion.reduce((s, id) => s + (t.ahorro.get(id) || 0), 0);
  const ahorro = t.ingresos - t.gastos;
  return { ingresos: t.ingresos, gastos: t.gastos, ahorro, invertido, enCuenta: ahorro - invertido, tasa: ahorro / t.ingresos, tasaInversion: invertido / t.ingresos };
}

// B-108: el mismo mes del año pasado (solo si hay datos de ese mes).
export function mismoMesAnterior(movs, tipos, mes, hoy) {
  const antes = mesRelativo(mes, -12);
  if (!tieneDatos(movs, antes)) return null;
  const esActual = mes === hoy.slice(0, 7);
  const hasta = esActual ? hoy : finDe(mes);
  const hastaAntes = esActual ? `${antes}-${hoy.slice(8)}` : finDe(antes);
  const a = totales(movs, tipos, `${mes}-01`, hasta);
  const b = totales(movs, tipos, `${antes}-01`, hastaAntes > finDe(antes) ? finDe(antes) : hastaAntes);
  const cats = new Set([...a.gasto.keys(), ...b.gasto.keys()]);
  const cambios = [...cats].map((id) => ({ categoria: id, ahora: a.gasto.get(id) || 0, antes: b.gasto.get(id) || 0 }))
    .map((x) => ({ ...x, delta: x.ahora - x.antes })).filter((x) => Math.abs(x.delta) >= 1000).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)).slice(0, 3);
  return { mes, antes, gastos: a.gastos, gastosAntes: b.gastos, delta: a.gastos - b.gastos, cambios, hastaDia: esActual ? Number(hoy.slice(8)) : null };
}
