// B-042: datos de ejemplo (inventados) para probar la app sin datos propios.
import * as db from './db.js';
import { categorizarNuevos } from './clasificador.js';

export const LOTE_EJEMPLO = 'EJEMPLO';

const PLANTILLA = [
  // [día del mes, concepto, descripción, importe en céntimos, cada cuántos días (0 = mensual)]
  [1, 'TRANSFERENCIA OTRA ENTIDAD', 'ALQUILER . BENEF: CASERO EJEMPLO', -85000, 0],
  [3, 'RECIBO', 'IBERDROLA CLIENTES 0000000000001', -4520, 0],
  [5, 'RECIBO TELEFONO', 'MOVISTAR 0000000000002', -3500, 0],
  [8, 'TARJETA VISA', 'NETFLIX.COM', -1299, 0],
  [28, 'NOMINA', 'EMPRESA EJEMPLO SL NOMINA', 210000, 0],
  [0, 'TARJETA VISA', 'MERCADONA EJEMPLO', -4300, 6],
  [0, 'TARJETA VISA', 'LIDL EJEMPLO', -2100, 9],
  [0, 'TARJETA VISA', 'METRO DE MADRID', -150, 2],
  [0, 'TARJETA VISA', 'BOLT.EU 123456', -1250, 11],
  [0, 'TARJETA VISA', 'BAR LA ESQUINA', -820, 4],
  [0, 'TARJETA VISA', 'MAQUINAS VENDING 12', -150, 3],
  [0, 'TARJETA VISA', 'REPSOL 4455', -5500, 14],
  [0, 'TARJETA VISA', 'ZARA 123', -3995, 25],
  [0, 'IBERCAJA PAY', 'BIZUM CARGO AMIGO EJEMPLO CENA . BENEF: AMIGO EJEMPLO', -2500, 17],
];

export async function cargarEjemplo(hoy = new Date().toISOString().slice(0, 10)) {
  const dia = 86400000;
  const fin = Date.parse(hoy + 'T12:00:00Z');
  const inicio = fin - 90 * dia;
  const movs = [];
  for (const [d, concepto, descripcion, importe, cada] of PLANTILLA) {
    for (let t = inicio; t <= fin; t += dia) {
      const f = new Date(t);
      const toca = cada ? Math.round((t - inicio) / dia) % cada === 0 : f.getUTCDate() === d;
      if (!toca) continue;
      // Variación pequeña y estable para que no todo sea idéntico.
      const ajuste = cada ? 1 + (((t / dia) % 7) - 3) / 20 : 1;
      movs.push({ fecha: f.toISOString().slice(0, 10), concepto, descripcion, importe: Math.round(importe * ajuste), referencia: '', fechaValor: null });
    }
  }
  movs.sort((a, b) => (a.fecha > b.fecha ? 1 : -1));
  let saldo = 300000;
  const conSaldo = movs.map((m, i) => { saldo += m.importe; return { ...m, saldo, seq: i, id: `ej${i}`, banco: 'ibercaja', ejemplo: true }; });
  const listos = await categorizarNuevos(conSaldo);
  await db.guardarLote({ id: LOTE_EJEMPLO, creado: new Date().toISOString(), banco: 'ibercaja', fichero: 'datos de ejemplo', n: listos.length, desde: listos[0].fecha, hasta: listos[listos.length - 1].fecha }, listos);
  if ((await db.contar('presupuestos')) === 0) {
    await db.guardar('presupuestos', { id: 'supermercado', importe: 30000, ejemplo: true }, { id: 'bar', importe: 6000, ejemplo: true }, { id: 'taxis', importe: 3000, ejemplo: true });
  }
  return listos.length;
}

export async function hayEjemplo() {
  return !!(await db.obtener('lotes', LOTE_EJEMPLO));
}

export async function borrarEjemplo() {
  await db.deshacerLote(LOTE_EJEMPLO);
  for (const p of await db.todos('presupuestos')) if (p.ejemplo) await db.borrar('presupuestos', p.id);
}
