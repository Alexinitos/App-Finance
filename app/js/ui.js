import { PENDIENTE } from './categorias.js';

// Utilidades de interfaz: creación de nodos sin innerHTML y formatos de pantalla.

export function h(etiqueta, attrs = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of hijos.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';
export function icono(d) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}

export const ICONOS = {
  revisar: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01',
  ok: 'm5 12.5 4.5 4.5L19 7.5',
  aviso: 'M12 8v5M12 16.5h.01M10.3 4.2 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z',
  buscar: 'M16 16l4 4M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Z',
  bajar: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14',
};

// 320469 → "3.204,69 €" (agrupa siempre los miles, también con 4 cifras).
export function euros(cent, { signo = false } = {}) {
  const neg = cent < 0;
  const abs = Math.abs(cent);
  const ent = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dec = String(abs % 100).padStart(2, '0');
  return (neg ? '-' : signo && cent > 0 ? '+' : '') + ent + ',' + dec + ' €';
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
export const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export function hoyISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function nombreDia(iso, hoy = hoyISO()) {
  const ayer = hoyISO(new Date(Date.parse(hoy + 'T12:00:00') - 86400000));
  if (iso === hoy) return 'Hoy';
  if (iso === ayer) return 'Ayer';
  const [a, m, d] = iso.split('-').map(Number);
  return `${d} ${MESES[m - 1]}` + (a !== Number(hoy.slice(0, 4)) ? ` ${a}` : '');
}

// Nombre provisional del comercio hasta B-010: texto del banco en tipo título.
export function nombreMovimiento(m) {
  const base = m.descripcion || m.concepto || 'Movimiento';
  return base.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
}

// cats: Map id → categoría. Pulsar la fila abre Revisar para ese movimiento.
export function filaMovimiento(m, cats = new Map(), { enlace = true } = {}) {
  const cat = (m.categoria && cats.get(m.categoria)) || PENDIENTE;
  const pendiente = !m.categoria;
  const ic = h('span', { class: 'icono' }, icono(cat.icono));
  ic.style.background = cat.fondo;
  ic.style.color = cat.tinta;
  const sub = h('span', { class: 'sub' + (pendiente ? ' pendiente' : '') }, pendiente ? (m.sugerencia && cats.get(m.sugerencia) ? `¿${cats.get(m.sugerencia).nombre}?` : 'Por revisar') : cat.nombre);
  return h(enlace ? 'a' : 'div', { class: 'fila', href: enlace ? `#/revisar/${m.id}` : null },
    ic,
    h('div', { class: 'txt' }, h('span', { class: 'nom' }, m.nombre || nombreMovimiento(m)), sub),
    h('span', { class: 'imp' + (m.importe > 0 ? ' ingreso' : '') }, m.importe < 0 ? euros(-m.importe) : euros(m.importe, { signo: true })));
}

export function mapaCategorias(lista) {
  return new Map(lista.map((c) => [c.id, c]));
}

export function sinAcentosUI(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// replaceChildren que ignora null/false (para hijos condicionales).
export function poner(el, ...hijos) {
  el.replaceChildren(...hijos.flat().filter((c) => c !== null && c !== undefined && c !== false));
}
