// B-136: «Crea tu primer presupuesto». Una pregunta por pantalla, con progreso, Atrás y Saltar.
// #/asistente/<origen>: bienvenida, presupuesto o categorias (a dónde se vuelve al salir).
// Las respuestas salen rellenas con la media de los 3 últimos meses cerrados; sin datos, se dice y se escribe.
import * as db from '../db.js';
import { categorias, grupos as leerGrupos } from '../clasificador.js';
import { tonosDe } from '../categorias.js';
import { estado as estadoRecurrentes } from './recurrentes.js';
import { propuesta, fijosDetectados, repartoConMedias, cuentas, construir, fijosPorGrupo } from '../asistente.js';
import { h, poner, icono, info, eurosRedondo, leerEuros, hoyISO, avisar, chipCat, barraFina, segmentado, abrirHoja, plural, refrescar } from '../ui.js';
import { contar, enFila } from '../motion.js';
import { hito } from '../vida.js';

const PASOS = 5;
const PERIODOS = { semanal: 'semanal', mensual: 'al mes', bimestral: 'cada 2 meses', trimestral: 'cada 3 meses', anual: 'al año' };
const aTexto = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ',').replace(',00', ''));

export async function pintar(raiz, [origen = 'presupuesto'] = []) {
  const hoy = hoyISO();
  const [movs, cats, gs, rec, previos] = await Promise.all([db.todos('movimientos'), categorias(), leerGrupos(), estadoRecurrentes(), db.todos('presupuestos')]);
  const reales = movs.filter((m) => !m.provisional);
  const gGasto = gs.filter((g) => g.tipo === 'gasto');
  const p = propuesta({ movs: reales, cats, grupos: gs, hoy });
  const hayMeses = p.meses.length > 0;
  const deMedia = `Tu media de ${p.meses.length === 1 ? 'el último mes cerrado' : `los ${p.meses.length} últimos meses cerrados`}`;
  const volver = origen === 'bienvenida' ? '#/bienvenida' : origen === 'categorias' ? '#/categorias' : '#/presupuesto';

  // Respuestas.
  const r = {
    ingreso: p.ingreso,
    ahorro: p.ahorro,
    fijos: fijosDetectados([...rec.aprobados, ...rec.candidatos], cats, gs).map((f) => ({ ...f, si: true })),
    reparto: null, // se calcula al llegar al paso 4
  };
  let paso = reales.length ? 1 : 0;
  const elegidos = () => r.fijos.filter((f) => f.si);

  function cabecera(titulo) {
    const barra = h('div', { class: 'progreso', role: 'progressbar', 'aria-label': 'Progreso', 'aria-valuemin': '0', 'aria-valuemax': String(PASOS), 'aria-valuenow': String(paso) }, h('div'));
    barra.firstChild.style.width = `${(Math.max(0, paso - 1) / PASOS) * 100}%`;
    requestAnimationFrame(() => { barra.firstChild.style.width = `${(paso / PASOS) * 100}%`; });
    return [
      h('div', { class: 'cab-asistente' },
        h('button', { type: 'button', class: 'enlace', onclick: atras }, paso <= (reales.length ? 1 : 0) ? 'Cerrar' : '‹ Atrás'),
        paso ? h('span', { class: 'sec num' }, `${paso} de ${PASOS}`) : h('span'),
        paso && paso < PASOS ? h('button', { type: 'button', class: 'enlace', onclick: saltar }, 'Saltar') : h('span', { class: 'hueco' })),
      paso ? barra : null,
      h('h1', { class: 'titulo-paso' }, titulo),
    ];
  }

  const campo = (valor, etiqueta, alCambiar) => {
    const entrada = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': etiqueta, value: aTexto(valor), placeholder: '0',
      oninput: () => alCambiar(entrada.value.trim() === '' ? null : leerEuros(entrada.value)) });
    return entrada;
  };
  const cajaCampo = (entrada) => h('div', { class: 'campo-caja grande-caja' }, entrada, h('span', { class: 'sec' }, '€'));
  const siguiente = (texto = 'Siguiente') => h('button', { type: 'button', class: 'boton', id: 'siguiente', onclick: () => ir(paso + 1) }, texto);
  const pista = (hay, media) => (hay
    ? h('p', { class: 'sec pista' }, deMedia, ': ', h('b', { class: 'num' }, eurosRedondo(media)), info('Media de lo que entró o salió en los meses anteriores al actual. Cámbiala si quieres.'))
    : h('p', { class: 'sec pista', id: 'sin-datos' }, 'Aún no hay meses para calcularlo.'));

  const pasos = [
    // 0: sin movimientos, propone importar primero.
    () => [
      ...cabecera('Crea tu primer presupuesto'),
      h('section', { class: 't t-pad' }, h('h2', {}, 'Importa primero'), h('p', { class: 'sec' }, 'Así te relleno las respuestas.')),
      h('a', { class: 'boton', href: '#/importar' }, 'Importar mi extracto'),
      h('button', { type: 'button', class: 'boton sec-boton', onclick: () => ir(1) }, 'Seguir sin importar'),
    ],
    // 1: ingresos.
    () => {
      const e = campo(r.ingreso, 'Ingresos al mes', (v) => { r.ingreso = v; });
      return [...cabecera('¿Cuánto ingresas al mes?'), cajaCampo(e), pista(p.ingreso != null, p.ingreso), siguiente()];
    },
    // 2: ahorro.
    () => {
      const e = campo(r.ahorro, 'Ahorro al mes', (v) => { r.ahorro = v; });
      const deIngreso = (k) => Math.round((r.ingreso * Number(k)) / 100 / 1000) * 1000;
      const actual = ['10', '20', '30'].find((k) => r.ingreso > 0 && r.ahorro === deIngreso(k)) || null;
      const pct = r.ingreso > 0 ? segmentado([['10', '10 %'], ['20', '20 %'], ['30', '30 %']], actual, (k) => {
        r.ahorro = deIngreso(k);
        e.value = aTexto(r.ahorro);
        pct.querySelector('.marcador').style.opacity = '';
      }, { etiqueta: 'Porcentaje del ingreso' }) : null;
      if (pct && !actual) pct.querySelector('.marcador').style.opacity = '0'; // ninguno elegido todavía
      e.addEventListener('input', () => { if (pct) { pct.querySelector('.marcador').style.opacity = '0'; pct.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false')); } });
      return [...cabecera('¿Cuánto quieres ahorrar o invertir al mes?'), pct, cajaCampo(e),
        r.ingreso > 0 ? null : h('p', { class: 'sec pista' }, 'Escribe una cifra.'), pista(p.ahorro != null, p.ahorro), siguiente()];
    },
    // 3: fijos.
    () => {
      const total = h('b', { class: 'num', id: 'total-fijos' });
      const recalcular = () => { total.textContent = eurosRedondo(elegidos().reduce((s, f) => s + f.importe, 0)); };
      const nombreGrupo = (id) => gs.find((g) => g.id === id)?.nombre || '';
      const fila = (f) => h('label', { class: 'fila2' },
        h('span', { class: 'txt' }, h('span', { class: 'nom' }, f.nombre), h('span', { class: 'sub' }, `${nombreGrupo(f.grupo)}${f.periodo && f.periodo !== 'mensual' ? ' · ' + PERIODOS[f.periodo] : ''}`)),
        h('span', { class: 'der' }, eurosRedondo(f.importe), h('small', {}, 'al mes')),
        h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: f.si, 'aria-label': `Contar ${f.nombre}`, onchange: (ev) => { f.si = ev.target.checked; r.reparto = null; recalcular(); } }));
      const lista = h('section', { class: 't', id: 'lista-fijos' }, r.fijos.map(fila));
      const anadir = h('button', { type: 'button', class: 'boton-pastilla centrado', onclick: async () => {
        const nombre = h('input', { type: 'text', class: 'texto', 'aria-label': 'Nombre del fijo', maxlength: '40' });
        const importe = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Importe al mes', placeholder: '0' });
        const grupo = h('select', { class: 'campo', 'aria-label': 'Grupo' }, gGasto.map((g) => h('option', { value: g.id }, g.nombre)));
        const ok = await abrirHoja((cerrar) => [
          h('div', { class: 'cab' }, h('button', { type: 'button', onclick: () => cerrar(false) }, 'Cancelar'), h('b', {}, 'Otro fijo'), h('button', { type: 'button', class: 'ok', onclick: () => cerrar(true) }, 'Añadir')),
          h('label', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Qué es'), h('span', { class: 'campo-caja' }, nombre)),
          h('label', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Al mes'), h('span', { class: 'campo-caja' }, importe, h('span', { class: 'sec' }, '€'))),
          h('label', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Grupo'), grupo),
        ], { etiqueta: 'Otro fijo' });
        const v = leerEuros(importe.value);
        if (!ok || !nombre.value.trim() || !(v > 0)) return;
        const f = { id: 'manual:' + Date.now(), nombre: nombre.value.trim(), importe: Math.abs(v), grupo: grupo.value, si: true };
        r.fijos.push(f);
        r.reparto = null;
        lista.append(fila(f));
        vacio?.remove();
        recalcular();
      } }, icono('M12 5v14M5 12h14'), 'Añadir otro');
      const vacio = r.fijos.length ? null : h('p', { class: 'sec pista' }, hayMeses ? 'No he encontrado cargos fijos.' : 'Aún no hay meses para detectarlos.');
      recalcular();
      return [...cabecera('Tus fijos'), h('p', { class: 'sec' }, 'Alquiler, luz, suscripciones… Cada uno suma en su grupo.'), vacio, lista, anadir,
        h('div', { class: 'resumen-fila' }, h('span', { class: 'sec' }, 'Total de fijos'), total), siguiente()];
    },
    // 4: el resto por grupos.
    () => {
      if (!r.reparto) r.reparto = new Map([...repartoConMedias(p.mediaGrupo, elegidos())].map(([g, v]) => [g, v ?? 0]));
      const c0 = cuentas({ ingreso: r.ingreso, ahorro: r.ahorro, fijos: elegidos(), reparto: r.reparto });
      const fg = fijosPorGrupo(elegidos());
      const barra = h('div', { id: 'barra-reparto' });
      const resto = h('p', { id: 'sin-repartir', 'aria-live': 'polite' });
      const entradas = new Map();
      const pintarResto = () => {
        const c = cuentas({ ingreso: r.ingreso, ahorro: r.ahorro, fijos: elegidos(), reparto: r.reparto });
        poner(barra, barraFina(c.disponible > 0 ? c.repartido / c.disponible : c.repartido ? 1 : 0, c.sinRepartir < 0 ? 'var(--rojo)' : 'var(--azul)'));
        resto.className = c.sinRepartir < 0 ? 'rojo' : 'sec';
        resto.textContent = c.sinRepartir < 0 ? `Te pasas ${eurosRedondo(-c.sinRepartir)} de lo disponible` : `Sin repartir: ${eurosRedondo(c.sinRepartir)}`;
      };
      const filas = gGasto.map((g) => {
        const [fondo, tinta] = tonosDe(g.color);
        const e = campo(r.reparto.get(g.id), `Día a día de ${g.nombre}`, (v) => { r.reparto.set(g.id, v || 0); pintarResto(); });
        entradas.set(g.id, e);
        const media = p.mediaGrupo.get(g.id);
        const sub = [media != null ? `Media ${eurosRedondo(media)}` : 'Sin media', fg.get(g.id) ? `fijos ${eurosRedondo(fg.get(g.id))}` : null].filter(Boolean).join(' · ');
        return h('div', { class: 'fila2', 'data-grupo': g.id }, chipCat({ fondo, tinta }, g.icono, 'p'),
          h('span', { class: 'txt' }, h('span', { class: 'nom' }, g.nombre), h('span', { class: 'sub' }, sub)),
          h('span', { class: 'campo-euros' }, e, '€'));
      });
      const medias = hayMeses ? h('button', { type: 'button', class: 'boton sec-boton', id: 'usar-medias', onclick: () => {
        for (const [g, v] of repartoConMedias(p.mediaGrupo, elegidos())) { r.reparto.set(g, v ?? 0); entradas.get(g).value = aTexto(v ?? 0); }
        pintarResto();
      } }, 'Usar mis medias') : h('p', { class: 'sec pista' }, 'Aún no hay meses para calcularlo.');
      pintarResto();
      return [...cabecera('El resto, por grupos'),
        h('section', { class: 'destacado medio' }, h('span', { class: 'rotulo' }, 'Te quedan para el día a día'),
          h('span', { class: 'cifra num' + (c0.disponible < 0 ? ' rojo' : ''), id: 'disponible' }, eurosRedondo(c0.disponible).replace(/\s?€$/, ''), h('small', {}, ' €'))),
        barra, resto, h('section', { class: 't' }, filas), medias, siguiente()];
    },
    // 5: resumen.
    () => {
      const lista = construir({ ingreso: r.ingreso, ahorro: r.ahorro, fijos: elegidos(), reparto: r.reparto || new Map(), grupos: gs });
      const de = (id) => lista.find((x) => x.id === 'g:' + id)?.importe || 0;
      const gastoTotal = gGasto.reduce((s, g) => s + de(g.id), 0);
      const cifra = h('span', { class: 'cifra num', id: 'gasto-total' }, eurosRedondo(gastoTotal).replace(/\s?€$/, ''), h('small', {}, ' €'));
      const linea = (nombre, v, clase = '') => h('div', { class: 'fila2 ' + clase }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, nombre)), h('span', { class: 'der' }, eurosRedondo(v)));
      const filas = [linea('Ingresos', r.ingreso || 0), ...gGasto.filter((g) => de(g.id)).map((g) => linea(g.nombre, de(g.id))), linea('Ahorro', r.ahorro || 0)];
      const sobra = (r.ingreso || 0) - gastoTotal - (r.ahorro || 0);
      requestAnimationFrame(() => { contar(cifra.firstChild, 0, gastoTotal / 100, { formato: (n) => eurosRedondo(Math.round(n) * 100).replace(/\s?€$/, '') }); enFila(filas); });
      return [...cabecera('Tu presupuesto'),
        h('section', { class: 'destacado medio' }, h('span', { class: 'rotulo' }, 'Gasto al mes'), cifra,
          r.ingreso ? h('span', { class: 'detalle' }, sobra >= 0 ? ['Sin asignar: ', h('b', {}, eurosRedondo(sobra))] : h('b', { class: 'rojo' }, `Te pasas ${eurosRedondo(-sobra)} de tus ingresos`)) : null),
        h('section', { class: 't', id: 'resumen' }, filas),
        h('button', { type: 'button', class: 'boton', id: 'crear', disabled: !lista.length, onclick: (ev) => crear(lista, ev.currentTarget) }, 'Crear presupuesto')];
    },
  ];

  // La app coloca los hijos de raiz en pantalla: se repinta dentro de este contenedor, que viaja con ellos.
  const caja = h('div', { class: 'asistente' });
  function ir(n) { paso = Math.max(0, Math.min(PASOS, n)); poner(caja, pasos[paso]()); window.scrollTo?.(0, 0); }
  function atras() { if (paso <= (reales.length ? 1 : 0)) location.hash = volver; else ir(paso - 1); }
  function saltar() {
    if (paso === 1) r.ingreso = null;
    if (paso === 2) r.ahorro = null;
    if (paso === 3) { r.fijos.forEach((f) => { f.si = false; }); r.reparto = null; }
    if (paso === 4) r.reparto = new Map();
    ir(paso + 1);
  }

  async function crear(lista, boton) {
    const anteriores = previos.filter((x) => String(x.id).startsWith('g:'));
    if (anteriores.length) {
      const si = await abrirHoja((cerrar) => [
        h('div', { class: 'cab' }, h('button', { type: 'button', onclick: () => cerrar(false) }, 'Cancelar'), h('b', {}, 'Ya tienes presupuesto'), h('span')),
        h('p', {}, `Tienes ${plural(anteriores.length, 'grupo')} con presupuesto. ¿Lo sustituyo por este?`),
        h('button', { type: 'button', class: 'boton', id: 'sustituir', onclick: () => cerrar(true) }, 'Sustituir'),
        h('button', { type: 'button', class: 'boton sec-boton', onclick: () => cerrar(false) }, 'Mantener el que tengo'),
      ], { etiqueta: 'Ya tienes presupuesto' });
      if (!si) return;
    }
    boton.disabled = true;
    const nuevos = new Set(lista.map((x) => x.id));
    for (const x of anteriores) if (!nuevos.has(x.id)) await db.borrar('presupuestos', x.id);
    await db.guardar('presupuestos', ...lista);
    if (origen === 'bienvenida') await db.guardar('ajustes', { clave: 'bienvenidaVista', valor: true });
    avisar('Presupuesto creado', { accion: 'Deshacer', duracion: 8000, alPulsar: async () => {
      const antes = new Set(anteriores.map((x) => x.id));
      for (const x of lista) if (!antes.has(x.id)) await db.borrar('presupuestos', x.id);
      if (anteriores.length) await db.guardar('presupuestos', ...anteriores);
      if (location.hash === '#/presupuesto') refrescar(); else location.hash = '#/presupuesto';
    } });
    location.hash = '#/presupuesto';
    if (!anteriores.length) hito('primer-presupuesto', 'Presupuesto creado'); // B-161
  }

  poner(raiz, caja);
  ir(paso);
}
