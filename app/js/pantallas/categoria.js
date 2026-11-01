// B-067: detalle de una categoría. Gasto del mes frente a su presupuesto, evolución de 12 meses y movimientos del mes.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { totales, rangoMes, mesRelativo, aviso } from '../calculos.js';
import { tendencia } from '../analisis.js';
import { h, poner, icono, euros, eurosRedondo, hoyISO, MESES_LARGOS, mapaCategorias, filaMovimiento, barras, tonoAviso, plural } from '../ui.js';

export async function pintar(raiz, [id, mesParam] = []) {
  const mes = /^\d{4}-\d{2}$/.test(mesParam || '') ? mesParam : hoyISO().slice(0, 7);
  const cats = await categorias();
  const mapa = mapaCategorias(cats);
  const c = mapa.get(id);
  if (!c) return poner(raiz, h('a', { class: 'enlace', href: '#/presupuesto' }, '‹ Presupuesto'), h('p', { class: 'vacio' }, 'Categoría no encontrada'));
  const tipos = new Map(cats.map((x) => [x.id, x.tipo]));
  const movs = await db.todos('movimientos');
  const pres = (await db.obtener('presupuestos', id))?.importe || 0;
  const t = totales(movs, tipos, ...rangoMes(mes));
  const gastado = (c.tipo === 'ahorro' ? t.ahorro : t.gasto).get(id) || 0;
  const delMes = movs.filter((m) => m.fecha.startsWith(mes) && (m.categoria === id || m.partes?.some((p) => p.categoria === id)))
    .sort((a, b) => (b.fecha > a.fecha ? 1 : b.fecha < a.fecha ? -1 : (b.seq ?? 0) - (a.seq ?? 0)));
  const serie = tendencia(movs, tipos, mes, 12, id);
  const conDatos = serie.filter((p) => p.conDatos && p.mes !== mes);
  const media = conDatos.length ? Math.round(conDatos.reduce((s, p) => s + p.valor, 0) / conDatos.length) : null;
  const nivel = aviso(gastado, pres);
  const [color, pista] = tonoAviso(nivel);
  const ic = h('span', { class: 'icono grande-cat' }, icono(c.icono));
  ic.style.background = c.fondo; ic.style.color = c.tinta;
  const barra = h('div', { class: 'barra-pres' }, h('div'));
  barra.style.background = pista;
  barra.firstChild.style.width = (pres ? Math.min(100, Math.round((gastado / pres) * 100)) : 0) + '%';
  barra.firstChild.style.background = color;
  const [a, m] = mes.split('-').map(Number);

  poner(raiz,
    h('a', { class: 'enlace', href: `#/presupuesto/${mes}` }, '‹ Presupuesto'),
    h('div', { class: 'cabecera' }, h('div', { class: 'titulo-cat' }, ic, h('h1', {}, c.nombre)),
      h('div', { class: 'flechas-mes' },
        h('a', { href: `#/categoria/${id}/${mesRelativo(mes, -1)}`, 'aria-label': 'Mes anterior' }, icono('M14.5 6 8.5 12l6 6')),
        h('span', { class: 'mes-actual' }, MESES_LARGOS[m - 1].slice(0, 3) + (a !== Number(hoyISO().slice(0, 4)) ? ' ' + a : '')),
        h('a', { href: `#/categoria/${id}/${mesRelativo(mes, 1)}`, 'aria-label': 'Mes siguiente' }, icono('M9.5 6l6 6-6 6')))),
    h('section', { class: 'tarjeta insight' },
      h('div', { class: 'linea' }, h('span', { class: 'grande-2', id: 'gasto-cat' }, eurosRedondo(gastado)), h('span', { class: 'sec' }, pres ? `de ${eurosRedondo(pres)}` : 'sin presupuesto')),
      pres ? barra : null,
      media !== null ? h('p', { class: 'sec' }, `Media de los meses anteriores: ${eurosRedondo(media)}`) : null,
      barras(serie, { etiqueta: `Gasto en ${c.nombre} de los últimos 12 meses`, color: c.tinta })),
    h('div', { class: 'dia' }, plural(delMes.length, 'movimiento') + ' este mes'),
    delMes.length ? h('div', { class: 'lista' }, delMes.map((x) => filaMovimiento(x, mapa))) : h('p', { class: 'vacio' }, 'Sin movimientos este mes'),
  );
}
