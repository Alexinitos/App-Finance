// B-111: medir el acierto de la categorización con lo que ya confirmaste, sin esperar.
// Prueba hacia atrás: se recorren los confirmados por fecha (los 500 más recientes) y cada uno se categoriza solo con lo confirmado
// antes (historial, personas, importes fijos y modelo), como si fuera nuevo. Tus reglas no cuentan: salen de
// esos mismos confirmados y lo darían por acertado. Todo se calcula en el dispositivo.
import { categorizar, memoria, recordar } from './categorizar.js';
import { entrenar } from './modelo.js';

const REENTRENAR_CADA = 25; // o cada 10 % de lo visto, lo que sea mayor
const MEDIR_ULTIMOS = 500; // lo anterior solo alimenta la memoria: con años de datos sigue siendo rápido

// Umbral para asignar sola: el menor que, con lo medido, acierta al menos el objetivo (mínimo 15 casos).
export function calcularUmbral(muestras, objetivo = 0.95) {
  for (let t = 0.6; t <= 0.981; t += 0.02) {
    const sobre = muestras.filter(([p]) => p >= t);
    if (sobre.length < 15) break;
    const ok = sobre.filter(([, a]) => a).length / sobre.length;
    if (ok >= objetivo) return Math.round(t * 100) / 100;
  }
  return 0.85;
}

// base: { excel, titular, alias, unir, aprendizaje } del contexto real. Devuelve null con menos de 30 confirmados.
export function medir(movimientos, base = {}) {
  const conf = movimientos.filter((m) => m.revisado && m.categoria && !m.partes?.length && m.fecha).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  if (conf.length < 30) return null;
  const mem = memoria();
  const vistos = [];
  let modelo = null;
  const umbral = base.aprendizaje?.umbral ?? 0.85;
  const porFuente = {};
  const confusiones = new Map(); // «real → propuesta · fuente» de los fallos, para ver dónde se equivoca
  const muestras = [];
  let asignados = 0;
  let aciertosAsignados = 0;
  let aciertos = 0;
  const inicio = Math.max(0, conf.length - MEDIR_ULTIMOS);
  for (const m of conf.slice(0, inicio)) { recordar(mem, m); vistos.push(m); }
  for (const m of conf.slice(inicio)) {
    if (vistos.length >= 30 && (!modelo || vistos.length - modelo.n >= Math.max(REENTRENAR_CADA, vistos.length / 10))) modelo = entrenar(vistos);
    const ctx = { ...base, reglas: [], modelo, ...mem };
    const res = categorizar({ ...m, categoria: null }, ctx);
    const ok = res.categoria === m.categoria;
    const prob = res.prob ?? (res.confianza === 'alta' ? 1 : 0);
    if (res.categoria) {
      const f = porFuente[res.motivo] || (porFuente[res.motivo] = { a: 0, t: 0 });
      f.t++; if (ok) f.a++;
      if (!ok) { const k = `${m.categoria}→${res.categoria}·${res.motivo}`; confusiones.set(k, (confusiones.get(k) || 0) + 1); }
      muestras.push([prob, ok]);
    }
    if (ok) aciertos++;
    if (res.categoria && (res.prob == null ? res.confianza === 'alta' : res.prob >= umbral)) { asignados++; if (ok) aciertosAsignados++; }
    recordar(mem, m);
    vistos.push(m);
  }
  return {
    n: conf.length - inicio,
    asignados,
    cobertura: asignados / (conf.length - inicio),
    acierto: asignados ? aciertosAsignados / asignados : null, // en lo que se habría asignado solo
    aciertoPropuesta: aciertos / (conf.length - inicio),                 // la primera propuesta, asignada o no
    porFuente,
    umbralSugerido: calcularUmbral(muestras),
    confusiones: [...confusiones].sort((a, b) => b[1] - a[1]).slice(0, 10),
    muestras, // [probabilidad, acertó] de cada propuesta: con ellas se recalcula todo para otro umbral
  };
}

// B-143: lo asignado solo y su acierto con otro umbral, sin repetir la medición.
export function conUmbral(medida, umbral) {
  if (!medida) return null;
  const sobre = medida.muestras.filter(([p]) => p >= umbral);
  const ok = sobre.filter(([, a]) => a).length;
  return { ...medida, asignados: sobre.length, cobertura: sobre.length / medida.n, acierto: sobre.length ? ok / sobre.length : null };
}
