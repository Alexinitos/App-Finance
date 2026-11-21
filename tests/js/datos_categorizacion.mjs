// Movimientos inventados para medir la categorización (8 meses, ya confirmados). Semilla fija.
export function generar() {
  let s = 7;
  const azar = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const elegir = (xs) => xs[Math.floor(azar() * xs.length)];
  const movs = [];
  let id = 0;
  const mov = (fecha, importe, concepto, descripcion, categoria) => {
    movs.push({ id: 'x' + id, fecha, importe, concepto, descripcion, categoria, revisado: true, banco: 'ibercaja', seq: id++ });
  };
  const tiendas = [
    [['MERCADONA 2345 ZARAGOZA', 'MERCADONA HUESCA', 'MERCADON ZARAGOZA'], 'supermercado', [1500, 6000]],
    [['LIDL SUPERMERCADOS 0012', 'LIDL ZGZ CENTRO'], 'supermercado', [800, 4000]],
    [['BAR LA ESQUINA', 'BAR LA ESQUINA ZGZ'], 'bar', [250, 1800]],
    [['TABERNA EL SUR', 'TABERNA EL SUR 2'], 'bar', [600, 2500]],
    [['PIZZERIA NAPOLI', 'PIZZERIA NAPOLI CENTRO'], 'restaurante', [1500, 4500]],
    [['FARMACIA LOPEZ', 'FARMACIA LOPEZ 24H'], 'otros', [300, 2500]],
    [['ZARA 1234 ZARAGOZA', 'ZARA ONLINE'], 'ropa', [2000, 8000]],
    [['REPSOL ESTACION 77', 'REPSOL A2 KM 300'], 'coche', [3000, 6000]],
  ];
  for (let mes = 3; mes <= 10; mes++) {
    const mm = String(mes).padStart(2, '0');
    const dia = (d) => `2026-${mm}-${String(d).padStart(2, '0')}`;
    mov(dia(1), -75000, 'TRANSFERENCIA', `${elegir(['MES', 'PAGO', 'SIN CONCEPTO'])} BENEF: MARTA RUIZ SOLER`, 'alquiler');
    mov(dia(5), -3990, 'RECIBO', 'CLUB DEPORTIVO ALTAMIRA', 'gimnasio');
    mov(dia(28), 210000, 'NOMINA', 'EMPRESA INVENTADA SL', 'sueldo');
    for (let k = 0; k < 4; k++) mov(dia(2 + k * 6), -elegir([1200, 1500, 2000]), 'IBERCAJA PAY', `BIZUM CARGO ${elegir(['CENA', 'PIZZA', 'SIN CONCEPTO', ''])} BENEF: JUAN PEREZ`, 'restaurante');
    for (let k = 0; k < 2; k++) mov(dia(3 + k * 10), -500, 'IBERCAJA PAY', `BIZUM CARGO ${elegir(['PISTA', 'SIN CONCEPTO'])} BENEF: LUIS GOMEZ`, 'gimnasio');
    for (let k = 0; k < 40; k++) {
      const [descs, cat, [a, b]] = elegir(tiendas);
      mov(dia(1 + Math.floor(azar() * 27)), -Math.round(a + azar() * (b - a)), 'COMPRA TARJETA', elegir(descs), cat);
    }
  }
  return movs;
}
