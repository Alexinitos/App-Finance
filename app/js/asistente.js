// B-136: «Crea tu primer presupuesto». Cálculos puros del asistente: medias de los 3 últimos meses cerrados,
// fijos por grupo, lo que queda para el día a día y los presupuestos g:<grupo> que se guardan al final.
// Nunca se inventa una cifra: sin meses cerrados con datos, las medias son null y la pantalla lo dice.
import { totales, rangoMes, mesRelativo, porGrupo } from './calculos.js';
import { mensual } from './perspectivas.js';

const redondear = (c) => Math.round(c / 1000) * 1000; // a 10 €

// Los 3 meses anteriores al actual que tienen movimientos (como la media de Presupuesto).
export function mesesCerrados(movs, hoy) {
  const mes = hoy.slice(0, 7);
  return [1, 2, 3].map((d) => mesRelativo(mes, -d)).filter((mm) => movs.some((m) => m.fecha.startsWith(mm)));
}

// Grupo donde suma un fijo: el de su categoría si es de gasto; si no, «Otros» (o el último grupo de gasto).
export function grupoDeFijo(categoria, cats, grupos) {
  const gasto = grupos.filter((g) => g.tipo === 'gasto');
  const c = cats.find((x) => x.id === categoria);
  if (c && gasto.some((g) => g.id === c.grupo)) return c.grupo;
  return (gasto.find((g) => g.id === 'otros') || gasto[gasto.length - 1])?.id || null;
}

// recurrentes: los detectados (aprobados y candidatos). Solo cuentan los cargos de gasto.
export function fijosDetectados(recurrentes, cats, grupos) {
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  return recurrentes
    .filter((r) => r.importe < 0 && (!r.categoria || tipos.get(r.categoria) === 'gasto'))
    .map((r) => ({ id: r.id, nombre: r.nombre, importe: -mensual(r), grupo: grupoDeFijo(r.categoria, cats, grupos), periodo: r.periodo }))
    .filter((f) => f.grupo && f.importe > 0)
    .sort((a, b) => b.importe - a.importe);
}

// Respuestas de partida: medias (o null si no hay meses) de ingresos, ahorro y gasto por grupo.
export function propuesta({ movs, cats, grupos, hoy }) {
  const meses = mesesCerrados(movs, hoy);
  const gGasto = grupos.filter((g) => g.tipo === 'gasto');
  if (!meses.length) return { meses, ingreso: null, ahorro: null, mediaGrupo: new Map(gGasto.map((g) => [g.id, null])) };
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  let ingreso = 0;
  let ahorro = 0;
  const suma = new Map(gGasto.map((g) => [g.id, 0]));
  for (const mm of meses) {
    const t = totales(movs, tipos, ...rangoMes(mm));
    ingreso += t.ingresos;
    ahorro += t.ahorrado;
    for (const [g, v] of porGrupo(t.gasto, cats)) if (suma.has(g)) suma.set(g, suma.get(g) + v);
  }
  const n = meses.length;
  return {
    meses,
    ingreso: redondear(ingreso / n),
    ahorro: Math.max(0, redondear(ahorro / n)),
    mediaGrupo: new Map([...suma].map(([g, v]) => [g, redondear(v / n)])),
  };
}

export const fijosPorGrupo = (fijos) => fijos.reduce((m, f) => m.set(f.grupo, (m.get(f.grupo) || 0) + f.importe), new Map());

// Reparto del día a día con las medias: lo que sueles gastar en cada grupo menos sus fijos.
export function repartoConMedias(mediaGrupo, fijos) {
  const fg = fijosPorGrupo(fijos);
  return new Map([...mediaGrupo].map(([g, v]) => [g, v == null ? null : Math.max(0, redondear(v - (fg.get(g) || 0)))]));
}

export function cuentas({ ingreso, ahorro, fijos, reparto }) {
  const totalFijos = fijos.reduce((s, f) => s + f.importe, 0);
  const disponible = (ingreso || 0) - (ahorro || 0) - totalFijos;
  const repartido = [...reparto.values()].reduce((s, v) => s + (v || 0), 0);
  return { totalFijos, disponible, repartido, sinRepartir: disponible - repartido };
}

// Presupuestos que se guardan: cada grupo de gasto con sus fijos más su parte del día a día, el ahorro y los ingresos.
export function construir({ ingreso, ahorro, fijos, reparto, grupos }) {
  const fg = fijosPorGrupo(fijos);
  const salida = [];
  for (const g of grupos.filter((x) => x.tipo === 'gasto')) {
    const v = (fg.get(g.id) || 0) + (reparto.get(g.id) || 0);
    if (v > 0) salida.push({ id: 'g:' + g.id, importe: v });
  }
  const gAhorro = grupos.find((x) => x.tipo === 'ahorro');
  if (gAhorro && ahorro > 0) salida.push({ id: 'g:' + gAhorro.id, importe: ahorro });
  const gIngreso = grupos.find((x) => x.tipo === 'ingreso');
  if (gIngreso && ingreso > 0) salida.push({ id: 'g:' + gIngreso.id, importe: ingreso });
  return salida;
}
