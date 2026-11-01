// v0.6 Insights: pestaña Análisis.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { estado as estadoRecurrentes } from './recurrentes.js';
import { comparativa, tendencia, tasaAhorro, ritmo, suscripcionesAlAño, gastoHormiga, topComercios } from '../analisis.js';
import { mesRelativo, rangoMes } from '../calculos.js';
import { pendientesDeCobro } from '../compartidos.js';
import { h, plural, poner, refrescar, icono, eurosRedondo, hoyISO, MESES_LARGOS, mapaCategorias, barras } from '../ui.js';

let categoriaTendencia = '';
let topModo = 'importe';

function tarjeta(titulo, ...hijos) {
  return h('section', { class: 'tarjeta insight' }, h('h2', {}, titulo), ...hijos);
}

function icoCat(c) {
  const ic = h('span', { class: 'icono pequeno' }, icono(c?.icono || 'M6 12h.01M12 12h.01M18 12h.01'));
  if (c) { ic.style.background = c.fondo; ic.style.color = c.tinta; }
  return ic;
}

export async function pintar(raiz, [mesParam] = []) {
  const hoy = hoyISO();
  const mesHoy = hoy.slice(0, 7);
  const mes = /^\d{4}-\d{2}$/.test(mesParam || '') ? mesParam : mesHoy;
  const esActual = mes === mesHoy;
  const cats = await categorias();
  const mapa = mapaCategorias(cats);
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  const movs = await db.todos('movimientos');
  const rec = await estadoRecurrentes();
  const [a, m] = mes.split('-').map(Number);
  const fin = esActual ? hoy : rangoMes(mes)[1];

  if (!movs.length) {
    return poner(raiz, h('h1', {}, 'Análisis'), h('p', { class: 'vacio' }, 'Importa un extracto para ver tus análisis'), h('a', { class: 'boton', href: '#/importar' }, 'Importar extracto'));
  }

  // Ritmo (solo mes en curso)
  const rit = esActual ? ritmo(movs, tipos, hoy, rec.aprobados) : null;
  // Tasa de ahorro
  const tasa = tasaAhorro(movs, tipos, mes, 6);
  const tasaMes = tasa[tasa.length - 1];
  // Comparativa
  const comp = comparativa(movs, tipos, mes);
  // Tendencia
  const usadas = cats.filter((c) => c.tipo === 'gasto' && movs.some((x) => x.categoria === c.id));
  const tend = tendencia(movs, tipos, mes, 12, categoriaTendencia || null);
  // Suscripciones, hormiga, top
  const subs = suscripcionesAlAño(rec.aprobados);
  const hormiga = gastoHormiga(movs, fin);
  const desde3 = new Date(Date.parse(fin) - 90 * 86400000).toISOString().slice(0, 10);
  const top = topComercios(movs, desde3, fin);

  const pendientes = movs.filter((x) => !x.categoria && x.fecha.startsWith(mes)).length;
  // B-085: gastos compartidos que aún no te han devuelto.
  const deben = pendientesDeCobro(movs, hoy);
  const totalDeben = deben.reduce((s, x) => s + x.debe, 0);

  poner(raiz,
    h('div', { class: 'cabecera' },
      h('h1', {}, 'Análisis'),
      h('div', { class: 'flechas-mes' },
        h('a', { href: `#/analisis/${mesRelativo(mes, -1)}`, 'aria-label': 'Mes anterior' }, icono('M14.5 6 8.5 12l6 6')),
        h('span', { class: 'mes-actual' }, MESES_LARGOS[m - 1].slice(0, 3) + (a !== Number(hoy.slice(0, 4)) ? ' ' + a : '')),
        h('a', { href: `#/analisis/${mesRelativo(mes, 1)}`, 'aria-label': 'Mes siguiente' }, icono('M9.5 6l6 6-6 6')))),
    pendientes ? h('a', { class: 'franja', href: '#/revisar' }, h('b', {}, pendientes), h('span', {}, 'sin categoría este mes'), h('span', { class: 'accion' }, 'Revisar')) : null,

    deben.length ? h('section', { class: 'tarjeta insight', id: 'te-deben' }, h('h2', {}, 'Te deben'),
      h('span', { class: 'grande-2 naranja' }, eurosRedondo(totalDeben)),
      h('div', { class: 'lista-compacta' }, deben.slice(0, 5).map((x) => h('a', { class: 'linea', href: `#/movimiento/${x.m.id}` },
        h('span', {}, x.m.nombre, h('span', { class: 'sec' }, ` · ${x.m.fecha.slice(8)}/${x.m.fecha.slice(5, 7)}`)), h('b', {}, eurosRedondo(x.debe)))))) : null,

    rit ? tarjeta('Ritmo del mes',
      h('div', { class: 'linea' }, h('span', { class: 'sec' }, `Día ${rit.dia} de ${rit.dias}`), h('span', { class: 'sec' }, `Llevas ${eurosRedondo(rit.gastado)}`)),
      h('p', { class: 'frase' }, 'A este ritmo acabarás el mes en ', h('b', { id: 'proyeccion' }, eurosRedondo(rit.proyeccion))),
      comp.mediaTotal ? h('p', { class: 'sec' }, `Tu media es ${eurosRedondo(comp.mediaTotal)}`) : null) : null,

    tarjeta('Ahorro',
      h('div', { class: 'linea' }, h('span', { class: 'grande-2' + (tasaMes.ahorro < 0 ? ' rojo' : ' ingreso'), id: 'tasa-ahorro' }, tasaMes.tasa === null ? '—' : Math.round(tasaMes.tasa * 100) + ' %'),
        h('span', { class: 'sec' }, tasaMes.tasa === null ? 'Sin ingresos este mes' : `${eurosRedondo(tasaMes.ahorro)} de ${eurosRedondo(tasaMes.ingresos)}`)),
      barras(tasa.map((t) => ({ mes: t.mes, valor: t.ahorro, conDatos: t.conDatos })), { color: 'var(--verde)', etiqueta: 'Ahorro de los últimos 6 meses' })),

    tarjeta('Frente a tu media',
      h('p', { class: 'sec' }, comp.meses ? `${MESES_LARGOS[m - 1]} frente a la media de ${comp.meses === 1 ? 'el mes anterior' : `los ${comp.meses} meses anteriores`}` : 'Aún no hay meses anteriores para comparar'),
      h('div', { class: 'lista-compacta' }, comp.filas.slice(0, 6).map((f) => {
        const c = mapa.get(f.id);
        const sube = f.dif > 0;
        return h('a', { class: 'fila comp', 'data-cat': f.id, href: `#/categoria/${f.id}/${mes}` }, icoCat(c),
          h('span', { class: 'txt' }, h('span', { class: 'nom' }, c?.nombre || 'Otros'), h('span', { class: 'sub' }, `${eurosRedondo(f.ahora)} · media ${eurosRedondo(f.media)}`)),
          h('span', { class: 'variacion ' + (sube ? 'sube' : 'baja') }, f.pct === null ? 'nuevo' : `${sube ? '+' : '−'}${Math.abs(f.pct)} %`));
      }))),

    tarjeta('Tendencia',
      h('select', { class: 'campo', 'aria-label': 'Categoría de la tendencia', onchange: (e) => { categoriaTendencia = e.target.value; refrescar(); } },
        h('option', { value: '' }, 'Gasto total'), usadas.map((c) => h('option', { value: c.id, selected: c.id === categoriaTendencia }, c.nombre))),
      barras(tend, { etiqueta: 'Gasto de los últimos 12 meses' })),

    tarjeta('Cargos fijos al año',
      subs.filas.length
        ? [h('p', { class: 'frase' }, h('b', { id: 'subs-total' }, eurosRedondo(subs.total)), ' al año'),
          h('div', { class: 'lista-compacta' }, subs.filas.slice(0, 6).map((r) => h('div', { class: 'linea' }, h('span', {}, r.nombre), h('span', { class: 'sec' }, `${eurosRedondo(r.alAño)}/año`))))]
        : h('a', { class: 'enlace', href: '#/recurrentes' }, 'Confirma tus cargos fijos para verlo')),

    tarjeta('Gasto hormiga',
      hormiga.filas.length
        ? [h('p', { class: 'frase' }, 'Pequeños gastos frecuentes: ', h('b', { id: 'hormiga-total' }, eurosRedondo(hormiga.total)), ' al año'),
          h('div', { class: 'lista-compacta' }, hormiga.filas.slice(0, 5).map((f) => h('div', { class: 'linea' }, h('span', {}, `${f.nombre} · ${plural(f.veces, 'vez', 'veces')}`), h('span', { class: 'sec' }, `${eurosRedondo(f.alAño)}/año`))))]
        : h('p', { class: 'sec' }, 'No hay gastos pequeños repetidos')),

    tarjeta('Dónde más gastas',
      h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Ordenar comercios' },
        [['importe', 'Importe'], ['visitas', 'Visitas']].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(topModo === id), onclick: () => { topModo = id; refrescar(); } }, t))),
      h('p', { class: 'sec' }, 'Últimos 3 meses'),
      h('div', { class: 'lista-compacta' }, (topModo === 'importe' ? top.porImporte : top.porVisitas).map((x, i) => h('div', { class: 'fila top' },
        h('span', { class: 'puesto' }, i + 1), icoCat(mapa.get(x.categoria)),
        h('span', { class: 'txt' }, h('span', { class: 'nom' }, x.nombre)),
        h('span', { class: 'sec' }, topModo === 'importe' ? eurosRedondo(x.total) : plural(x.veces, 'vez', 'veces')))))),
  );
}
