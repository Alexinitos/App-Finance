// B-030 / B-034 / B-035: patrimonio por cuentas, objetivos y previsión de fin de mes.
import * as db from './db.js';
import { NOMBRES_BANCO } from './bancos.js';
import { evolucion, cartera } from './inversiones.js';
import { guardados, mapas } from './precios.js';

export const TIPOS_CUENTA = { cuenta: 'Cuenta', ahorro: 'Ahorro', inversion: 'Inversión' };

// Cuentas: las de banco salen de los movimientos (saldo del extracto); el resto se apuntan a mano.
export async function cuentas() {
  const movs = await db.todos('movimientos');
  const manuales = await db.todos('cuentas');
  const saldos = await db.todos('saldos');
  const lista = [];
  const bancos = [...new Set(movs.filter((m) => Number.isInteger(m.saldo)).map((m) => m.banco))];
  for (const banco of bancos) {
    const ms = movs.filter((m) => m.banco === banco && Number.isInteger(m.saldo)).sort((a, b) => (a.fecha > b.fecha ? 1 : a.fecha < b.fecha ? -1 : (a.seq ?? 0) - (b.seq ?? 0)));
    const serie = new Map();
    for (const m of ms) serie.set(m.fecha, m.saldo); // el último del día es el cierre
    lista.push({ id: 'banco:' + banco, nombre: NOMBRES_BANCO[banco] || banco, tipo: banco === 'traderepublic' ? 'ahorro' : 'cuenta', origen: 'banco', serie: [...serie.entries()] });
  }
  // v2.2: la cartera importada (operaciones) es una cuenta más, valorada con los precios guardados.
  const ops = await db.todos('operaciones');
  if (ops.length) {
    const { actuales, historicos } = mapas(await guardados());
    const hoy = new Date().toISOString().slice(0, 10);
    const c = cartera(ops, actuales);
    const serie = evolucion(ops, historicos, hoy, 7).map((p) => [p.fecha, p.valor]);
    if (serie.length) serie[serie.length - 1][1] = c.valor;
    lista.push({ id: 'cartera', nombre: 'Cartera', tipo: 'inversion', origen: 'cartera', serie, todosConMercado: c.todosConMercado });
  }
  for (const c of manuales.sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))) {
    const serie = saldos.filter((s) => s.cuenta === c.id).sort((a, b) => (a.fecha > b.fecha ? 1 : -1)).map((s) => [s.fecha, s.saldo]);
    lista.push({ ...c, origen: 'manual', serie });
  }
  return lista.map((c) => ({ ...c, actual: c.serie.length ? c.serie[c.serie.length - 1][1] : 0, desde: c.serie[0]?.[0] ?? null, hasta: c.serie[c.serie.length - 1]?.[0] ?? null }));
}

// Saldo de una cuenta en una fecha: el último conocido hasta ese día (0 si aún no había datos).
export function saldoEn(cuenta, fecha) {
  let v = 0;
  for (const [f, s] of cuenta.serie) { if (f > fecha) break; v = s; }
  return v;
}

// Puntos de fin de mes para la gráfica (meses hacia atrás desde el mes de hoy, incluido).
export function serieMensual(lista, hoy, meses) {
  const puntos = [];
  const [a, m] = hoy.split('-').map(Number);
  for (let i = meses - 1; i >= 0; i--) {
    const fin = new Date(Date.UTC(a, m - i, 0)).toISOString().slice(0, 10);
    const fecha = fin > hoy ? hoy : fin;
    puntos.push({ fecha, total: lista.reduce((s, c) => s + saldoEn(c, fecha), 0) });
  }
  return puntos;
}

export function progresoObjetivo(obj, lista, hoy) {
  const usadas = obj.cuentas?.length ? lista.filter((c) => obj.cuentas.includes(c.id)) : lista;
  const actual = usadas.reduce((s, c) => s + c.actual, 0);
  const falta = Math.max(0, obj.meta - actual);
  let porMes = null;
  if (obj.fecha && falta > 0) {
    const meses = Math.max(1, (Number(obj.fecha.slice(0, 4)) - Number(hoy.slice(0, 4))) * 12 + Number(obj.fecha.slice(5, 7)) - Number(hoy.slice(5, 7)));
    porMes = Math.ceil(falta / meses);
  }
  return { actual, falta, fraccion: obj.meta ? Math.min(1, actual / obj.meta) : 0, porMes };
}

// Previsión: saldo actual de las cuentas de banco + cargos e ingresos fijos que faltan este mes.
export function prevision(lista, recurrentesAprobados, hoy) {
  const banco = lista.filter((c) => c.origen === 'banco');
  if (!banco.length) return null;
  const finMes = new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const pendientes = recurrentesAprobados.filter((r) => r.proxima > hoy && r.proxima <= finMes);
  const actual = banco.reduce((s, c) => s + c.actual, 0);
  return { actual, fin: actual + pendientes.reduce((s, r) => s + r.importe, 0), pendientes, finMes };
}
