// B-082: Inicio configurable. «Te quedan» siempre arriba y los pendientes siempre abajo (solo si hay algo que hacer);
// en medio, las tarjetas que elijas y en el orden que quieras. Se guarda en ajustes.inicio = { orden, ocultas }.
import * as db from './db.js';

export const TARJETAS = [
  { id: 'ritmo', nombre: 'Ritmo del mes', sub: 'Gráfica y equilibrio' },
  { id: 'semana', nombre: 'Esta semana', sub: 'Gasto de cada día' },
  { id: 'proximos', nombre: 'Próximos cargos', sub: 'Fijos de los próximos 7 días' },
  { id: 'patrimonio', nombre: 'Patrimonio', sub: 'Lo que tienes hoy' },
  { id: 'salud', nombre: 'Píldora de salud', sub: 'Arriba, junto a Ajustes' },
];
const POR_DEFECTO = { orden: TARJETAS.map((t) => t.id), ocultas: ['proximos', 'patrimonio'] };

// Normaliza lo guardado: ids conocidos, sin repetir; las tarjetas nuevas se añaden al final, ocultas.
export function normalizar(valor) {
  const conocidos = TARJETAS.map((t) => t.id);
  if (!valor || !Array.isArray(valor.orden)) return { orden: [...POR_DEFECTO.orden], ocultas: [...POR_DEFECTO.ocultas] };
  const orden = [...new Set(valor.orden.filter((x) => conocidos.includes(x)))];
  const nuevas = conocidos.filter((x) => !orden.includes(x));
  return { orden: [...orden, ...nuevas], ocultas: [...new Set([...(valor.ocultas || []).filter((x) => conocidos.includes(x)), ...nuevas.filter((x) => POR_DEFECTO.ocultas.includes(x))])] };
}

export async function leer() {
  return normalizar((await db.obtener('ajustes', 'inicio'))?.valor);
}

export async function guardar(cfg) {
  await db.guardar('ajustes', { clave: 'inicio', valor: normalizar(cfg) });
}

export function mover(cfg, id, delta) {
  const orden = [...cfg.orden];
  const i = orden.indexOf(id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= orden.length) return cfg;
  [orden[i], orden[j]] = [orden[j], orden[i]];
  return { ...cfg, orden };
}

export function alternar(cfg, id, visible) {
  const ocultas = cfg.ocultas.filter((x) => x !== id);
  if (!visible) ocultas.push(id);
  return { ...cfg, ocultas };
}
