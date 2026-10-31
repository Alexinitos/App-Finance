// B-006: valida la cadena de saldos y reordena los movimientos dentro de cada día.
// Regla: saldo(n) = saldo(n-1) + importe(n). El banco puede listar mal el orden
// dentro de un mismo día; los días siempre deben cuadrar entre sí.

function encadenar(dia, apertura) {
  const pendientes = dia.slice();
  const orden = [];
  let actual = apertura;
  while (pendientes.length) {
    const i = pendientes.findIndex((m) => m.saldo === actual + m.importe);
    if (i < 0) return null;
    const [m] = pendientes.splice(i, 1);
    orden.push(m);
    actual = m.saldo;
  }
  return orden;
}

// movimientos: cronológicos por fecha (orden dentro del día indiferente).
// Devuelve { movimientos, cuadra, diasSinCuadrar, apertura, cierre }.
export function ordenarPorSaldo(movimientos) {
  const conSaldo = movimientos.every((m) => Number.isInteger(m.saldo));
  if (!movimientos.length || !conSaldo) {
    return { movimientos: movimientos.map((m, i) => ({ ...m, seq: i })), cuadra: null, diasSinCuadrar: [] };
  }
  const dias = [];
  for (const m of movimientos) {
    const ult = dias[dias.length - 1];
    if (ult && ult[0].fecha === m.fecha) ult.push(m);
    else dias.push([m]);
  }
  // Apertura: la que permite encadenar el primer día completo.
  const candidatas = [...new Set(dias[0].map((m) => m.saldo - m.importe))];
  let apertura = candidatas.find((a) => encadenar(dias[0], a)) ?? candidatas[0];
  const inicio = apertura;
  const salida = [];
  const diasSinCuadrar = [];
  for (const dia of dias) {
    const orden = encadenar(dia, apertura);
    if (orden) {
      salida.push(...orden);
      apertura = orden[orden.length - 1].saldo;
    } else {
      diasSinCuadrar.push(dia[0].fecha);
      salida.push(...dia);
      // Continúa desde el cierre esperado del día, si existe entre sus saldos.
      const esperado = apertura + dia.reduce((s, m) => s + m.importe, 0);
      apertura = dia.some((m) => m.saldo === esperado) ? esperado : dia[dia.length - 1].saldo;
    }
  }
  return {
    movimientos: salida.map((m, i) => ({ ...m, seq: i })),
    cuadra: diasSinCuadrar.length === 0,
    diasSinCuadrar,
    apertura: inicio,
    cierre: apertura,
  };
}
