// B-081: resumen semanal.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { resumenSemana, rachaSemanas, ultimoLunes } from '../analisis.js';
import { h, poner, icono, eurosRedondo, euros, hoyISO, nombreDia, mapaCategorias, barras, plural } from '../ui.js';

const sumarDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

export async function pintar(raiz, [lunesParam] = []) {
  const hoy = hoyISO();
  const lunes = /^\d{4}-\d{2}-\d{2}$/.test(lunesParam || '') ? lunesParam : ultimoLunes(hoy);
  const cats = await categorias();
  const mapa = mapaCategorias(cats);
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  const movs = await db.todos('movimientos');
  const presMes = (await db.todos('presupuestos')).filter((p) => tipos.get(p.id) === 'gasto').reduce((s, p) => s + p.importe, 0);
  const r = resumenSemana(movs, tipos, lunes, presMes);
  const racha = rachaSemanas(movs, tipos, lunes, presMes);
  const siguiente = sumarDias(lunes, 7);

  const cab = h('div', { class: 'cabecera' },
    h('div', {}, h('h1', {}, 'Tu semana'), h('span', { class: 'sec' }, `${nombreDia(r.lunes)} – ${nombreDia(r.domingo)}`)),
    h('div', { class: 'flechas-mes' },
      h('a', { href: `#/semana/${sumarDias(lunes, -7)}`, 'aria-label': 'Semana anterior' }, icono('M14.5 6 8.5 12l6 6')),
      siguiente <= hoy ? h('a', { href: `#/semana/${siguiente}`, 'aria-label': 'Semana siguiente' }, icono('M9.5 6l6 6-6 6')) : null));

  if (r.vacia) return poner(raiz, h('a', { class: 'enlace', href: '#/inicio' }, '‹ Inicio'), cab, h('p', { class: 'vacio' }, 'Semana sin movimientos'));

  const sube = r.sube ? mapa.get(r.sube.id) : null;
  poner(raiz,
    h('a', { class: 'enlace', href: '#/inicio' }, '‹ Inicio'),
    cab,
    h('section', { class: 'tarjeta insight' },
      h('span', { class: 'sec' }, 'Gastado'),
      h('span', { class: 'grande', id: 'total-semana' }, eurosRedondo(r.total)),
      r.pct !== null ? h('span', { class: 'variacion ' + (r.pct > 0 ? 'sube' : 'baja') }, `${r.pct > 0 ? '+' : '−'}${Math.abs(r.pct)} % frente a tu media (${eurosRedondo(r.media)})`) : null,
      barras(r.dias, { etiquetas: ['L', 'M', 'X', 'J', 'V', 'S', 'D'], etiqueta: 'Gasto de cada día de la semana' })),
    r.diasDentro !== null ? h('section', { class: 'tarjeta insight' },
      h('div', { class: 'linea' }, h('h2', {}, 'Dentro del presupuesto'), h('b', { id: 'dias-dentro' }, `${r.diasDentro} de 7 días`)),
      racha ? h('p', { class: 'frase' }, h('b', {}, plural(racha, 'semana')), racha === 1 ? ' dentro del presupuesto' : ' seguidas dentro del presupuesto') : null) : null,
    sube ? h('section', { class: 'tarjeta insight' },
      h('h2', {}, 'Lo que más sube'),
      h('a', { class: 'linea', href: `#/categoria/${sube.id}` }, h('span', {}, sube.nombre), h('span', { class: 'variacion sube' }, `${euros(r.sube.valor)} · media ${eurosRedondo(r.sube.media)}`))) : null,
    r.top.length ? h('section', { class: 'tarjeta insight' },
      h('h2', {}, 'Dónde más gastaste'),
      h('div', { class: 'lista-compacta' }, r.top.map((x) => h('div', { class: 'linea' }, h('span', {}, `${x.nombre} · ${plural(x.veces, 'vez', 'veces')}`), h('span', { class: 'sec' }, eurosRedondo(x.total)))))) : null,
  );
}
