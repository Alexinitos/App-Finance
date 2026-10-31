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

// B-026: ocultar importes (se activa desde Ajustes o el ojo de Inicio).
let ocultos = false;
export function setOcultos(v) { ocultos = !!v; document.documentElement.classList.toggle('importes-ocultos', ocultos); }
export function importesOcultos() { return ocultos; }

// 320469 → "3.204,69 €" (agrupa siempre los miles, también con 4 cifras).
export function euros(cent, { signo = false } = {}) {
  if (ocultos) return '•••• €';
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
  return h(enlace ? 'a' : 'div', { class: 'fila', href: enlace ? (pendiente ? `#/revisar/${m.id}` : `#/movimiento/${m.id}`) : null },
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

// Anillo de progreso (SVG). fraccion 0..1; contenido: nodo centrado encima.
export function anillo({ tam = 124, grosor = 12, fraccion = 0, color = '#0A66D8', pista = '#E8F0FC', contenido = null, clase = '' }) {
  const r = (tam - grosor) / 2;
  const c = 2 * Math.PI * r;
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', `0 0 ${tam} ${tam}`);
  s.setAttribute('width', tam);
  s.setAttribute('height', tam);
  s.setAttribute('aria-hidden', 'true');
  const circulo = (stroke, dash) => {
    const e = document.createElementNS(SVG, 'circle');
    e.setAttribute('cx', tam / 2); e.setAttribute('cy', tam / 2); e.setAttribute('r', r);
    e.setAttribute('fill', 'none'); e.setAttribute('stroke', stroke); e.setAttribute('stroke-width', grosor);
    if (dash !== undefined) {
      e.setAttribute('stroke-linecap', 'round');
      e.setAttribute('stroke-dasharray', `${dash} ${c}`);
      e.setAttribute('transform', `rotate(-90 ${tam / 2} ${tam / 2})`);
    }
    return e;
  };
  s.append(circulo(pista));
  const f = Math.max(0, Math.min(1, fraccion));
  if (f > 0) s.append(circulo(color, (c * f).toFixed(1)));
  const caja = h('div', { class: 'anillo ' + clase }, s, contenido ? h('div', { class: 'centro' }, contenido) : null);
  caja.style.width = tam + 'px';
  caja.style.height = tam + 'px';
  return caja;
}

// Colores por nivel de aviso del presupuesto.
export function tonoAviso(nivel) {
  return nivel >= 100 ? ['#C62828', '#FBE4E4'] : nivel >= 90 ? ['#C2570C', '#FDEEE1'] : ['#0A66D8', '#E8F0FC'];
}

// "12,5" | "12" → céntimos (entrada del usuario).
export function leerEuros(texto) {
  const s = String(texto ?? '').trim().replace(/\s|€/g, '').replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// Vuelve a pintar la pantalla actual (las pantallas se pintan fuera del documento y luego se colocan).
export function refrescar() {
  window.dispatchEvent(new Event('hashchange'));
}

// 320469 → "3.205 €" (sin céntimos, para cifras de resumen).
export function eurosRedondo(cent) {
  if (ocultos) return '•••• €';
  return euros(Math.round(cent / 100) * 100).replace(',00 €', ' €');
}
