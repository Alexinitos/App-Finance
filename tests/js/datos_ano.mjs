// v2.9: dos años inventados (2025 y 2026 hasta el 20 de noviembre) para el resumen del año y la subida de los fijos.
export const HOY = '2026-11-20';
const mov = (fecha, comercio, nombre, importe, categoria, concepto = 'TARJETA VISA') =>
  ({ id: `a-${fecha}-${comercio}-${importe}`, fecha, comercio, nombre, descripcion: nombre, concepto, importe, categoria, revisado: true, banco: 'ibercaja' });

export function generar() {
  const movs = [];
  for (let a = 2025; a <= 2026; a++) {
    for (let m = 1; m <= 12; m++) {
      const mm = String(m).padStart(2, '0');
      const f = (d) => `${a}-${mm}-${String(d).padStart(2, '0')}`;
      if (f(28) > HOY && f(1) > HOY) continue;
      const nuevo = a === 2026 && m >= 3; // desde marzo de 2026 suben Netflix y el alquiler
      if (f(1) <= HOY) movs.push(mov(f(1), 'TRANSFERENCIA', 'Alquiler', nuevo ? -88000 : -85000, 'alquiler', 'TRANSFERENCIA OTRA ENTIDAD'));
      if (f(1) <= HOY) movs[movs.length - 1].descripcion = 'ALQUILER . BENEF: CASERO EJEMPLO';
      if (f(8) <= HOY) movs.push(mov(f(8), 'NETFLIX', 'Netflix', nuevo ? -1399 : -1299, 'netflix'));
      if (f(5) <= HOY) movs.push(mov(f(5), 'MOVISTAR', 'Movistar', -3500, 'telefono', 'RECIBO TELEFONO'));
      if (f(28) <= HOY) movs.push(mov(f(28), 'EMPRESA EJEMPLO', 'Nómina', 210000, 'sueldo', 'NOMINA'));
      for (const d of [3, 10, 17, 24]) if (f(d) <= HOY) movs.push(mov(f(d), 'MERCADONA', 'Mercadona', -(4000 + (m * 37 + d) % 900) * (m === 12 ? 2 : 1), 'supermercado'));
      if (m === 8 && f(12) <= HOY) movs.push(mov(f(12), 'IBERIA', 'Iberia', -42000, 'viajes-transporte'));
    }
  }
  return movs;
}
