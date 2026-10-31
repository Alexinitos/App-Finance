// B-008: lista por días, búsqueda y filtros.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { h, poner, icono, ICONOS, nombreDia, filaMovimiento, sinAcentosUI, mapaCategorias, euros, elegirCategoria } from '../ui.js';

const FILTROS = [
  ['todos', 'Todos', () => true],
  ['revisar', 'Por revisar', (m) => !m.categoria],
  ['gastos', 'Gastos', (m) => m.importe < 0],
  ['ingresos', 'Ingresos', (m) => m.importe > 0],
];

export async function pintar(raiz) {
  const todos = (await db.todos('movimientos')).sort((a, b) => (b.fecha > a.fecha ? 1 : b.fecha < a.fecha ? -1 : (b.seq ?? 0) - (a.seq ?? 0)));
  const listaCats = await categorias();
  const cats = mapaCategorias(listaCats);
  let filtro = 'todos';
  let filtroCat = null;
  let limite = 200;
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
    const lista = todos.filter((m) => pasa(m) && (!filtroCat || m.categoria === filtroCat || m.partes?.some((p) => p.categoria === filtroCat)) && (!texto || (etq !== null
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
    let totalDia = null;
    const visibles = lista.slice(0, limite);
    for (const m of visibles) {
      if (m.fecha !== dia) {
        dia = m.fecha;
        bloque = h('div', { class: 'lista' });
        totalDia = h('span', { class: 'total-dia' });
        totalDia.dataset.gasto = '0';
        contenedor.append(h('div', { class: 'dia-cab' }, h('span', { class: 'dia' }, nombreDia(dia)), totalDia), bloque);
      }
      bloque.append(filaMovimiento(m, cats));
      if (m.importe < 0) {
        totalDia.dataset.gasto = String(Number(totalDia.dataset.gasto) - m.importe);
        totalDia.textContent = euros(Number(totalDia.dataset.gasto));
      }
    }
    if (lista.length > limite) {
      contenedor.append(h('button', { type: 'button', class: 'boton sec-boton', onclick: () => { limite += 200; render(); } }, `Ver más (${lista.length - limite} restantes)`));
    }
  }

  const botonCat = h('button', { type: 'button', class: 'chip', 'aria-label': 'Filtrar por categoría', onclick: async () => {
    const id = await elegirCategoria(listaCats, filtroCat, { titulo: 'Filtrar por categoría', permitirTodas: true });
    if (id === undefined) return;
    filtroCat = id;
    limite = 200;
    pintarBotonCat();
    render();
  } });
  function pintarBotonCat() {
    const c = cats.get(filtroCat);
    poner(botonCat, icono('M4 6h16M7 12h10M10 18h4'), c ? c.nombre : 'Categoría');
    botonCat.setAttribute('aria-pressed', String(!!c));
  }
  pintarBotonCat();

  const pendientes = todos.filter((m) => !m.categoria).length;
  poner(raiz,
    h('div', { class: 'cabecera' }, h('h1', {}, 'Movimientos'),
      h('a', { class: 'boton-icono relleno', href: '#/importar', 'aria-label': 'Importar extracto' }, icono('M12 5.5v13M5.5 12h13'))),
    pendientes ? h('a', { class: 'franja', href: '#/revisar' }, h('b', {}, pendientes), h('span', {}, 'Por revisar'), h('span', { class: 'accion' }, 'Revisar')) : null,
    h('label', { class: 'buscar' }, icono(ICONOS.buscar), entrada),
    h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Filtro' }, botones),
    h('div', { class: 'filtro-cat' }, botonCat),
    contenedor,
  );
  render();
}
