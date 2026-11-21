// B-119: pagos con Apple Pay al momento. Un atajo del iPhone (Atajos › Automatización › Transacción, de Cartera)
// abre la app con #/apunte?importe=…&comercio=…&fecha=… y la app guarda un movimiento provisional, ya
// categorizado. Los datos van detrás de «#»: el navegador no los envía a ningún servidor.
// Al importar el extracto, cada provisional se casa con su movimiento real (mismo importe, pocos días después)
// y desaparece; si hay duda (varios candidatos), se queda y no se toca nada.
// La pantalla y la marca visual esperan a diseño: el enlace todavía no está activo en app.js.
import { aCentimos } from './formatos.js';
import { normalizarComercio } from './comercios.js';

export const BANCO_PROVISIONAL = 'provisional';
const DIAS_ANTES = 1;
const DIAS_DESPUES = 6;

// Importe tal como lo da el atajo: «12,50 €», «€12.50», «1.234,56 €», «-12,50». Siempre es un pago (negativo).
export function leerImporte(texto) {
  let s = String(texto ?? '').replace(/[^\d,.\-]/g, '');
  if (/^-?\d+\.\d{1,2}$/.test(s)) s = s.replace('.', ','); // punto decimal (iPhone en inglés)
  else if (/^-?\d{1,3}(,\d{3})+\.\d{1,2}$/.test(s)) s = s.replace(/,/g, '').replace('.', ',');
  const c = aCentimos(s);
  return c == null || c === 0 ? null : -Math.abs(c);
}

// Fecha del atajo («21 nov 2026, 13:05», ISO…) → AAAA-MM-DD; si no se entiende, hoy.
export function leerFecha(texto, hoy) {
  const s = String(texto ?? '');
  const iso = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso.slice(1).join('-');
  const dmy = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return hoy;
}

// Parámetros del enlace → apunte, o null si falta lo imprescindible.
export function leerApunte(consulta, hoy) {
  const p = new URLSearchParams(String(consulta || '').replace(/^.*\?/, ''));
  const importe = leerImporte(p.get('importe'));
  const comercio = String(p.get('comercio') || '').trim().slice(0, 80);
  if (!importe || !comercio) return null;
  const fecha = leerFecha(p.get('fecha'), hoy);
  const hora = (String(p.get('fecha') || '').match(/(\d{1,2}):(\d{2})/) || []).slice(1).join(':');
  return {
    id: `ap:${fecha}:${hora}:${importe}:${comercio.toUpperCase()}`, // el mismo pago dos veces no se duplica
    fecha, importe, descripcion: comercio.toUpperCase(), concepto: 'APPLE PAY', tarjeta: String(p.get('tarjeta') || '').slice(0, 40),
    banco: BANCO_PROVISIONAL, provisional: true, seq: 0,
  };
}

const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const palabra = (m) => normalizarComercio(m.descripcion, m.concepto).clave.split(' ')[0];

// Casa provisionales con movimientos reales recién leídos. Devuelve los nuevos (con lo que confirmaste en el
// provisional) y los provisionales casados, para quitarlos al guardar el lote (y devolverlos al deshacerlo).
export function casar(nuevos, provisionales) {
  const salida = nuevos.slice();
  const usados = new Set();
  const casados = [];
  for (const p of provisionales.filter((x) => x.provisional).sort((a, b) => (a.fecha < b.fecha ? -1 : 1))) {
    const cand = salida.map((m, i) => [m, i]).filter(([m, i]) => !usados.has(i) && !m.provisional && m.importe === p.importe
      && dias(p.fecha, m.fecha) >= -DIAS_ANTES && dias(p.fecha, m.fecha) <= DIAS_DESPUES);
    // Varios candidatos: vale si solo uno empieza por la misma palabra del comercio; si no, hay duda.
    const mismos = cand.length > 1 ? cand.filter(([m]) => palabra(m) === palabra(p)) : cand;
    if (mismos.length !== 1) continue;
    const [m, i] = mismos[0];
    usados.add(i);
    casados.push(p);
    salida[i] = p.revisado && p.categoria
      ? { ...m, categoria: p.categoria, sugerencia: null, revisado: true, confianza: 'alta', motivo: 'usuario', nota: m.nota || p.nota, provisionalDe: p.id }
      : { ...m, provisionalDe: p.id };
  }
  return { nuevos: salida, casados };
}
