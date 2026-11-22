// Movimientos INVENTADOS y difíciles para medir la categorización (v2.6): 12 meses con variantes de nombre
// (número de tienda, ciudad, prefijos de pasarela, nombres cortados), comercios ambiguos, una larga cola de
// comercios nuevos cada mes, Bizum con categorías mezcladas, recibos fijos y un 2 % de etiquetas cambiadas
// (como los despistes al confirmar). Semilla fija: siempre salen los mismos.
export function generar({ semilla = 11, meses = 12, ruido = 0.02 } = {}) {
  let s = semilla;
  const azar = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const elegir = (xs) => xs[Math.floor(azar() * xs.length)];
  const ponderado = (pares) => { let r = azar() * pares.reduce((a, [, p]) => a + p, 0); for (const [v, p] of pares) { if ((r -= p) <= 0) return v; } return pares[0][0]; };
  const entre = (a, b) => Math.round(a + azar() * (b - a));
  const CIUDADES = ['ZARAGOZA', 'MADRID', 'HUESCA', 'TERUEL', 'BARCELONA', 'VALENCIA'];
  const PREFIJOS = ['SUMUP *', 'ZTL*', 'SQ *', 'IZ *'];
  const APELLIDOS = ['GARCIA', 'LOPEZ', 'MARTIN', 'SANZ', 'ROYO', 'LAHOZ', 'ARNAL', 'BAILO', 'CEBRIAN', 'ESCO', 'FRAJ', 'GIMENO', 'LACASA', 'MALO', 'NAVARRO', 'PARDO'];
  const TIPOS = [
    ['BAR', 'bar', [150, 900]], ['CAFETERIA', 'bar', [150, 700]], ['TABERNA', 'bar', [600, 2500]],
    ['RESTAURANTE', 'restaurante', [1500, 6000]], ['ASADOR', 'restaurante', [2500, 7000]], ['PIZZERIA', 'restaurante', [1200, 3500]],
    ['FRUTERIA', 'supermercado', [400, 2500]], ['CARNICERIA', 'supermercado', [800, 3500]], ['PANADERIA', 'tiendas', [150, 700]],
    ['PELUQUERIA', 'peluqueria', [1200, 3500]], ['FARMACIA', 'salud', [300, 3000]], ['OPTICA', 'salud', [3000, 15000]],
    ['FERRETERIA', 'mantenimiento', [300, 4000]], ['ESTANCO', 'tabaco', [500, 1200]], ['GASOLINERA', 'coche', [3000, 7000]],
    ['LIBRERIA', 'formacion', [800, 4000]], ['BOUTIQUE', 'ropa', [2500, 9000]], ['PARKING', 'coche', [200, 1500]],
  ];
  // Comercios locales habituales: tipo + apellido; cada compra puede llevar variante.
  const locales = Array.from({ length: 34 }, (_, i) => { const [t, cat, rango] = TIPOS[i % TIPOS.length]; return { base: `${t} ${APELLIDOS[(i * 7) % APELLIDOS.length]}`, cat, rango, peso: 1 + (i % 5) }; });
  const variante = (base) => {
    let d = base;
    const r = azar();
    if (r < 0.25) d += ' ' + entre(10, 999);
    else if (r < 0.45) d += ' ' + elegir(CIUDADES);
    else if (r < 0.55) d = elegir(PREFIJOS) + d;
    if (azar() < 0.1) d = d.slice(0, 16);
    return d;
  };
  const ambiguos = [
    ['AMAZON MKTPLACE', [['ropa', 4], ['otros', 4], ['mantenimiento', 2]], [1200, 6000]],
    ['EL CORTE INGLES', [['ropa', 7], ['regalos', 3]], [2000, 12000]],
    ['PAYPAL *VARIOS', [['otros', 5], ['netflix', 3], ['formacion', 2]], [500, 4000]],
  ];
  const personas = [
    ['JUAN PEREZ ROY', [['restaurante', 7], ['bar', 3]], ['CENA', 'COMIDA', '']],
    ['LUIS GOMEZ', [['gimnasio', 8], ['otros-ocio', 2]], ['PADEL', 'PISTA', '']],
    ['ANA RUIZ', [['regalos', 6], ['restaurante', 4]], ['REGALO', 'CUMPLE', 'CENA', '']],
    ['PEDRO SANZ', [['viajes-alojamiento', 5], ['viajes-transporte', 5]], ['VIAJE', 'HOTEL', 'COCHE', '']],
    ['MARIA LOPEZ', [['bar', 6], ['otros-ocio', 4]], ['', 'CAÑAS', 'ENTRADAS']],
  ];
  const movs = [];
  let id = 0;
  const mov = (fecha, importe, concepto, descripcion, categoria, extra = {}) => {
    const cat = azar() < ruido ? elegir(['otros', 'bar', 'restaurante', 'supermercado', 'ropa']) : categoria;
    movs.push({ id: 'd' + id, fecha, importe, concepto, descripcion, categoria: cat, verdad: categoria, revisado: true, banco: 'ibercaja', seq: id++, ...extra });
  };
  const inicio = Date.UTC(2025, 11, 1);
  for (let k = 0; k < meses; k++) {
    const d0 = new Date(inicio); d0.setUTCMonth(d0.getUTCMonth() + k);
    const mm = d0.toISOString().slice(0, 7);
    const dia = (d) => `${mm}-${String(d).padStart(2, '0')}`;
    mov(dia(1), -82000, 'TRANSFERENCIA', `${elegir(['MES', 'ALQUILER PISO', 'PAGO'])} BENEF: MARTA RUIZ SOLER`, 'alquiler');
    mov(dia(4), -entre(4500, 9000), 'RECIBO', 'ELECTRICA DEL NORTE SA 1234567890', 'luz');
    mov(dia(6), -3990, 'RECIBO', 'TELEFONIA MOVIL XYZ 9876543210', 'telefono');
    mov(dia(7), -4200, 'RECIBO', 'CLUB DEPORTIVO ALTAMIRA', 'gimnasio');
    mov(dia(9), -1399, 'COMPRA TARJETA', 'SERIESPLUS.COM', 'netflix');
    if (k % 12 === 3) mov(dia(10), -38000, 'RECIBO', 'SEGUROS DEL HOGAR 5555', 'seguros');
    mov(dia(28), 215000, 'NOMINA', 'EMPRESA INVENTADA SL', 'sueldo');
    // Supermercados de cadena (los reconoce la biblioteca común).
    for (let j = 0; j < 6; j++) mov(dia(entre(1, 28)), -entre(1500, 9000), 'COMPRA TARJETA', variante(elegir(['MERCADONA', 'LIDL', 'CARREFOUR EXPRESS'])), 'supermercado');
    // Locales habituales.
    for (let j = 0; j < 40; j++) {
      const l = ponderado(locales.map((x) => [x, x.peso]));
      mov(dia(entre(1, 28)), -entre(...l.rango), 'COMPRA TARJETA', variante(l.base), l.cat);
    }
    // Ambiguos.
    for (let j = 0; j < 4; j++) { const [n, cats, r] = elegir(ambiguos); mov(dia(entre(1, 28)), -entre(...r), 'COMPRA TARJETA', variante(n), ponderado(cats)); }
    // Larga cola: comercios nuevos que no se repiten.
    for (let j = 0; j < 14; j++) {
      const [t, cat, r] = elegir(TIPOS);
      const nombre = azar() < 0.5 ? `${t} ${elegir(APELLIDOS)} ${String.fromCharCode(65 + k)}${j}` : `${elegir(['CASA', 'LA', 'EL', 'DON'])} ${elegir(APELLIDOS)}${k}${j}`;
      mov(dia(entre(1, 28)), -entre(...r), 'COMPRA TARJETA', nombre, cat);
    }
    // Bizum.
    for (let j = 0; j < 8; j++) {
      const [p, cats, notas] = elegir(personas);
      mov(dia(entre(1, 28)), -entre(500, 4000), 'IBERCAJA PAY', `BIZUM CARGO ${elegir(notas)} BENEF: ${p}`.replace('  ', ' '), ponderado(cats));
    }
  }
  return movs.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.seq - b.seq));
}
