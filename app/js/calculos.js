import { miParte } from './compartidos.js';

// Cálculos del mes: gasto por categoría, ingresos y ahorro.
// Reglas: los ingresos en una categoría de gasto la reducen (reembolsos, Bizum de amigos);
// ahorro e inversiones se cuentan aparte; los traspasos no cuentan; un movimiento dividido cuenta por partes.

export function partesDe(m) {
  if (m.partes?.length) return m.partes;
  // B-085: de un gasto compartido solo cuenta tu parte.
  if (m.compartido && m.importe < 0) return [{ categoria: m.categoria, importe: -miParte(m) }];
  return [{ categoria: m.categoria, importe: m.importe }];
}

// B-128: un movimiento puede contar en otro mes (p. ej. la nómina del 28 cuenta en el mes siguiente).
// Si cuenta en un mes posterior se toma el día 1; si en uno anterior, el último día.
export function fechaCuenta(m) {
  if (!m.mesCuenta || m.mesCuenta === m.fecha.slice(0, 7)) return m.fecha;
  return m.mesCuenta > m.fecha.slice(0, 7) ? m.mesCuenta + '-01' : `${m.mesCuenta}-${String(diasDelMes(m.mesCuenta)).padStart(2, '0')}`;
}

// B-125: dietas que aún no se han unido a un reembolso de la empresa.
export function dietasPendientes(movs) {
  const cobradas = new Set();
  for (const m of movs) if (m.importe > 0) for (const id of m.dietas || []) cobradas.add(id);
  const lista = movs.filter((m) => m.dieta && m.importe < 0 && !cobradas.has(m.id)).sort((a, b) => (a.fecha > b.fecha ? 1 : -1));
  return { lista, total: lista.reduce((s, m) => s - m.importe, 0) };
}

export function diasDelMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  return new Date(a, m, 0).getDate();
}

// movs: todos; tipos: Map id → tipo. Devuelve totales en céntimos positivos.
export function totales(movs, tipos, desde, hasta) {
  const gasto = new Map();
  const ahorro = new Map();
  const ingreso = new Map();
  let ingresos = 0;
  let pendienteGasto = 0;
  // Las devoluciones de un gasto compartido no cuentan: ese gasto ya solo suma tu parte.
  const compartidos = new Set();
  for (const m of movs) if (m.compartido) compartidos.add(m.id);
  for (const m of movs) {
    const f = fechaCuenta(m);
    if (f < desde || f > hasta) continue;
    if (m.importe > 0 && m.reembolsa && compartidos.has(m.reembolsa)) continue;
    // B-125: las dietas no son gasto tuyo y su reembolso no es ingreso.
    if (m.dieta && m.importe < 0) continue;
    if (m.importe > 0 && m.dietas?.length) continue;
    for (const p of partesDe(m)) {
      const tipo = p.categoria ? tipos.get(p.categoria) : null;
      if (tipo === 'traspaso') continue;
      if (tipo === 'gasto') gasto.set(p.categoria, (gasto.get(p.categoria) || 0) - p.importe);
      else if (tipo === 'ahorro') ahorro.set(p.categoria, (ahorro.get(p.categoria) || 0) - p.importe);
      else if (tipo === 'ingreso') { ingresos += p.importe; ingreso.set(p.categoria, (ingreso.get(p.categoria) || 0) + p.importe); }
      else if (p.importe < 0) pendienteGasto -= p.importe; // sin categoría: cuenta como gasto
      else ingresos += p.importe;
    }
  }
  const gastos = [...gasto.values()].reduce((a, b) => a + b, 0) + pendienteGasto;
  const ahorrado = [...ahorro.values()].reduce((a, b) => a + b, 0);
  return { gasto, ahorro, ingreso, ingresos, gastos, ahorrado, pendienteGasto, saldo: ingresos - gastos };
}

export function rangoMes(mes) {
  return [`${mes}-01`, `${mes}-${String(diasDelMes(mes)).padStart(2, '0')}`];
}

// Semana de lunes a domingo que contiene la fecha.
export function rangoSemana(iso) {
  const d = new Date(iso + 'T12:00:00');
  const lunes = new Date(d.getTime() - ((d.getDay() + 6) % 7) * 86400000);
  const dom = new Date(lunes.getTime() + 6 * 86400000);
  const f = (x) => x.toISOString().slice(0, 10);
  return [f(lunes), f(dom)];
}

export function mesRelativo(mes, delta) {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

// Nivel de aviso del presupuesto: 0, 75, 90 o 100 (%).
export function aviso(gastado, presupuesto) {
  if (!presupuesto) return 0;
  const r = gastado / presupuesto;
  return r > 1 ? 100 : r >= 0.9 ? 90 : r >= 0.75 ? 75 : 0;
}

// B-019: rutina de importación. frecuencia: 'semana' | 'quincena' | 'mes'; dia: 0 (lunes) … 6 (domingo).
export const PERIODO = { semana: 7, quincena: 14, mes: 30 };

// Próxima fecha: el día de la semana elegido, a partir de (última + periodo − 6) días.
export function estadoRutina(rutina, ultima, hoy) {
  const frecuencia = rutina?.frecuencia || 'semana';
  const dia = rutina?.dia ?? 4; // viernes
  const periodo = PERIODO[frecuencia];
  if (!ultima) return { toca: true, dias: null, proxima: hoy, periodo };
  const dias = Math.round((Date.parse(hoy) - Date.parse(ultima)) / 86400000);
  let t = Date.parse(ultima + 'T12:00:00Z') + (periodo - 6) * 86400000;
  while ((new Date(t).getUTCDay() + 6) % 7 !== dia) t += 86400000;
  const proxima = new Date(t).toISOString().slice(0, 10);
  return { toca: hoy >= proxima, dias, proxima, periodo };
}

// B-036: arrastre. Presupuesto efectivo = base + lo que sobró (o faltó) el mes anterior en esa categoría.
export function presupuestoEfectivo(pres, movs, tipos, mes, arrastre) {
  const efectivo = new Map(pres);
  const arrastrado = new Map();
  if (!arrastre) return { efectivo, arrastrado };
  const previo = totales(movs, tipos, ...rangoMes(mesRelativo(mes, -1)));
  const hayDatos = movs.some((m) => m.fecha.startsWith(mesRelativo(mes, -1)));
  if (!hayDatos) return { efectivo, arrastrado };
  for (const [id, base] of pres) {
    if (tipos.get(id) !== 'gasto') continue;
    const resto = base - (previo.gasto.get(id) || 0);
    arrastrado.set(id, resto);
    efectivo.set(id, Math.max(0, base + resto));
  }
  return { efectivo, arrastrado };
}

// Ayudas comunes (B-120: antes repetidas en varios módulos).
export const sumarDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };

// B-122: suma por grupo de un Map categoría → importe.
export function porGrupo(mapa, cats) {
  const g = new Map(cats.map((c) => [c.id, c.grupo]));
  const r = new Map();
  for (const [id, v] of mapa) { const k = g.get(id); if (k) r.set(k, (r.get(k) || 0) + v); }
  return r;
}

// B-122: presupuesto por grupo (registros 'g:<grupo>'), con el arrastre del mes anterior por grupo.
// Devuelve también un Map de tipos que incluye las claves 'g:…' para los cálculos que reciben «pres».
export function presupuestoGrupos(base, movs, cats, mes, arrastre, grupos = []) {
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  const tipoGrupo = new Map(grupos.map((g) => [g.id, g.tipo]));
  for (const c of cats) if (!tipoGrupo.has(c.grupo)) tipoGrupo.set(c.grupo, c.tipo);
  const efectivo = new Map();
  const arrastrado = new Map();
  const previoMes = mesRelativo(mes, -1);
  const hayPrevio = arrastre && movs.some((m) => m.fecha.startsWith(previoMes));
  const previo = hayPrevio ? porGrupo(totales(movs, tipos, ...rangoMes(previoMes)).gasto, cats) : null;
  for (const [id, v] of base) {
    if (!String(id).startsWith('g:')) continue;
    const g = id.slice(2);
    let e = v;
    if (previo && tipoGrupo.get(g) === 'gasto') { const resto = v - (previo.get(g) || 0); arrastrado.set(g, resto); e = Math.max(0, v + resto); }
    efectivo.set(id, e);
    tipos.set(id, tipoGrupo.get(g) || 'gasto');
  }
  const suma = (t) => [...efectivo].filter(([id]) => tipos.get(id) === t).reduce((s, [, v]) => s + v, 0);
  return { efectivo, arrastrado, tipos, gasto: suma('gasto'), ahorro: suma('ahorro'), ingreso: suma('ingreso') };
}
