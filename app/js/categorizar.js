// B-012 / B-015: motor de categorización por capas.
// 1 reglas del usuario · 2 concepto del banco y traspasos propios · 3 biblioteca personal (Excel)
// 4 historial confirmado · 5 biblioteca común · 6 pistas de palabras (Bizum, transferencias) · 7 pendiente.
// confianza: alta (se asigna sola) · media / baja (va a Revisar con propuesta).

import { normalizarComercio } from './comercios.js';
import { BIBLIOTECA_COMUN, buscar } from './biblioteca.js';
import { predecir } from './modelo.js';

// Palabras en el nombre del comercio (pagos con tarjeta): solo sugieren (confianza baja).
const PISTAS_COMERCIO = [
  [/\b(CAFE|BAR|PUB|TABERNA|BRASSERIE|CERVECERIA|CERVESERIA|BODEGA|COCKTAIL|LOUNGE|CLUB)\b/, 'bar'],
  [/\b(RESTAURANT|RESTAURANTE|PIZZA|PIZZERIA|SUSHI|BURGER|KEBAB|TAPAS|MESON|CAFETERIA|BRASA|ASADOR|TRATTORIA|BISTRO|CREPERIE|FRITERIE)\b/, 'restaurante'],
  [/\b(ESTANCO|EXPENDIDURIA|EXPENDURIA|TABAC|TABACOS)\b/, 'tabaco'],
  [/\b(PADEL|PLAYTOMIC|ANYBUDDY|GYM|FITNESS|WELLPASS|EGYM|SPORT|SPORTS)\b/, 'gimnasio'],
  [/\b(PARKING|APARCAMIENTO|ITV|GASOLINERA|PLENERGY|REPSOL|CEPSA|MOEVE|BP|SHELL|GALP|PETRONOR|ESTACION|AUTOPISTA|PEAJE)\b/, 'coche'],
  [/\b(HELADERIA|OBRADOR|PANADERIA|BOULANGERIE|PASTELERIA|KIOSKO|KIOSCO|ALIMENTACION|SUPERETTE|EPICERIE)\b/, 'tiendas'],
  [/\b(HOTEL|HOSTAL|APARTAMENTOS|CAMPING)\b/, 'viajes-alojamiento'],
  [/\b(FARMACIA|PHARMACIE|OPTICA|CLINICA|DENTAL|FISIOTERAPIA)\b/, 'salud'],
  [/\b(FERRETERIA|BRICO|BRICOLAJE)\b/, 'mantenimiento'],
  [/\b(LIBRERIA|ACADEMIA|AUTOESCUELA)\b/, 'formacion'],
  [/\b(PELUQUERIA|BARBER|BARBERIA|COIFFURE|HAIR)\b/, 'peluqueria'],
];

const PISTAS = [
  [/\b(PISO|ALQUILER|RENTA|LOYER)\b/, 'alquiler'],
  [/\b(CENA|COMIDA|SUSHI|PIZZA|BURGER|RESTAURANTE|ALMUERZO|DESAYUNO)\b/, 'restaurante'],
  [/\b(CERVEZA|CERVEZAS|BAR|COPAS|BIRRAS|CAÑAS)\b/, 'bar'],
  [/\b(PADEL|FUTBOL|TENIS|GIMNASIO|GYM)\b/, 'gimnasio'],
  [/\b(VIAJE|AIRBNB|HOTEL|SALOU|VUELO|TREN)\b/, 'viajes-otros'],
  [/\b(DEUDA|DEUDAS|REEMBOLSO|DEVOLUCION)\b/, 'reembolsos'],
  [/\b(MERCADONA|SUPER|COMPRA)\b/, 'supermercado'],
  [/\b(TAXI|UBER|BOLT|CABIFY)\b/, 'taxis'],
  [/\b(REGALO|CUMPLE|CUMPLEAÑOS|DESPEDIDA)\b/, 'otros-ocio'],
  [/\b(AHORRO|AHORROS)\b/, 'ahorros'],
];

// Códigos de comercio de las tarjetas (ISO 18245), los más habituales.
const MCC = [
  [[5411, 5422], 'supermercado'], [[5441, 5451, 5462, 5499, 5921], 'tiendas'],
  [[5812, 5814], 'restaurante'], [[5813], 'bar'], [[5993], 'tabaco'],
  [[4111, 4131], 'transporte'], [[4121], 'taxis'], [[4112, 4411, 4511, 4582, 4722], 'viajes-transporte'],
  [[7011, 7012], 'viajes-alojamiento'], [[5541, 5542, 5983, 7523, 4784, 7542, 7538], 'coche'],
  [[5611, 5621, 5631, 5641, 5651, 5655, 5661, 5691, 5699, 5948], 'ropa'], [[7230, 7298], 'peluqueria'],
  [[7941, 7997], 'gimnasio'], [[7832, 7922, 7929, 7991, 7996, 7999], 'entretenimiento'], [[4814], 'telefono'],
];
const MCC_MAPA = new Map(MCC.flatMap(([cs, cat]) => cs.map((c) => [c, cat])));
export function categoriaMcc(mcc) {
  const n = Number(mcc);
  if (!n) return null;
  if (n >= 3000 && n <= 3350) return 'viajes-transporte'; // aerolíneas
  if (n >= 3351 && n <= 3500) return 'coche';             // alquiler de coches
  if (n >= 3501 && n <= 3999) return 'viajes-alojamiento'; // hoteles
  return MCC_MAPA.get(n) || null;
}

// Titular: nombre que aparece a la vez como beneficiario de transferencias salientes y
// ordenante de entrantes (transferencias entre cuentas propias). Se compara por las 3 primeras palabras.
export function detectarTitular(movimientos) {
  const tres = (s) => s.split(/\s+/).slice(0, 3).join(' ');
  const sale = new Map();
  const entra = new Set();
  for (const m of movimientos) {
    if (!/^TRANSFERENCIA/i.test(m.concepto || '')) continue;
    const c = normalizarComercio(m.descripcion, m.concepto);
    if (!c.persona) continue;
    const k = tres(c.persona);
    if (c.clave === 'TRANSFERENCIA ENVIADA') sale.set(k, (sale.get(k) || 0) + 1);
    else entra.add(k);
  }
  let mejor = null;
  for (const [k, n] of sale) if (entra.has(k) && (!mejor || n > mejor[1])) mejor = [k, n];
  return mejor ? mejor[0] : null;
}

// contexto: { reglas: [{clave, categoria, origen}], historial: Map(clave → Map(cat → n)), titular }
export function categorizar(m, ctx) {
  const com0 = normalizarComercio(m.descripcion, m.concepto);
  // B-065: comercios unidos por el usuario (variantes del mismo sitio).
  const destino = ctx.unir?.get(com0.clave);
  const com = destino ? { ...com0, clave: destino, nombre: ctx.alias?.get(destino) || com0.nombre } : com0;
  const nombre = ctx.alias?.get(com.clave) || com.nombre;
  // B-125/B-126: lo que sueles marcar como dieta con esta cuenta y este comercio (o en esta cuenta en general).
  const dieta = sugerirDieta(ctx, m.banco, com.clave);
  const r = (categoria, confianza, motivo) => ({ comercio: com.clave, nombre, categoria, confianza, motivo, dieta });
  const CON = String(m.concepto || '').toUpperCase();

  // Reglas del usuario: primero las de rango de importe que encajan, luego la general.
  if (!com.persona) {
    // B-127: una regla puede valer solo para una cuenta; la de esa cuenta gana a la general.
    const todas = ctx.reglas.filter((x) => x.origen === 'usuario' && x.clave === com.clave && (!x.cuenta || x.cuenta === m.banco));
    const propias = todas.filter((x) => x.cuenta);
    const rus = propias.length ? propias : todas;
    const abs = Math.abs(m.importe);
    const conRango = (x) => x.importeMin != null || x.importeMax != null;
    const ru = rus.filter(conRango).find((x) => (x.importeMin ?? 0) <= abs && abs <= (x.importeMax ?? Infinity)) || rus.find((x) => !conRango(x));
    if (ru?.preguntar) {
      const h = ctx.historial.get(com.clave);
      const ultima = h ? [...h.entries()].sort((a, b) => b[1] - a[1])[0][0] : ru.categoria;
      return r(ultima || null, ultima ? 'media' : null, 'preguntar');
    }
    if (ru) return r(ru.categoria, 'alta', 'regla');
  }

  if (CON === 'NOMINA') return r('sueldo', 'alta', 'concepto');
  if (CON.startsWith('IMPUESTO')) return r('impuestos', 'alta', 'concepto');
  if (CON === 'RECIBO TELEFONO') return r('telefono', 'alta', 'concepto');
  if (CON.startsWith('LIQUIDACION INTERESES') || CON === 'INTERESES') return r(m.importe > 0 ? 'otros-ingresos' : 'otros', 'alta', 'concepto');
  // Trade Republic: compras de fondos y bonificaciones.
  if (CON === 'COMPRA DE VALORES') return r('inversiones', 'alta', 'concepto');
  if (CON === 'VENTA DE VALORES') return r('inversiones', 'alta', 'concepto');
  if (CON === 'SAVEBACK' || CON === 'DIVIDENDO' || CON === 'PEA MARKETING') return r('otros-ingresos', 'alta', 'concepto');

  if (com.persona && ctx.titular && com.persona.startsWith(ctx.titular)) {
    // Traspaso a / desde una cuenta propia: no es gasto ni ingreso.
    const nota = com.nota || '';
    if (m.importe < 0 && /\bAHORRO/.test(nota)) return r('ahorros', 'alta', 'traspaso');
    return r('traspaso', 'alta', 'traspaso');
  }

  // Fuentes con evidencia: cada una aporta una distribución y una confianza; se combinan con pesos que se
  // ajustan solos con lo que confirmas (B-089). Las pistas débiles solo cuentan si no hay nada mejor.
  const fuentes = [];
  if (!com.persona) {
    const personal = buscar(com.clave, ctx.excel || ctx.reglas.filter((x) => x.origen === 'excel'));
    if (personal) fuentes.push(['biblioteca', [[personal.categoria, 1]], personal.clave === com.clave ? 0.97 : personal.clave.length >= 5 ? 0.86 : 0.6]);
    const h = ctx.historial.get(com.clave);
    if (h) {
      const total = [...h.values()].reduce((x, y) => x + y, 0);
      const dist = [...h.entries()].map(([c, n]) => [c, n / total]);
      fuentes.push(['historial', dist, total >= 2 ? 0.95 : 0.88]);
    }
    // B-126: lo confirmado con la misma cuenta pesa más que el historial general cuando difiere.
    const hc = m.banco ? ctx.porCuenta?.get(m.banco + '|' + com.clave) : null;
    if (hc && h) {
      const total = [...hc.values()].reduce((x, y) => x + y, 0);
      const general = [...h.entries()].sort((x, y) => y[1] - x[1])[0][0];
      const propia = [...hc.entries()].sort((x, y) => y[1] - x[1])[0][0];
      if (propia !== general) fuentes.push(['cuenta', [...hc.entries()].map(([c, n]) => [c, n / total]), total >= 2 ? 0.97 : 0.9]);
    }
    // B-142: comercio parecido a uno que ya categorizaste (variantes: número de tienda, ciudad, nombre cortado).
    const par = h ? null : parecido(com.clave, ctx.historial);
    if (par) {
      const total = [...par.cats.values()].reduce((x, y) => x + y, 0);
      fuentes.push(['parecido', [...par.cats.entries()].map(([c, n]) => [c, n / total]), 0.5 + 0.4 * par.sim]);
    }
    // La biblioteca común (genérica) solo cuenta si no hay historial tuyo (ni un comercio tuyo muy parecido)
    // y no contradice tu biblioteca.
    let comun = h || (par && par.sim >= 0.7) ? null : buscar(com.clave, BIBLIOTECA_COMUN);
    if (comun && personal && comun.categoria !== personal.categoria) comun = null;
    if (comun) fuentes.push(['comun', [[comun.categoria, 1]], comun.clave === com.clave || comun.clave.length >= 5 ? 0.93 : 0.7]);
  }
  // B-112: mismo importe que otros meses (alquiler, cuotas, recibos fijos) → misma categoría.
  const fijo = ctx.fijos?.get(claveFija(com, m.importe));
  if (fijo) {
    const meses = [...fijo.values()].reduce((x, y) => x + y.size, 0);
    if (meses >= 2) fuentes.push(['fijo', [...fijo.entries()].map(([c, ms]) => [c, ms.size / meses]), fijo.size === 1 ? 0.93 : 0.6]);
  }
  // B-113: Bizum y transferencias, lo que sueles categorizar con esa persona.
  const per = com.persona ? ctx.personas?.get(clavePersona(com.persona)) : null;
  if (per) {
    const total = [...per.values()].reduce((x, y) => x + y, 0);
    fuentes.push(['persona', [...per.entries()].map(([c, n]) => [c, n / total]), total >= 3 ? 0.7 : 0.5]);
  }
  // B-141: palabra del nombre que dice el tipo de comercio (PELUQUERIA, FARMACIA, GASOLINERA…). Antes solo contaba
  // si no había nada más; ahora es una fuente (cuyo peso se ajusta sola), salvo que ya lo hayas categorizado tú.
  if (!com.persona && !ctx.historial.get(com.clave)) {
    const tipo = PISTAS_COMERCIO.find(([re]) => re.test(com.clave));
    if (tipo) fuentes.push(['nombre', [[tipo[1], 1]], 0.65]);
  }
  // Código de comercio de la tarjeta (MCC), cuando el banco lo da.
  const porMcc = categoriaMcc(m.mcc);
  if (porMcc && !com.persona) fuentes.push(['mcc', [[porMcc, 1]], 0.8]);
  if (ctx.modelo && ctx.modelo.n >= 30) {
    const dist = predecir(ctx.modelo, { ...m, comercio: com.clave });
    if (dist.length) fuentes.push(['modelo', dist.slice(0, 6), 0.75]);
  }
  if (!fuentes.length) {
    let pista = null;
    if (!com.persona) for (const [re, cat] of PISTAS_COMERCIO) if (re.test(com.clave)) { pista = cat; break; }
    const texto = (com.nota || '') + ' ' + String(m.descripcion || '').toUpperCase();
    if (!pista) for (const [re, cat] of PISTAS) if (re.test(texto)) { pista = cat; break; }
    if (pista) fuentes.push(['pista', [[pista, 1]], 0.4]);
    else if (com.clave === 'BIZUM RECIBIDO') fuentes.push(['pista', [[ 'reembolsos', 1]], 0.3]);
  }
  if (!fuentes.length) return { ...r(null, null, 'ninguno'), probs: [], fuentes: {} };
  return combinar(fuentes, ctx, r);
}

// B-142: parecido por trozos de 3 letras (índice invertido que se va completando con el historial).
const trozos = (clave) => {
  const t = new Set();
  for (const w of clave.split(' ')) {
    if (w.length < 3 || /\d/.test(w)) continue;
    const x = ` ${w} `;
    for (let i = 0; i + 3 <= x.length; i++) t.add(x.slice(i, i + 3));
  }
  return t;
};
const indices = new WeakMap();
export function parecido(clave, historial, minimo = 0.6) {
  if (!historial?.size) return null;
  let ix = indices.get(historial);
  if (!ix) indices.set(historial, (ix = { claves: new Set(), por: new Map(), tam: new Map() }));
  if (ix.claves.size !== historial.size) {
    for (const k of historial.keys()) {
      if (ix.claves.has(k)) continue;
      ix.claves.add(k);
      const t = trozos(k);
      ix.tam.set(k, t.size);
      for (const g of t) (ix.por.get(g) || ix.por.set(g, []).get(g)).push(k);
    }
  }
  const mios = trozos(clave);
  if (mios.size < 3) return null;
  const comunes = new Map();
  for (const g of mios) for (const k of ix.por.get(g) || []) if (k !== clave) comunes.set(k, (comunes.get(k) || 0) + 1);
  let mejor = null;
  for (const [k, n] of comunes) {
    if (ix.tam.get(k) < 6) continue; // claves muy cortas («BAR») estarían contenidas en casi todo
    // Media de Jaccard y de cuánto del comercio conocido está dentro del nuevo (la ciudad o el número no penalizan tanto).
    const sim = (n / (mios.size + ix.tam.get(k) - n) + n / ix.tam.get(k)) / 2;
    if (sim >= minimo && (!mejor || sim > mejor.sim)) mejor = { clave: k, sim };
  }
  return mejor ? { ...mejor, cats: historial.get(mejor.clave) } : null;
}

// Peso de cada fuente según su acierto con lo que has confirmado (media con un previo de 85 %).
export function factorFuente(stats, fuente) {
  const s = stats?.[fuente];
  if (!s) return 1;
  const acierto = (s.a + 8.5) / (s.t + 10);
  return Math.min(1.12, Math.max(0.4, acierto / 0.85));
}

function combinar(fuentes, ctx, r) {
  // Mezcla de opiniones: cada fuente pesa según su confianza (ajustada por lo que ha acertado) y la
  // probabilidad de que todas fallen es el producto de sus fallos. Así dos fuentes que coinciden refuerzan
  // la propuesta y dos que discrepan la dejan en duda.
  const puntos = new Map();
  const aporte = new Map(); // fuente que más aporta a cada categoría
  let fallan = 1;
  let peso = 0;
  for (const [nombre, dist, conf] of fuentes) {
    const c = Math.min(0.99, conf * factorFuente(ctx.aprendizaje?.fuentes, nombre));
    for (const [cat, p] of dist) {
      const v = c * p;
      puntos.set(cat, (puntos.get(cat) || 0) + v);
      if (!aporte.has(cat) || aporte.get(cat)[1] < v) aporte.set(cat, [nombre, v]);
    }
    peso += c;
    fallan *= 1 - c;
  }
  const conocido = 1 - fallan;
  const probs = [...puntos.entries()].map(([c, v]) => [c, (v / peso) * conocido]).sort((a, b) => b[1] - a[1]);
  const [cat, p] = probs[0];
  const umbral = ctx.aprendizaje?.umbral ?? 0.85;
  const confianza = p >= umbral ? 'alta' : p >= 0.5 ? 'media' : 'baja';
  return { ...r(cat, confianza, aporte.get(cat)[0]), prob: Math.round(p * 1000) / 1000, probs: probs.slice(0, 6).map(([c, v]) => [c, Math.round(v * 1000) / 1000]),
    fuentes: Object.fromEntries(fuentes.map(([n, d]) => [n, [...d].sort((x, y) => y[1] - x[1])[0][0]])) };
}

// Claves de las fuentes B-112 y B-113 (la persona por sus 2 primeras palabras: el banco a veces corta el nombre).
export const clavePersona = (persona) => String(persona).split(/\s+/).slice(0, 2).join(' ');
export const claveFija = (com, importe) => (com.persona ? 'p:' + clavePersona(com.persona) : 'c:' + com.clave) + '|' + importe;

// Lo confirmado que alimenta historial, personas e importes fijos. Se puede ir añadiendo de uno en uno
// (la medición hacia atrás lo usa así).
export function memoria() {
  return { historial: new Map(), personas: new Map(), fijos: new Map(), porCuenta: new Map(), dietas: new Map() };
}
export function recordar(mem, m) {
  if (!m.revisado || !m.categoria || m.partes?.length) return;
  const com = normalizarComercio(m.descripcion, m.concepto);
  const sumar = (mapa, k, cat) => { const c = mapa.get(k) || mapa.set(k, new Map()).get(k); c.set(cat, (c.get(cat) || 0) + 1); };
  if (m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio)) {
    sumar(mem.historial, m.comercio, m.categoria);
    if (m.banco) sumar(mem.porCuenta, m.banco + '|' + m.comercio, m.categoria);
  }
  // B-125: veces marcado como dieta por cuenta+comercio y por cuenta (solo gastos).
  if (m.banco && m.importe < 0) for (const k of [m.banco + '|' + (m.comercio || ''), m.banco]) {
    const d = mem.dietas.get(k) || mem.dietas.set(k, { si: 0, n: 0 }).get(k);
    d.n++; if (m.dieta) d.si++;
  }
  if (com.persona) sumar(mem.personas, clavePersona(com.persona), m.categoria);
  if (m.fecha) {
    const k = claveFija(com.persona ? com : { clave: m.comercio || com.clave }, m.importe);
    const c = mem.fijos.get(k) || mem.fijos.set(k, new Map()).get(k);
    (c.get(m.categoria) || c.set(m.categoria, new Set()).get(m.categoria)).add(m.fecha.slice(0, 7));
  }
}
export function memoriaDe(movimientos) {
  const mem = memoria();
  for (const m of movimientos) recordar(mem, m);
  return mem;
}

export const historialDe = (movimientos) => memoriaDe(movimientos).historial;

// B-125: propone marcar dieta si con esta cuenta y comercio lo marcas casi siempre; si el comercio es nuevo
// en la cuenta, si en esa cuenta lo habitual (de lo pagado en comida) es dieta.
export function sugerirDieta(ctx, banco, clave) {
  if (!banco || !ctx.dietas) return false;
  const c = ctx.dietas.get(banco + '|' + clave);
  if (c && c.n >= 2) return c.si / c.n >= 0.6;
  const b = ctx.dietas.get(banco);
  return !!b && b.n >= 3 && b.si / b.n >= 0.5;
}

// Aplica el resultado a un movimiento. Solo la confianza alta asigna categoría.
export function aplicar(m, res) {
  const out = { ...m, comercio: res.comercio, nombre: res.nombre, confianza: res.confianza, motivo: res.motivo,
    prob: res.prob ?? null, probs: res.probs || [], fuentes: res.fuentes || {} };
  // La dieta solo se propone en gastos sin revisar; se confirma en Revisar.
  if (!m.revisado && m.importe < 0) out.dietaSugerida = !!res.dieta;
  if (res.confianza === 'alta') { out.categoria = res.categoria; out.sugerencia = null; }
  else { out.categoria = null; out.sugerencia = res.categoria; }
  return out;
}
