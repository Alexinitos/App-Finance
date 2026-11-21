// B-087: modelo que aprende solo. Bayesiano ingenuo multinomial sobre rasgos del movimiento:
// palabras del comercio (y trozos de 3 letras de la marca) y del concepto, tipo de movimiento del banco, tramo de importe y día de la semana.
// Se reentrena con cada movimiento confirmado (son pocos miles: entrenar cuesta milisegundos).
import { normalizarComercio } from './comercios.js';

const DIAS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
const TRAMOS = [300, 500, 1000, 2000, 5000, 10000, 30000, 100000];

export function rasgos(m) {
  const c = normalizarComercio(m.descripcion, m.concepto);
  const r = [];
  const palabras = String(m.comercio || c.clave).split(' ');
  for (const t of palabras) if (t.length >= 2) r.push('w:' + t);
  // B-114: trozos de 3 letras de la primera palabra (la marca), para reconocer variantes («MERCADONA» / «MERCADON»).
  const marca = palabras[0].replace(/[^A-Z]/g, '');
  if (marca.length >= 5 && !c.persona) for (let i = 0; i + 3 <= marca.length; i++) r.push('g:' + marca.slice(i, i + 3));
  for (const t of String(c.nota || '').split(' ')) if (t.length >= 3) r.push('n:' + t);
  if (c.persona) r.push('p:' + c.persona.split(' ')[0]);
  r.push('c:' + String(m.concepto || '').toUpperCase().replace(/\s+/g, '_'));
  const abs = Math.abs(m.importe || 0);
  r.push('i:' + (m.importe > 0 ? '+' : '-') + TRAMOS.findIndex((x) => abs < x));
  if (m.fecha) r.push('d:' + DIAS[new Date(m.fecha + 'T12:00:00Z').getUTCDay()]);
  return r;
}

export function entrenar(movs) {
  const porCat = new Map();
  const vocab = new Set();
  let n = 0;
  for (const m of movs) {
    if (!m.revisado || !m.categoria || m.partes?.length) continue;
    const e = porCat.get(m.categoria) || porCat.set(m.categoria, { docs: 0, total: 0, cuentas: new Map() }).get(m.categoria);
    e.docs++;
    n++;
    for (const t of rasgos(m)) {
      e.cuentas.set(t, (e.cuentas.get(t) || 0) + 1);
      e.total++;
      vocab.add(t);
    }
  }
  return { porCat, V: vocab.size, n };
}

// Probabilidad de cada categoría (ordenadas). Suavizado de Laplace; log-probabilidades para no desbordar.
export function predecir(modelo, m, alfa = 0.5) {
  if (!modelo || modelo.n === 0) return [];
  const rs = rasgos(m);
  const logs = [];
  for (const [cat, e] of modelo.porCat) {
    let lp = Math.log((e.docs + 1) / (modelo.n + modelo.porCat.size));
    for (const t of rs) lp += Math.log(((e.cuentas.get(t) || 0) + alfa) / (e.total + alfa * modelo.V));
    logs.push([cat, lp]);
  }
  const max = Math.max(...logs.map((x) => x[1]));
  const ex = logs.map(([c, l]) => [c, Math.exp(l - max)]);
  const suma = ex.reduce((s, x) => s + x[1], 0);
  return ex.map(([c, v]) => [c, v / suma]).sort((a, b) => b[1] - a[1]);
}

// Validación por fechas: entrena con el 80 % más antiguo y mide el acierto en el 20 % más reciente.
export function evaluar(movs) {
  const conf = movs.filter((m) => m.revisado && m.categoria && !m.partes?.length).sort((a, b) => (a.fecha > b.fecha ? 1 : -1));
  if (conf.length < 30) return null;
  const corte = Math.floor(conf.length * 0.8);
  const modelo = entrenar(conf.slice(0, corte));
  const prueba = conf.slice(corte);
  const aciertos = prueba.filter((m) => predecir(modelo, m)[0]?.[0] === m.categoria).length;
  return { acierto: aciertos / prueba.length, n: prueba.length };
}
