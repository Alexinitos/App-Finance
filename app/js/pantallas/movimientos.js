// B-008: lista por días, búsqueda y filtros.
import * as db from '../db.js';
import { categorias, categoriasRecientes } from '../clasificador.js';
import { NOMBRES_BANCO } from '../bancos.js';
import { estado as estadoRecurrentes } from './recurrentes.js';
import { h, poner, refrescar, icono, ICONOS, nombreDia, filaMovimiento, sinAcentosUI, mapaCategorias, euros, eurosRedondo, elegirCategoria, avisar, plural, hoyISO } from '../ui.js';
import { sumarDias } from '../calculos.js';

let FILTROS = [];

export async function pintar(raiz) {
  const todos = (await db.todos('movimientos')).sort((a, b) => (b.fecha > a.fecha ? 1 : b.fecha < a.fecha ? -1 : (b.seq ?? 0) - (a.seq ?? 0)));
  const listaCats = await categorias();
  const cats = mapaCategorias(listaCats);
  const { suscripciones } = await estadoRecurrentes();
  const conAdjunto = await (await import('../adjuntos.js')).movimientosConAdjunto(await db.todos('movimientos')); // B-041
  // v2.4: filtros que solo salen si hay algo (al momento, empresa, suscripciones).
  FILTROS = [
    ['todos', 'Todos', () => true],
    ['revisar', 'Por revisar', (m) => !m.categoria],
    todos.some((m) => m.provisional) ? ['momento', 'Al momento', (m) => m.provisional] : null,
    ['gastos', 'Gastos', (m) => m.importe < 0],
    ['ingresos', 'Ingresos', (m) => m.importe > 0],
    suscripciones.size ? ['suscripciones', 'Suscripciones', (m) => suscripciones.has(m.id)] : null,
    todos.some((m) => m.dieta) ? ['empresa', 'Empresa', (m) => m.dieta] : null,
  ].filter(Boolean);
  let filtroDia = null;
  let filtro = 'todos';
  let filtroCat = null;
  let filtroBanco = null;
  const bancos = [...new Set(todos.map((m) => m.banco).filter(Boolean))];
  let limite = 200;
  // B-063: modo selección para acciones en lote.
  let seleccion = null;
  let visiblesIds = [];
  const barraLote = h('div', { class: 'barra-lote', hidden: true });
  let texto = '';
  const contenedor = h('div', { class: 'grupos' });
  contenedor.dataset.cascada = ''; // v2.8 (B-152): los días y sus movimientos entran en fila

  const botones = FILTROS.map(([id, nombre]) => h('button', {
    type: 'button', class: 'pildora', 'aria-pressed': String(id === filtro),
    onclick: () => { filtro = id; botones.forEach((b, i) => b.setAttribute('aria-pressed', String(FILTROS[i][0] === id))); render(); },
  }, nombre));
  // B-093: filtro por cuenta, solo si hay más de un banco.
  const botonesBanco = bancos.length > 1 ? bancos.map((b) => h('button', {
    type: 'button', class: 'pildora', 'aria-pressed': 'false',
    onclick: (e) => { filtroBanco = filtroBanco === b ? null : b; botonesBanco.forEach((x, i) => x.setAttribute('aria-pressed', String(bancos[i] === filtroBanco))); limite = 200; render(); },
  }, NOMBRES_BANCO[b] || b)) : [];

  const entrada = h('input', { type: 'search', placeholder: 'Buscar comercio, nota o importe', 'aria-label': 'Buscar movimientos',
    oninput: (e) => { texto = sinAcentosUI(e.target.value); clearTimeout(espera); espera = setTimeout(render, 120); } });
  let espera = null;

  function render() {
    const pasa = FILTROS.find((f) => f[0] === filtro)[2];
    const etq = texto.startsWith('#') ? texto.slice(1).trim() : null;
    const lista = todos.filter((m) => pasa(m) && (!filtroDia || m.fecha === filtroDia) && (!filtroBanco || m.banco === filtroBanco) && (!filtroCat || m.categoria === filtroCat || m.partes?.some((p) => p.categoria === filtroCat)) && (!texto || (etq !== null
      ? (m.etiquetas || []).some((t) => t.startsWith(etq))
      : sinAcentosUI(`${m.nombre ?? ''} ${(Math.abs(m.importe) / 100).toFixed(2).replace('.', ',')} ${m.descripcion} ${m.concepto} ${m.nota ?? ''} ${cats.get(m.categoria)?.nombre ?? ''} ${(m.etiquetas || []).map((t) => '#' + t).join(' ')}`).includes(texto))));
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
    visiblesIds = visibles.map((m) => m.id);
    pintarLote();
    for (const m of visibles) {
      if (m.fecha !== dia) {
        dia = m.fecha;
        bloque = h('div', { class: 'lista' });
        totalDia = h('span', { class: 'total-dia' });
        totalDia.dataset.gasto = '0';
        contenedor.append(h('div', { class: 'dia-mov' }, h('b', {}, nombreDia(dia)), totalDia), bloque);
      }
      if (seleccion) {
        const fila = filaMovimiento(m, cats, { enlace: false });
        const marcado = seleccion.has(m.id);
        fila.prepend(h('span', { class: 'marca-sel' + (marcado ? ' si' : ''), 'aria-hidden': 'true' }, marcado ? icono('m5 12.5 4.5 4.5L19 7.5') : null));
        bloque.append(h('button', { type: 'button', class: 'sel-fila', 'aria-pressed': String(marcado), 'aria-label': `Seleccionar ${m.nombre || m.descripcion}`,
          onclick: () => { if (seleccion.has(m.id)) seleccion.delete(m.id); else seleccion.add(m.id); render(); } }, fila));
      } else bloque.append(filaMovimiento(m, cats, { suscripciones, adjuntos: conAdjunto }));
      if (m.importe < 0) {
        totalDia.dataset.gasto = String(Number(totalDia.dataset.gasto) - m.importe);
        totalDia.textContent = euros(Number(totalDia.dataset.gasto));
      }
    }
    if (lista.length > limite) {
      contenedor.append(h('button', { type: 'button', class: 'boton sec-boton', onclick: () => { limite += 200; render(); } }, `Ver más (${lista.length - limite} restantes)`));
    }
  }

  const botonCat = h('button', { type: 'button', class: 'pildora con-icono', 'aria-label': 'Filtrar por categoría', onclick: async () => {
    const id = await elegirCategoria(listaCats, filtroCat, { titulo: 'Filtrar por categoría', permitirTodas: true, recientes: await categoriasRecientes() });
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

  const botonSel = h('button', { type: 'button', class: 'enlace', onclick: () => {
    seleccion = seleccion ? null : new Set();
    botonSel.textContent = seleccion ? 'Cancelar' : 'Seleccionar';
    render();
  } }, 'Seleccionar');

  function pintarLote() {
    barraLote.hidden = !seleccion;
    if (!seleccion) return;
    const n = seleccion.size;
    const aplicar = async (cambio, texto) => {
      const elegidos = todos.filter((m) => seleccion.has(m.id));
      const previos = elegidos.map((m) => ({ ...m }));
      const nuevos = elegidos.map((m) => ({ ...m, ...cambio(m) }));
      await db.guardar('movimientos', ...nuevos);
      seleccion = null;
      avisar(`${plural(nuevos.length, 'movimiento')} ${texto}`, { accion: 'Deshacer', alPulsar: async () => { await db.guardar('movimientos', ...previos); refrescar(); } });
      refrescar();
    };
    const etiqueta = h('input', { type: 'text', class: 'campo corto', placeholder: 'Etiqueta', 'aria-label': 'Etiqueta para los seleccionados' });
    poner(barraLote,
      h('span', { class: 'cuenta-sel' }, n ? `${n} seleccionados` : 'Toca para elegir'),
      h('button', { type: 'button', class: 'enlace', onclick: () => { visiblesIds.forEach((id) => seleccion.add(id)); render(); } }, 'Todos'),
      h('div', { class: 'acciones-lote' },
        h('button', { type: 'button', class: 'boton', disabled: !n, onclick: async () => {
          const id = await elegirCategoria(listaCats, null, { titulo: 'Categoría para todos', recientes: await categoriasRecientes() });
          if (id) aplicar(() => ({ categoria: id, sugerencia: null, revisado: true, confianza: 'alta', motivo: 'usuario', partes: null }), `en ${cats.get(id).nombre}`);
        } }, 'Categoría'),
        etiqueta,
        h('button', { type: 'button', class: 'boton sec-boton', disabled: !n, onclick: () => {
          const t = etiqueta.value.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-');
          if (t) aplicar((m) => ({ etiquetas: [...new Set([...(m.etiquetas || []), t])] }), `con #${t}`);
        } }, 'Etiquetar')));
  }

  // Tira de los últimos 10 días con su gasto: tocar un día filtra la lista (otra vez, lo quita).
  const hoy = hoyISO();
  const diasTira = Array.from({ length: 10 }, (_, i) => sumarDias(hoy, i - 9));
  const gastoDia = new Map(diasTira.map((d) => [d, 0]));
  for (const m of todos) if (gastoDia.has(m.fecha) && m.importe < 0 && !m.dieta) gastoDia.set(m.fecha, gastoDia.get(m.fecha) - m.importe);
  const maxTira = Math.max(1, ...gastoDia.values());
  const botonesTira = diasTira.map((d) => {
    const barra = h('i');
    barra.style.height = Math.max(4, Math.round((gastoDia.get(d) / maxTira) * 36)) + 'px';
    return h('button', { type: 'button', 'aria-pressed': 'false', 'aria-label': `${nombreDia(d)}: ${eurosRedondo(gastoDia.get(d))}`,
      onclick: () => { filtroDia = filtroDia === d ? null : d; botonesTira.forEach((b, i) => b.setAttribute('aria-pressed', String(diasTira[i] === filtroDia))); limite = 200; render(); } },
      barra, String(Number(d.slice(8))));
  });
  const tira = todos.length ? h('div', { class: 'tira-dias', role: 'group', 'aria-label': 'Últimos 10 días' }, botonesTira) : null;
  const pendientes = todos.filter((m) => !m.categoria).length;
  poner(raiz,
    h('div', { class: 'cab-grande' }, h('h1', {}, 'Movimientos'),
      h('div', { class: 'acciones' },
        h('a', { class: 'boton-redondo', href: '#/categorias', 'aria-label': 'Categorías y comercios' }, icono('M4 6h7v7H4zM13 6h7v7h-7zM4 15h7v5H4zM13 15h7v5h-7z')),
        h('a', { class: 'boton-redondo', href: '#/importar', 'aria-label': 'Importar extracto' }, icono('M12 5.5v13M5.5 12h13')))),
    tira,
    pendientes ? h('a', { class: 'franja', href: '#/revisar' }, h('b', {}, pendientes), h('span', {}, 'Por revisar'), h('span', { class: 'accion' }, 'Revisar')) : null,
    h('label', { class: 'buscar' }, icono(ICONOS.buscar), entrada),
    h('div', { class: 'pildoras', role: 'group', 'aria-label': 'Filtro' }, botones),
    h('div', { class: 'pildoras', role: 'group', 'aria-label': 'Cuenta y categoría' }, botonCat, botonesBanco, botonSel),
    contenedor,
    barraLote,
  );
  render();
}
