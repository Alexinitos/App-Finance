// B-008: lista por días, búsqueda y filtros.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { h, poner, icono, ICONOS, nombreDia, filaMovimiento, sinAcentosUI, mapaCategorias, euros } from '../ui.js';

const FILTROS = [
  ['todos', 'Todos', () => true],
  ['revisar', 'Por revisar', (m) => !m.categoria],
  ['gastos', 'Gastos', (m) => m.importe < 0],
  ['ingresos', 'Ingresos', (m) => m.importe > 0],
];

export async function pintar(raiz) {
  const todos = (await db.todos('movimientos')).sort((a, b) => (b.fecha > a.fecha ? 1 : b.fecha < a.fecha ? -1 : (b.seq ?? 0) - (a.seq ?? 0)));
  const cats = mapaCategorias(await categorias());
  let filtro = 'todos';
  let texto = '';
  const contenedor = h('div', { class: 'grupos' });

  const botones = FILTROS.map(([id, nombre]) => h('button', {
    type: 'button', 'aria-pressed': String(id === filtro),
    onclick: () => { filtro = id; botones.forEach((b, i) => b.setAttribute('aria-pressed', String(FILTROS[i][0] === id))); render(); },
  }, nombre));

  const entrada = h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar movimientos',
    oninput: (e) => { texto = sinAcentosUI(e.target.value); clearTimeout(espera); espera = setTimeout(render, 120); } });
  let espera = null;

  function render() {
    const pasa = FILTROS.find((f) => f[0] === filtro)[2];
    const etq = texto.startsWith('#') ? texto.slice(1).trim() : null;
    const lista = todos.filter((m) => pasa(m) && (!texto || (etq !== null
      ? (m.etiquetas || []).some((t) => t.startsWith(etq))
      : sinAcentosUI(`${m.nombre ?? ''} ${m.descripcion} ${m.concepto} ${cats.get(m.categoria)?.nombre ?? ''} ${(m.etiquetas || []).map((t) => '#' + t).join(' ')}`).includes(texto))));
    poner(contenedor);
    if (etq && lista.length) {
      const neto = lista.reduce((s, m) => s + m.importe, 0);
      contenedor.append(h('div', { class: 'tarjeta total-etiqueta' }, h('span', { class: 'sec' }, `Total #${etq}`), h('b', {}, euros(-neto))));
    }
    if (!lista.length) {
      contenedor.append(h('p', { class: 'vacio' }, todos.length ? 'Sin resultados' : 'Aún no hay movimientos'));
      if (!todos.length) contenedor.append(h('a', { class: 'boton', href: '#/importar' }, 'Importar extracto'));
      return;
    }
    let dia = null;
    let bloque = null;
    for (const m of lista.slice(0, 500)) {
      if (m.fecha !== dia) {
        dia = m.fecha;
        bloque = h('div', { class: 'lista' });
        contenedor.append(h('div', { class: 'dia' }, nombreDia(dia)), bloque);
      }
      bloque.append(filaMovimiento(m, cats));
    }
  }

  const pendientes = todos.filter((m) => !m.categoria).length;
  poner(raiz,
    h('div', { class: 'cabecera' }, h('h1', {}, 'Movimientos'),
      h('a', { class: 'boton-icono relleno', href: '#/importar', 'aria-label': 'Importar extracto' }, icono('M12 5.5v13M5.5 12h13'))),
    pendientes ? h('a', { class: 'franja', href: '#/revisar' }, h('b', {}, pendientes), h('span', {}, 'Por revisar'), h('span', { class: 'accion' }, 'Revisar')) : null,
    h('label', { class: 'buscar' }, icono(ICONOS.buscar), entrada),
    h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Filtro' }, botones),
    contenedor,
  );
  render();
}
