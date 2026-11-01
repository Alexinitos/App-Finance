// B-099: precios de la cartera. Pide a /api/precios (mismo dominio; solo ISIN o símbolos) como mucho una vez por
// hora y guarda el resultado en la base de datos. Sin conexión o si la fuente falla, se usa lo último guardado.
import * as db from './db.js';

const HORA = 3600000;

export async function guardados() {
  return new Map((await db.todos('precios')).map((p) => [p.id, p]));
}

// ids: ISIN o símbolos; desde: primera fecha de la que hace falta histórico. forzar: ignora la hora de espera.
export async function actualizar(ids, desde, { forzar = false, espera = 8000 } = {}) {
  const previos = await guardados();
  const pendientes = ids.filter((id) => forzar || !previos.get(id) || Date.now() - (previos.get(id).pedido || 0) > HORA || (previos.get(id).desde || '9999') > desde);
  if (!pendientes.length || typeof fetch !== 'function') return { precios: previos, errores: {}, actualizado: false };
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), espera);
  try {
    const r = await fetch(`/api/precios?ids=${encodeURIComponent(pendientes.join(','))}&desde=${desde}`, { signal: control.signal, headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`Precios no disponibles (${r.status})`);
    const datos = await r.json();
    const nuevos = Object.entries(datos.precios || {}).map(([id, p]) => ({ id, precio: p.precio, fecha: p.fecha, moneda: p.moneda, simbolo: p.simbolo, historico: p.historico || [], desde, pedido: Date.now() }));
    if (nuevos.length) await db.guardar('precios', ...nuevos);
    return { precios: await guardados(), errores: datos.errores || {}, actualizado: nuevos.length > 0 };
  } catch (e) {
    return { precios: previos, errores: { general: e.name === 'AbortError' ? 'Sin respuesta de la fuente de precios' : e.message }, actualizado: false };
  } finally {
    clearTimeout(reloj);
  }
}

// Mapas para inversiones.js: actuales (isin → {precio, fecha}) e históricos (isin → [[fecha, precio]]).
export function mapas(guardadosMap) {
  const actuales = new Map();
  const historicos = new Map();
  for (const [id, p] of guardadosMap) {
    if (typeof p.precio === 'number') actuales.set(id, { precio: p.precio, fecha: p.fecha });
    if (p.historico?.length) historicos.set(id, p.historico);
  }
  return { actuales, historicos };
}
