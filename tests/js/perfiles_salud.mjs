// Tres perfiles INVENTADOS para el indicador de salud financiera: holgado, justo y frágil.
// Cada uno: 7 meses de movimientos (el actual a medias), cuentas con su serie de saldos y cargos fijos.
export const HOY = '2026-11-15';
const MESES = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
export const TIPOS = [['sueldo', 'ingreso'], ['supermercado', 'gasto'], ['alquiler', 'gasto'], ['inversiones', 'ahorro'], ['emergencia', 'ahorro'], ['restaurante', 'gasto']];

function construir({ sueldo, alquiler, gastoVar, inversion, saldoFinal, rojos = 0, descubierto = false }) {
  const movs = [];
  let id = 0;
  const mov = (fecha, importe, categoria) => movs.push({ id: 'p' + id++, fecha, importe, categoria, revisado: true, banco: 'ibercaja' });
  MESES.forEach((mm, i) => {
    const enRojo = i >= MESES.length - 1 - rojos && i < MESES.length - 1; // los últimos meses cerrados, en rojo
    mov(mm + '-01', -alquiler, 'alquiler');
    if (mm !== '2026-11') {
      mov(mm + '-10', -(gastoVar + (enRojo ? sueldo : 0)), 'supermercado');
      if (inversion) mov(mm + '-20', -inversion, 'inversiones');
      mov(mm + '-28', sueldo, 'sueldo');
    }
  });
  const serie = [['2026-05-01', saldoFinal], ['2026-11-01', saldoFinal]];
  if (descubierto) serie.splice(1, 0, ['2026-09-05', -20000], ['2026-09-12', saldoFinal]);
  const cuentas = [{ id: 'banco:ibercaja', origen: 'banco', tipo: 'cuenta', serie }];
  if (inversion) cuentas.push({ id: 'cartera', origen: 'cartera', tipo: 'inversion', serie: [['2026-05-01', 500000]] });
  const recurrentes = [{ id: 'alq', importe: -alquiler, periodo: 'mensual' }];
  return { movs, cuentas, recurrentes };
}

export const PERFILES = {
  // Ingresa 3.000, gasta 1.800 (alquiler 700), invierte 400 y tiene 15.000 en la cuenta.
  holgado: { ...construir({ sueldo: 300000, alquiler: 70000, gastoVar: 110000, inversion: 40000, saldoFinal: 1500000 }), presupuestoGasto: 200000, ajustes: { sinDeudas: true } },
  // Ingresa 2.000, gasta 1.900 (alquiler 900), sin inversión, 2.500 en la cuenta y un mes en rojo.
  justo: { ...construir({ sueldo: 200000, alquiler: 90000, gastoVar: 100000, inversion: 0, saldoFinal: 250000, rojos: 1 }), presupuestoGasto: 0, ajustes: {} },
  // Ingresa 1.500, gasta 1.550 (alquiler 1.100), 3 meses en rojo, 200 en la cuenta y días en descubierto.
  fragil: { ...construir({ sueldo: 150000, alquiler: 110000, gastoVar: 45000, inversion: 0, saldoFinal: 20000, rojos: 3, descubierto: true }), presupuestoGasto: 0, ajustes: {} },
};
