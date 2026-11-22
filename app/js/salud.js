// Salud financiera (plan en docs/plan_salud_financiera.md, aprobado el 22-11-2026). Cálculos puros.
// entradas(): las cifras del mes (de tus datos) · puntuar(): indicador 0–100, componentes y alerta de resiliencia
// palancas(): «qué pasaría si», recalculando con una sola cifra cambiada · evolucion(): el indicador mes a mes.
// Importes en céntimos al mes. Si faltan datos se dice (nunca se rellenan con supuestos).
import { totales, rangoMes, mesRelativo, sumarDias } from './calculos.js';
import { mensual } from './perspectivas.js';

// Interpolación lineal por tramos: puntos [[x, y], …] con x creciente; fuera de los extremos, el extremo.
export function tramo(x, puntos) {
  if (x <= puntos[0][0]) return puntos[0][1];
  for (let i = 1; i < puntos.length; i++) {
    const [x1, y1] = puntos[i];
    if (x <= x1) { const [x0, y0] = puntos[i - 1]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  }
  return puntos[puntos.length - 1][1];
}

const tieneDatos = (movs, mes) => movs.some((m) => m.fecha.startsWith(mes));
// Últimos n meses cerrados (antes del de corte) que tienen movimientos, buscando como mucho 2n hacia atrás.
function mesesConDatos(movs, corte, n) {
  const mes = corte.slice(0, 7);
  return Array.from({ length: n * 2 }, (_, i) => mesRelativo(mes, -(i + 1))).filter((m) => tieneDatos(movs, m)).slice(0, n);
}

// Días con saldo negativo (cierre del día) en las cuentas de banco, en los `dias` anteriores al corte.
export function diasEnDescubierto(cuentas, corte, dias = 182) {
  const desde = sumarDias(corte, -dias);
  let total = 0;
  for (const c of cuentas) {
    if (c.origen !== 'banco') continue;
    const serie = c.serie || [];
    for (let i = 0; i < serie.length; i++) {
      const [f, saldo] = serie[i];
      if (saldo >= 0) continue;
      const ini = f < desde ? desde : f;
      const fin = i + 1 < serie.length ? (serie[i + 1][0] < corte ? serie[i + 1][0] : corte) : corte;
      if (fin > ini) total += Math.round((Date.parse(fin) - Date.parse(ini)) / 86400000);
    }
  }
  return total;
}

const saldoEn = (c, fecha) => { let v = 0; for (const [f, s] of c.serie || []) { if (f >= fecha) break; v = s; } return v; };

// datos: { movs, tipos (Map categoría → tipo), cuentas, recurrentes (aprobados), presupuestoGasto (céntimos o 0),
//          ajustes: { sinDeudas, deudas: [ids de cargos fijos] }, hoy }
export function entradas({ movs, tipos, cuentas = [], recurrentes = [], presupuestoGasto = 0, ajustes = {}, hoy }) {
  const reales = movs.filter((m) => !m.provisional);
  const meses3 = mesesConDatos(reales, hoy, 3);
  if (meses3.length < 3) return { sinDatos: 'Aún no hay 3 meses para calcularlo', meses: meses3.length };
  const t3 = meses3.map((m) => totales(reales, tipos, ...rangoMes(m)));
  const ingreso = Math.round(t3.reduce((s, t) => s + t.ingresos, 0) / 3);
  if (ingreso <= 0) return { sinDatos: 'No hay ingresos en los 3 últimos meses', meses: 3 };
  const gasto = Math.round(t3.reduce((s, t) => s + t.gastos, 0) / 3);
  // Largo plazo: lo que va a Ahorro e inversión, salvo el fondo de emergencia (eso es colchón).
  const aportacion = Math.round(t3.reduce((s, t) => s + [...t.ahorro].filter(([c]) => c !== 'emergencia').reduce((a, [, v]) => a + v, 0), 0) / 3);
  const meses6 = mesesConDatos(reales, hoy, 6);
  const t6 = meses6.map((m) => totales(reales, tipos, ...rangoMes(m)));
  const mesesRojo = t6.filter((t) => t.gastos > t.ingresos).length;
  const media6 = t6.reduce((s, t) => s + t.ingresos, 0) / t6.length;
  const desv = Math.sqrt(t6.reduce((s, t) => s + (t.ingresos - media6) ** 2, 0) / t6.length);
  const irregular = media6 > 0 && desv / media6 > 0.2;
  const gastoColchon = Math.round(t6.reduce((s, t) => s + t.gastos, 0) / t6.length);
  const efectivo = cuentas.filter((c) => c.tipo !== 'inversion').reduce((s, c) => s + Math.max(0, saldoEn(c, hoy)), 0);
  // ajustes.deudas: { idDelCargoFijo: 'hipoteca' | 'prestamo' | 'tarjeta' } (o una lista de ids, de las pruebas).
  const deudas = new Set(Array.isArray(ajustes.deudas) ? ajustes.deudas : Object.keys(ajustes.deudas || {}));
  const cargos = recurrentes.filter((r) => r.importe < 0);
  const deuda = ajustes.sinDeudas ? 0 : deudas.size ? cargos.filter((r) => deudas.has(r.id)).reduce((s, r) => s - mensual(r), 0) : null;
  const fijos = cargos.filter((r) => !deudas.has(r.id)).reduce((s, r) => s - mensual(r), 0);
  const mesesDentro = presupuestoGasto ? t3.filter((t) => t.gastos <= presupuestoGasto).length : 0;
  return {
    ingreso, gasto, aportacion, efectivo, gastoColchon, objetivoColchon: irregular ? 6 : 3, irregular,
    mesesRojo, mesesVistos: t6.length, diasDescubierto: diasEnDescubierto(cuentas, hoy),
    fijos, deuda, sinDeudas: !!ajustes.sinDeudas,
    presupuesto: presupuestoGasto > 0, mesesDentro,
    cartera: cuentas.some((c) => c.tipo === 'inversion' && saldoEn(c, hoy) > 0),
  };
}

export const NIVELES = [[80, 'bien'], [40, 'atencion'], [0, 'mal']];
export const nivelDe = (p) => NIVELES.find(([min]) => p >= min)[1];

// Indicador 0–100 con sus componentes; cada uno con peso, puntos (0–100), estado y la cifra que lo explica.
export function puntuar(e) {
  if (!e || e.sinDatos) return { sinDatos: e?.sinDatos || 'Aún no hay 3 meses para calcularlo', meses: e?.meses ?? 0 };
  const comp = [];
  const tasa = (e.ingreso - e.gasto) / e.ingreso;
  const sTasa = tramo(tasa, [[-0.2, 0], [0, 40], [0.1, 100]]);
  const sRojo = Math.max(0, (e.mesesRojo <= 1 ? 100 : e.mesesRojo === 2 ? 50 : 0) - Math.min(50, e.diasDescubierto * 5));
  comp.push({ id: 'gastar', nombre: 'Gastas menos de lo que ingresas', peso: 30, puntos: (sTasa + sRojo) / 2,
    estado: tasa < 0 || e.mesesRojo >= 3 ? 'mal' : tasa >= 0.1 && e.mesesRojo <= 1 && !e.diasDescubierto ? 'bien' : 'atencion',
    valor: { tasa, mesesRojo: e.mesesRojo, de: e.mesesVistos, diasDescubierto: e.diasDescubierto } });
  const meses = e.gastoColchon > 0 ? e.efectivo / e.gastoColchon : 0;
  const obj = e.objetivoColchon;
  comp.push({ id: 'colchon', nombre: 'Colchón', peso: 30, puntos: tramo(meses, [[0, 0], [0.25, 20], [1, 40], [obj, 75], [obj * 2, 100]]),
    estado: meses >= obj ? 'bien' : meses < 0.25 ? 'mal' : 'atencion', valor: { meses, objetivo: obj, irregular: e.irregular } });
  const lp = e.aportacion / e.ingreso;
  comp.push({ id: 'largo', nombre: 'Ahorro a largo plazo', peso: 15, puntos: lp <= 0 ? (e.cartera ? 30 : 0) : tramo(lp, [[0, 30], [0.01, 40], [0.1, 100]]),
    estado: lp >= 0.1 ? 'bien' : lp <= 0 && !e.cartera ? 'mal' : 'atencion', valor: { pct: lp } });
  const f = e.fijos / e.ingreso;
  comp.push({ id: 'fijos', nombre: 'Peso de los fijos', peso: 10, puntos: tramo(f, [[0.5, 100], [0.7, 40], [1, 0]]),
    estado: f <= 0.5 ? 'bien' : f <= 0.7 ? 'atencion' : 'mal', valor: { pct: f } });
  if (e.deuda != null) {
    const d = e.deuda / e.ingreso;
    comp.push({ id: 'deuda', nombre: 'Deuda', peso: 10, puntos: tramo(d, [[0.3, 100], [0.4, 40], [0.6, 0]]),
      estado: d <= 0.3 ? 'bien' : d <= 0.4 ? 'atencion' : 'mal', valor: { pct: d, sinDeudas: e.sinDeudas } });
  } else comp.push({ id: 'deuda', nombre: 'Deuda', peso: 10, puntos: null, estado: 'falta', valor: null });
  const pPlan = !e.presupuesto ? 0 : [20, 40, 70, 100][e.mesesDentro];
  comp.push({ id: 'planificar', nombre: 'Planificar', peso: 5, puntos: pPlan,
    estado: !e.presupuesto || e.mesesDentro === 0 ? 'mal' : e.mesesDentro === 3 ? 'bien' : 'atencion', valor: { presupuesto: e.presupuesto, mesesDentro: e.mesesDentro } });
  const usados = comp.filter((c) => c.puntos != null);
  const total = Math.round(usados.reduce((s, c) => s + c.peso * c.puntos, 0) / usados.reduce((s, c) => s + c.peso, 0));
  const motivos = [];
  if (meses < 0.25) motivos.push('Colchón de menos de una semana');
  if (e.mesesRojo >= 3) motivos.push(`${e.mesesRojo} meses en rojo de ${e.mesesVistos}`);
  if ((e.fijos + (e.deuda || 0)) / e.ingreso > 0.7) motivos.push('Fijos y deudas por encima del 70 % de los ingresos');
  return { total, nivel: nivelDe(total), componentes: comp.map((c) => ({ ...c, puntos: c.puntos == null ? null : Math.round(c.puntos) })),
    usados: usados.length, de: comp.length, resiliencia: { baja: motivos.length > 0, motivos } };
}

// «Qué pasaría si»: una sola cifra cambia y se recalcula. Redactadas en condicional; ordenadas solo por puntos.
export function palancas(e) {
  const base = puntuar(e);
  if (base.sinDatos) return [];
  const prueba = (cambio) => puntuar({ ...e, ...cambio }).total - base.total;
  const salida = [];
  const objColchon = e.objetivoColchon * e.gastoColchon;
  if (e.gastoColchon > 0 && e.efectivo < objColchon) {
    const falta = objColchon - e.efectivo;
    salida.push({ id: 'colchon', puntos: prueba({ efectivo: objColchon }), cifra: falta, texto: `Si tu colchón llegara a ${e.objetivoColchon} meses de gastos`, sim: 'colchon', valor: objColchon });
  }
  if ((e.ingreso - e.gasto) / e.ingreso < 0.1) {
    const menos = e.gasto - Math.round(e.ingreso * 0.9);
    salida.push({ id: 'gastar', puntos: prueba({ gasto: e.gasto - menos }), cifra: menos, texto: 'Si gastaras esto menos al mes', sim: 'gasto', valor: e.gasto - menos });
  }
  if (e.aportacion < e.ingreso * 0.1) {
    const mas = Math.round(e.ingreso * 0.1) - e.aportacion;
    salida.push({ id: 'largo', puntos: prueba({ aportacion: e.aportacion + mas }), cifra: mas, texto: 'Si apartaras esto más al mes para el largo plazo', sim: 'ahorro', valor: e.aportacion + mas });
  }
  if (e.fijos > e.ingreso * 0.5) {
    const menos = e.fijos - Math.round(e.ingreso * 0.5);
    salida.push({ id: 'fijos', puntos: prueba({ fijos: e.fijos - menos }), cifra: menos, texto: 'Si tus fijos bajaran esto al mes', sim: 'fijos', valor: e.fijos - menos });
  }
  if (!e.presupuesto || e.mesesDentro < 3) {
    salida.push({ id: 'planificar', puntos: prueba({ presupuesto: true, mesesDentro: 3 }), cifra: null,
      texto: e.presupuesto ? 'Si cumplieras el presupuesto los 3 meses' : 'Si tuvieras presupuesto y lo cumplieras 3 meses' });
  }
  return salida.filter((p) => p.puntos >= 1).sort((a, b) => b.puntos - a.puntos);
}

// El indicador al cierre de cada uno de los últimos `n` meses (con los fijos y el presupuesto de ahora).
export function evolucion(datos, n = 6) {
  const mes = datos.hoy.slice(0, 7);
  const salida = [];
  for (let i = n - 1; i >= 0; i--) {
    const corte = mesRelativo(mes, -i) + '-01';
    const r = puntuar(entradas({ ...datos, hoy: corte }));
    salida.push({ mes: mesRelativo(mes, -i - 1), total: r.sinDatos ? null : r.total });
  }
  return salida;
}
