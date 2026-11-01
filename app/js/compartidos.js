// B-085 / B-086: gastos compartidos y devoluciones (Bizum o transferencias recibidas ↔ gastos recientes).

const DIA = 86400000;

// Tu parte de un gasto compartido (céntimos, positivo).
export function miParte(m) {
  if (!m.compartido) return Math.abs(m.importe);
  if (Number.isInteger(m.compartido.miParte)) return Math.min(Math.abs(m.importe), Math.max(0, m.compartido.miParte));
  const n = Math.max(1, m.compartido.personas || 1);
  return Math.round(Math.abs(m.importe) / n);
}

// Lo que te deben de un gasto compartido: el resto menos lo ya devuelto (ingresos enlazados con reembolsa).
export function teDeben(m, movs) {
  if (!m.compartido || m.importe >= 0) return 0;
  const devuelto = movs.filter((x) => x.reembolsa === m.id && x.importe > 0).reduce((s, x) => s + x.importe, 0);
  return Math.max(0, Math.abs(m.importe) - miParte(m) - devuelto);
}

export function pendientesDeCobro(movs, hoy, dias = 120) {
  const desde = new Date(Date.parse(hoy) - dias * DIA).toISOString().slice(0, 10);
  return movs.filter((m) => m.compartido && m.fecha >= desde).map((m) => ({ m, debe: teDeben(m, movs) })).filter((x) => x.debe > 0)
    .sort((a, b) => (b.m.fecha > a.m.fecha ? 1 : -1));
}

const esRecibido = (m) => m.importe > 0 && /^(BIZUM RECIBIDO|TRANSFERENCIA RECIBIDA)/.test(m.comercio || '');

// B-086: ¿de qué gasto reciente es esta devolución? Busca gastos de los 14 días anteriores cuyo importe sea
// el recibido multiplicado por un número entero de personas (o el mismo, si te lo devuelven entero).
export function sugerirDevolucion(ingreso, movs, tipos = new Map()) {
  if (!esRecibido(ingreso) || ingreso.reembolsa) return null;
  const desde = new Date(Date.parse(ingreso.fecha) - 14 * DIA).toISOString().slice(0, 10);
  let mejor = null;
  for (const g of movs) {
    if (g.importe >= 0 || g.fecha < desde || g.fecha > ingreso.fecha || g.partes?.length) continue;
    const tipo = tipos.get(g.categoria);
    if (tipo === 'traspaso' || tipo === 'ahorro' || /^(BIZUM ENVIADO|TRANSFERENCIA ENVIADA)/.test(g.comercio || '')) continue;
    const abs = Math.abs(g.importe);
    if (abs < ingreso.importe * 0.98) continue;
    let personas = null;
    let ajuste = 0;
    if (g.compartido) {
      // Ya compartido: encaja si lo recibido es la parte de otro y aún te deben al menos eso.
      if (teDeben(g, movs) < ingreso.importe * 0.95) continue;
      ajuste = Math.abs(miParte(g) - ingreso.importe) / ingreso.importe;
      if (ajuste > 0.1) continue;
      personas = g.compartido.personas || Math.round(abs / ingreso.importe);
    } else {
      const r = abs / ingreso.importe;
      const n = Math.round(r);
      ajuste = Math.abs(r - n) / Math.max(1, n);
      // Cuantas más personas, más fácil encajar por casualidad: la tolerancia se estrecha.
      if (n < 1 || n > 10 || ajuste > Math.min(0.08, 0.16 / n)) continue;
      personas = n;
    }
    const dias = (Date.parse(ingreso.fecha) - Date.parse(g.fecha)) / DIA;
    const puntos = (1 - ajuste * 5) + (1 - dias / 15) * 0.5 + Math.min(abs / 10000, 1) * 0.2;
    if (!mejor || puntos > mejor.puntos) mejor = { gasto: g, personas, puntos };
  }
  return mejor;
}
