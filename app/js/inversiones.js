// B-033 / B-100 / B-038: inversiones. Cálculos puros sobre las operaciones (compras y ventas) y los precios.
// Importes en céntimos enteros; participaciones y precios por participación con decimales (euros).

const DIA = 86400000;
const aDia = (f) => Date.parse(f + 'T00:00:00Z');
const deDia = (t) => new Date(t).toISOString().slice(0, 10);

// Posiciones por activo con coste medio: una venta reduce el coste en la misma proporción que las participaciones.
export function posiciones(operaciones) {
  const mapa = new Map();
  const ops = [...operaciones].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  for (const o of ops) {
    const p = mapa.get(o.isin) || { isin: o.isin, nombre: o.nombre, clase: o.clase, participaciones: 0, coste: 0, aportado: 0, realizado: 0, operaciones: 0, primera: o.fecha, ultimaFecha: null, ultimoPrecio: null, comisiones: 0 };
    p.operaciones++;
    p.comisiones += o.comision || 0;
    if (o.tipo === 'compra') {
      p.participaciones += o.participaciones;
      p.coste += o.importe + (o.comision || 0);
      p.aportado += o.importe + (o.comision || 0);
    } else if (o.tipo === 'venta') {
      const vendidas = Math.min(p.participaciones, Math.abs(o.participaciones));
      const parte = p.participaciones > 0 ? vendidas / p.participaciones : 0;
      const costeQuitado = Math.round(p.coste * parte);
      p.coste -= costeQuitado;
      p.participaciones -= vendidas;
      p.aportado -= o.importe - (o.comision || 0);
      p.realizado += o.importe - (o.comision || 0) - costeQuitado;
    }
    if (o.precio) { p.ultimoPrecio = o.precio; p.ultimaFecha = o.fecha; }
    mapa.set(o.isin, p);
  }
  return [...mapa.values()].filter((p) => p.participaciones > 1e-9 || p.realizado !== 0);
}

// Valor de una posición con un precio por participación (euros) → céntimos.
export const valorDe = (participaciones, precio) => Math.round(participaciones * precio * 100);

// Precio de un activo en una fecha: el último conocido hasta ese día (histórico guardado o, si no hay, compras).
export function precioEn(historico, fecha) {
  let v = null;
  for (const [f, p] of historico || []) { if (f > fecha) break; v = p; }
  return v;
}

// Cartera valorada: precios = Map(isin → { precio, fecha }) (los actuales); si falta, el de la última compra.
export function cartera(operaciones, precios = new Map()) {
  const ps = posiciones(operaciones).filter((p) => p.participaciones > 1e-9);
  const lista = ps.map((p) => {
    const actual = precios.get(p.isin);
    const precio = actual?.precio ?? p.ultimoPrecio;
    const valor = precio ? valorDe(p.participaciones, precio) : null;
    return { ...p, precio, fechaPrecio: actual?.fecha ?? p.ultimaFecha, fuente: actual ? 'mercado' : 'compra', valor, ganancia: valor == null ? null : valor - p.coste, rentabilidad: valor == null || !p.coste ? null : (valor - p.coste) / p.coste };
  }).sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0));
  const valor = lista.reduce((s, p) => s + (p.valor ?? 0), 0);
  const coste = lista.reduce((s, p) => s + p.coste, 0);
  const aportado = posiciones(operaciones).reduce((s, p) => s + p.aportado, 0);
  for (const p of lista) p.peso = valor ? (p.valor ?? 0) / valor : 0;
  return { posiciones: lista, valor, coste, aportado, ganancia: valor - coste, rentabilidad: coste ? (valor - coste) / coste : null, todosConMercado: lista.every((p) => p.fuente === 'mercado') };
}

// Rentabilidad anual (TIR, «XIRR»): flujos [[fecha, céntimos]] (aportaciones negativas) y el valor de hoy como entrada final.
export function tir(flujos, valorFinal, hoy) {
  const fl = [...flujos, [hoy, valorFinal]];
  if (fl.length < 2 || !flujos.length) return null;
  const t0 = aDia(fl[0][0]);
  const años = fl.map(([f]) => (aDia(f) - t0) / (365 * DIA));
  if (años[años.length - 1] < 30 / 365) return null; // menos de un mes: no tiene sentido anualizar
  const vpn = (r) => fl.reduce((s, [, v], i) => s + v / Math.pow(1 + r, años[i]), 0);
  let lo = -0.99, hi = 10;
  let flo = vpn(lo), fhi = vpn(hi);
  if (flo * fhi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = vpn(mid);
    if (Math.abs(fm) < 1) return mid;
    if (flo * fm < 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; }
  }
  return (lo + hi) / 2;
}

export function flujosDe(operaciones) {
  return [...operaciones].sort((a, b) => (a.fecha < b.fecha ? -1 : 1)).map((o) => [o.fecha, o.tipo === 'compra' ? -(o.importe + (o.comision || 0)) : o.importe - (o.comision || 0)]);
}

// B-100: evolución reconstruida. historicos = Map(isin → [[fecha, precio]] ordenado). Un punto cada `paso` días
// desde la primera compra hasta hoy (y siempre el de hoy). Sin histórico de un activo, usa el precio de sus compras.
export function evolucion(operaciones, historicos = new Map(), hoy, paso = 7) {
  const ops = [...operaciones].sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  if (!ops.length) return [];
  const comprasPorIsin = new Map();
  for (const o of ops) if (o.precio) (comprasPorIsin.get(o.isin) || comprasPorIsin.set(o.isin, []).get(o.isin)).push([o.fecha, o.precio]);
  const fechas = [];
  for (let t = aDia(ops[0].fecha); t < aDia(hoy); t += paso * DIA) fechas.push(deDia(t));
  fechas.push(hoy);
  const puntos = [];
  const part = new Map();
  let aportado = 0;
  let i = 0;
  for (const f of fechas) {
    while (i < ops.length && ops[i].fecha <= f) {
      const o = ops[i++];
      part.set(o.isin, (part.get(o.isin) || 0) + o.participaciones);
      aportado += o.tipo === 'compra' ? o.importe + (o.comision || 0) : -(o.importe - (o.comision || 0));
    }
    let valor = 0;
    for (const [isin, n] of part) {
      if (n <= 1e-9) continue;
      const p = precioEn(historicos.get(isin), f) ?? precioEn(comprasPorIsin.get(isin), f);
      if (p) valor += valorDe(n, p);
    }
    puntos.push({ fecha: f, valor, aportado });
  }
  return puntos;
}

// Aportación media al mes en los últimos `meses` meses completos (compras menos ventas).
export function aportacionMensual(operaciones, hoy, meses = 6) {
  const fin = hoy.slice(0, 7);
  const [a, m] = fin.split('-').map(Number);
  const desde = new Date(Date.UTC(a, m - 1 - meses, 1)).toISOString().slice(0, 7);
  const enRango = operaciones.filter((o) => o.fecha.slice(0, 7) >= desde && o.fecha.slice(0, 7) < fin);
  const meses_con = new Set(enRango.map((o) => o.fecha.slice(0, 7))).size;
  if (meses_con < Math.min(3, meses)) return null;
  const total = enRango.reduce((s, o) => s + (o.tipo === 'compra' ? o.importe + (o.comision || 0) : -o.importe), 0);
  return Math.round(total / meses);
}

// B-038: proyección con aportación mensual y rentabilidad anual. Devuelve el valor al final de cada año.
export function proyeccion(valorHoy, aporteMes, rentAnual, años = 10) {
  const rm = Math.pow(1 + rentAnual, 1 / 12) - 1;
  const serie = [];
  let v = valorHoy;
  let aportado = 0;
  for (let mes = 1; mes <= años * 12; mes++) {
    v = v * (1 + rm) + aporteMes;
    aportado += aporteMes;
    if (mes % 12 === 0) serie.push({ año: mes / 12, valor: Math.round(v), aportado });
  }
  return serie;
}

// Meses hasta llegar a una meta (null si no se llega en 50 años).
export function mesesHasta(meta, valorHoy, aporteMes, rentAnual) {
  if (valorHoy >= meta) return 0;
  const rm = Math.pow(1 + rentAnual, 1 / 12) - 1;
  let v = valorHoy;
  for (let mes = 1; mes <= 600; mes++) {
    v = v * (1 + rm) + aporteMes;
    if (v >= meta) return mes;
  }
  return null;
}

export const ESCENARIOS = [['prudente', 'Prudente', 0.03], ['media', 'Media', 0.05], ['optimista', 'Optimista', 0.07]];
