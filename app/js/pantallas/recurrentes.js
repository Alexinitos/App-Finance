// B-028 / B-029: cargos fijos detectados (aprobar o descartar) y avisos.
import * as db from '../db.js';
import { borrarFila } from '../vida.js';
import { categorias } from '../clasificador.js';
import { detectar, inusuales } from '../recurrentes.js';
import { h, info, plural, poner, refrescar, icono, euros, nombreDia, hoyISO, mapaCategorias } from '../ui.js';

const PERIODO = { semanal: 'cada semana', mensual: 'cada mes', bimestral: 'cada 2 meses', trimestral: 'cada 3 meses', anual: 'cada año' };

// Todo lo que necesitan Inicio y esta pantalla.
export async function estado() {
  const cats = await categorias();
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  const movs = await db.todos('movimientos');
  const guardadas = await db.todos('recurrentes');
  const decisiones = new Map(guardadas.map((r) => [r.id, r.estado]));
  const marcaSusc = new Map(guardadas.filter((r) => typeof r.suscripcion === 'boolean').map((r) => [r.id, r.suscripcion]));
  const vistos = new Set((await db.obtener('ajustes', 'avisosVistos'))?.valor || []);
  const det = detectar(movs, tipos);
  const aprobados = det.filter((r) => decisiones.get(r.id) === 'aprobado');
  const candidatos = det.filter((r) => !decisiones.has(r.id));
  const avisos = [
    ...aprobados.filter((r) => r.subida).map((r) => ({ id: `subida:${r.id}:${r.ultimaFecha}`, tipo: 'subida', r })),
    ...inusuales(movs, hoyISO()),
  ].filter((a) => !vistos.has(a.id));
  // B-131: suscripción como marca (sin cambiar la categoría). Por defecto, las de apps, IA, ocio digital y gimnasio,
  // y lo del grupo de ocio de hasta 30 € al mes; se puede cambiar en Análisis › Fijos.
  const porId = mapaCategorias(cats);
  for (const r of aprobados) {
    const c = porId.get(r.categoria);
    r.suscripcion = marcaSusc.has(r.id) ? marcaSusc.get(r.id) : r.importe < 0 && (['ia', 'apple', 'netflix', 'gimnasio'].includes(r.categoria) || (c?.grupo === 'ocio' && -r.importe <= 3000));
  }
  const suscripciones = new Set(aprobados.filter((r) => r.suscripcion).flatMap((r) => r.ids || []));
  return { aprobados, candidatos, avisos, mapa: porId, vistos, suscripciones };
}

export async function marcarSuscripcion(id, valor) {
  const r = await db.obtener('recurrentes', id);
  await db.guardar('recurrentes', { ...(r || { id, estado: 'aprobado' }), suscripcion: valor });
}

export async function descartarAviso(id) {
  const v = (await db.obtener('ajustes', 'avisosVistos'))?.valor || [];
  await db.guardar('ajustes', { clave: 'avisosVistos', valor: [...v, id] });
}

function icoCat(c) {
  const ic = h('span', { class: 'icono' }, icono(c?.icono || 'M12 8v4l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z'));
  if (c) { ic.style.background = c.fondo; ic.style.color = c.tinta; }
  return ic;
}

export function textoAviso(a) {
  if (a.tipo === 'subida') return [`${a.r.nombre} ha subido`, `${euros(-a.r.ultimoImporte)} (${euros(a.r.subida, { signo: true })})`];
  return [a.tipo === 'comercio' ? `${a.mov.nombre}: más caro de lo normal` : `Gasto alto: ${a.mov.nombre}`, `${euros(-a.mov.importe)} · lo normal ${euros(Math.round(a.normal))} · ${nombreDia(a.mov.fecha)}`];
}

export async function pintar(raiz, _params = [], { embebido = false } = {}) {
  const { aprobados, candidatos, avisos, mapa } = await estado();
  const decidir = (r, estadoNuevo) => async () => { await db.guardar('recurrentes', { id: r.id, estado: estadoNuevo, nombre: r.nombre }); refrescar(); };

  // B-131: marca de suscripción en cada cargo fijo (se puede quitar o poner).
  const botonSusc = (r) => h('button', { type: 'button', class: 'marca susc boton-marca', 'aria-pressed': String(!!r.suscripcion), 'aria-label': `${r.nombre}: suscripción`,
    onclick: async () => { await marcarSuscripcion(r.id, !r.suscripcion); refrescar(); } }, icono('M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4'), 'suscripción');
  poner(raiz,
    embebido ? null : h('a', { class: 'enlace', href: '#/ajustes' }, '‹ Ajustes'),
    embebido ? null : h('h1', {}, 'Cargos fijos', info('Se detectan solos a partir de 2 o 3 repeticiones con importe y fecha parecidos.')),
    avisos.length ? [h('div', { class: 'dia' }, 'Avisos'), h('div', { class: 'lista' }, avisos.map((a) => {
      const [t, sub] = textoAviso(a);
      const ic = h('span', { class: 'icono' }, icono('M12 8v5M12 16.5h.01M10.3 4.2 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z'));
      ic.style.background = 'var(--naranja-suave)'; ic.style.color = 'var(--naranja-texto)';
      return h('div', { class: 'fila aviso-fila' }, ic, h('span', { class: 'txt' }, h('span', { class: 'nom' }, t), h('span', { class: 'sub' }, sub)),
        h('button', { type: 'button', class: 'enlace', 'aria-label': 'Descartar aviso', onclick: async () => { await descartarAviso(a.id); refrescar(); } }, 'Vale'));
    }))] : null,
    candidatos.length ? [h('div', { class: 'dia' }, '¿Son cargos fijos?'), h('div', { class: 'lista' }, candidatos.map((r) =>
      h('div', { class: 'fila candidato', 'data-id': r.id }, icoCat(mapa.get(r.categoria)),
        h('span', { class: 'txt' }, h('span', { class: 'nom' }, r.nombre), h('span', { class: 'sub' }, `${euros(Math.abs(r.importe))} ${PERIODO[r.periodo]} · ${plural(r.n, 'vez', 'veces')}`)),
        h('button', { type: 'button', class: 'enlace', onclick: decidir(r, 'descartado') }, 'No'),
        h('button', { type: 'button', class: 'enlace fuerte', 'aria-label': `Sí, ${r.nombre} es fijo`, onclick: decidir(r, 'aprobado') }, 'Sí'))))] : null,
    h('div', { class: 'dia' }, 'Cargos fijos'),
    aprobados.length ? h('div', { class: 'lista' }, aprobados.map((r) =>
      h('div', { class: 'fila fijo', 'data-id': r.id, 'data-vida-id': 'fijo:' + r.id }, icoCat(mapa.get(r.categoria)),
        h('span', { class: 'txt' }, h('span', { class: 'nom' }, r.nombre), h('span', { class: 'sub' }, r.importe < 0 ? botonSusc(r) : null, `${PERIODO[r.periodo]} · próximo ${nombreDia(r.proxima)}`)),
        h('span', { class: 'imp' + (r.importe > 0 ? ' ingreso' : '') }, r.importe < 0 ? euros(-r.importe) : euros(r.importe, { signo: true })),
        h('button', { type: 'button', class: 'enlace', 'aria-label': `Quitar ${r.nombre}`, onclick: async (e) => {
          const antes = await db.obtener('recurrentes', r.id);
          borrarFila(e.currentTarget.closest('.fila'), { texto: `${r.nombre}: ya no es fijo`, // B-157
            borrar: () => db.guardar('recurrentes', { ...(antes || {}), id: r.id, estado: 'descartado', nombre: r.nombre }),
            deshacer: () => (antes ? db.guardar('recurrentes', antes) : db.borrar('recurrentes', r.id)) });
        } }, '×'))))
      : h('p', { class: 'vacio' }, candidatos.length ? 'Confirma arriba los que sean fijos' : 'Aún no hay suficientes meses para detectarlos'),
  );
}
