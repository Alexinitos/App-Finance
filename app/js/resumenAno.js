// B-040: resumen del año (cálculo puro). No inventa nada: sin movimientos en el año, sinDatos.
// B-039: inflación personal de tus cargos fijos (lo que pagas hoy por lo mismo que hace un año).
import { totales, porGrupo } from './calculos.js';
import { topComercios } from './analisis.js';
import { detectar } from './recurrentes.js';

const DIA = 86400000;

// Años con movimientos, del más reciente al más antiguo.
export function añosConDatos(movs) {
  return [...new Set(movs.map((m) => m.fecha.slice(0, 4)))].sort().reverse();
}

// movs: todos; tipos: Map categoría → tipo; cats: categorías (con grupo); año: 'AAAA'; hoy: 'AAAA-MM-DD'.
export function resumenAño({ movs, tipos, cats = [], grupos = [], año, hoy }) {
  const desde = `${año}-01-01`;
  const finAño = `${año}-12-31`;
  const hasta = hoy < finAño ? hoy : finAño;
  const delAño = movs.filter((m) => m.fecha >= desde && m.fecha <= hasta);
  if (!delAño.length || hoy < desde) return { año, sinDatos: true };
  const completo = hoy > finAño;
  const t = totales(movs, tipos, desde, hasta);

  // Gasto por mes (null = sin datos o aún no ha llegado).
  const conDatos = new Set(delAño.map((m) => Number(m.fecha.slice(5, 7))));
  const porMes = Array.from({ length: 12 }, (_, i) => {
    const mm = String(i + 1).padStart(2, '0');
    if (!conDatos.has(i + 1)) return null;
    return totales(movs, tipos, `${año}-${mm}-01`, `${año}-${mm}-31`).gastos;
  });
  // Mes más caro y más barato: solo meses cerrados (el mes en curso aún no ha terminado).
  const mesHoy = hoy.slice(0, 7);
  const cerrados = porMes.map((v, i) => ({ mes: i + 1, gastos: v })).filter((x) => x.gastos !== null && `${año}-${String(x.mes).padStart(2, '0')}` < mesHoy);
  const ordenados = [...cerrados].sort((a, b) => b.gastos - a.gastos);
  const masCaro = ordenados.length >= 2 ? ordenados[0] : null;
  const masBarato = ordenados.length >= 2 ? ordenados[ordenados.length - 1] : null;

  // Por grupo de gasto, de mayor a menor.
  const g = porGrupo(t.gasto, cats);
  const infoGrupo = new Map(grupos.map((x) => [x.id, x]));
  const porGrupos = [...g].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
    .map(([id, v]) => ({ id, nombre: infoGrupo.get(id)?.nombre || id, color: infoGrupo.get(id)?.color || 'gris', importe: v, pct: t.gastos ? Math.round((v / t.gastos) * 100) : 0 }));

  const top = topComercios(movs, desde, hasta, 5);

  // Cargos fijos: lo que se fue en los recurrentes de gasto detectados.
  const ids = new Set();
  for (const r of detectar(movs, tipos)) if (r.importe < 0) for (const id of r.ids) ids.add(id);
  let fijos = 0;
  for (const m of delAño) if (ids.has(m.id) && m.importe < 0 && !m.dieta) fijos -= m.importe;

  // Frente al mismo periodo del año anterior, solo si ese periodo tiene datos en los mismos meses.
  const añoAnt = String(Number(año) - 1);
  const mesesAnt = new Set(movs.filter((m) => m.fecha >= `${añoAnt}-01-01` && m.fecha <= `${añoAnt}${hasta.slice(4)}`).map((m) => Number(m.fecha.slice(5, 7))));
  let anterior = null;
  if ([...conDatos].every((x) => mesesAnt.has(x))) {
    const ta = totales(movs, tipos, `${añoAnt}-01-01`, `${añoAnt}${hasta.slice(4)}`);
    if (ta.gastos > 0) anterior = { año: añoAnt, gastos: ta.gastos, ingresos: ta.ingresos, pct: Math.round(((t.gastos - ta.gastos) / ta.gastos) * 100) };
  }

  return {
    año, completo, desde, hasta, meses: conDatos.size, movimientos: delAño.length,
    ingresos: t.ingresos, gastos: t.gastos, ahorrado: t.ahorrado,
    tasaAhorro: t.ingresos > 0 ? Math.round(((t.ingresos - t.gastos) / t.ingresos) * 100) : null,
    porMes, masCaro, masBarato, porGrupos,
    topImporte: top.porImporte, topVisitas: top.porVisitas[0] || null,
    fijos, pctFijos: t.gastos ? Math.round((fijos / t.gastos) * 100) : 0,
    anterior,
  };
}

// B-039: para cada cargo fijo de gasto, el último cargo frente al de hace un año (±45 días).
// Devuelve null si ningún fijo tiene un año de historia. pct: subida conjunta, ponderada por lo que pagas al año.
export function inflacionFijos(movs, tipos, hoy) {
  const porId = new Map(movs.map((m) => [m.id, m]));
  const lista = [];
  for (const r of detectar(movs, tipos)) {
    if (r.importe >= 0) continue;
    const cargos = r.ids.map((id) => porId.get(id)).filter(Boolean).sort((a, b) => (a.fecha > b.fecha ? 1 : -1));
    const ultimo = cargos[cargos.length - 1];
    if (!ultimo || (Date.parse(hoy) - Date.parse(ultimo.fecha)) / DIA > Math.max(60, r.dias * 2)) continue; // ya no se cobra
    const objetivo = Date.parse(ultimo.fecha) - 365 * DIA;
    let hace = null;
    for (const c of cargos) {
      const d = Math.abs(Date.parse(c.fecha) - objetivo) / DIA;
      if (d <= 45 && (!hace || d < hace.d)) hace = { c, d };
    }
    if (!hace) continue;
    const antes = -hace.c.importe;
    const ahora = -ultimo.importe;
    const veces = Math.max(1, Math.round(365 / r.dias));
    lista.push({ id: r.id, nombre: r.nombre, categoria: r.categoria, antes, ahora, desde: hace.c.fecha, hasta: ultimo.fecha,
      pct: Math.round(((ahora - antes) / antes) * 1000) / 10, alAño: (ahora - antes) * veces, anualAntes: antes * veces, anualAhora: ahora * veces });
  }
  if (!lista.length) return null;
  const antes = lista.reduce((s, x) => s + x.anualAntes, 0);
  const ahora = lista.reduce((s, x) => s + x.anualAhora, 0);
  const subidas = lista.filter((x) => x.ahora > x.antes).sort((a, b) => b.alAño - a.alAño);
  const bajadas = lista.filter((x) => x.ahora < x.antes).sort((a, b) => a.alAño - b.alAño);
  return { pct: Math.round(((ahora - antes) / antes) * 1000) / 10, alAño: ahora - antes, comparados: lista.length, subidas, bajadas, iguales: lista.length - subidas.length - bajadas.length };
}
