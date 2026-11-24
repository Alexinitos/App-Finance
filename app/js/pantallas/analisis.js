// v2.4 (B-121, B-135): Análisis reúne lo periódico en tres vistas: Mes · Semana · Fijos.
// Mes: cómo acabarás el mes, frente a tus meses anteriores (por grupo) y lo que ahorras; debajo, «Llama la atención»
// (las 3 cosas que más se salen de lo normal) y todos los análisis.
import * as db from '../db.js';
import { categorias, grupos as leerGrupos } from '../clasificador.js';
import { estado as estadoRecurrentes } from './recurrentes.js';
import { finDeMes, colchon } from '../decidir.js';
import { totales, rangoMes, presupuestoGrupos } from '../calculos.js';
import { tasaAhorro } from '../analisis.js';
import { frenteAMeses, cuandoGastas, tuCesta, comprometido, dietasPorCobrar, mesesCaros, porCuenta, llamaLaAtencion, mensual } from '../perspectivas.js';
import { cuentas } from '../patrimonio.js';
import { tonosDe } from '../categorias.js';
import { llenarAnillo } from '../vida.js';
import { NOMBRES_BANCO } from '../bancos.js';
import { h, poner, icono, eurosRedondo, hoyISO, MESES_LARGOS, chipCat, barraFina, etq, segmentado, plural, nombreDia, anillo, refrescar } from '../ui.js';

const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'];
const SIGUE = 'M9.5 6 15.5 12l-6 6';
const tono = (color) => { const [fondo, tinta] = tonosDe(color); return { fondo, tinta }; };

export async function pintar(raiz, [vista = 'mes', ...resto] = []) {
  const cab = h('div', { class: 'cab-grande' }, h('h1', {}, 'Análisis'));
  const seg = segmentado([['mes', 'Mes'], ['semana', 'Semana'], ['fijos', 'Fijos']], ['mes', 'semana', 'fijos'].includes(vista) ? vista : null,
    (v) => { location.hash = v === 'mes' ? '#/analisis' : `#/analisis/${v}`; }, { etiqueta: 'Vista de Análisis' });
  // Sub-pantallas de siempre, dentro de la pestaña (sin su cabecera propia).
  if (vista === 'semana' || vista === 'fijos' || vista === 'todos' || vista === 'dietas' || vista === 'ano') {
    const caja = h('div', { class: 'zona' });
    if (vista === 'semana') await (await import('./semana.js')).pintar(caja, resto);
    else if (vista === 'fijos') await pintarFijos(caja);
    else if (vista === 'dietas') await pintarDietas(caja);
    else if (vista === 'ano') await (await import('./ano.js')).pintar(caja, resto);
    else {
      const mesTodos = /^\d{4}-\d{2}$/.test(resto[0] || '') ? resto : [];
      await (await import('./analisisTodos.js')).pintar(caja, mesTodos);
      // «Todos los análisis» → la sección pedida.
      const buscar = { hormiga: '#hormiga-total', colchon: '#colchon', 'mismo-mes': '#mismo-mes' }[resto[0]];
      const textos = { top: 'comercio', tendencia: 'endencia' }[resto[0]];
      const destino = buscar ? caja.querySelector(buscar) : textos ? [...caja.querySelectorAll('h2')].find((x) => x.textContent.toLowerCase().includes(textos)) : null;
      if (destino) setTimeout(() => destino.closest('section')?.scrollIntoView({ block: 'start' }), 350);
    }
    for (const x of caja.querySelectorAll(':scope > a.enlace:first-child')) x.remove();
    if (vista === 'semana') caja.querySelector(':scope > .cabecera h1, :scope > h1')?.classList.add('titulo-pequeno');
    return poner(raiz, cab, vista === 'todos' || vista === 'dietas' || vista === 'ano' ? h('a', { class: 'enlace', href: '#/analisis' }, '‹ Mes') : seg, caja);
  }

  const hoy = hoyISO();
  const mes = hoy.slice(0, 7);
  const cats = await categorias();
  const gs = await leerGrupos();
  const movs = await db.todos('movimientos');
  if (!movs.length) return poner(raiz, cab, h('p', { class: 'vacio' }, 'Importa un extracto para ver tus análisis'), h('a', { class: 'boton', href: '#/importar' }, 'Importar extracto'));
  const base = new Map((await db.todos('presupuestos')).map((p) => [p.id, p.importe]));
  const pg = presupuestoGrupos(base, movs, cats, mes, (await db.obtener('ajustes', 'arrastre'))?.valor || false, gs);
  const tipos = pg.tipos;
  const rec = await estadoRecurrentes();
  const t = totales(movs, tipos, ...rangoMes(mes));

  // Cómo acabarás el mes.
  const fdm = finDeMes({ movs, tipos, recurrentes: rec.aprobados, hoy });
  let fin = null;
  if (fdm) {
    const sobre = pg.gasto ? fdm.gasto - pg.gasto : null;
    const pendiente = Math.max(0, fdm.gasto - fdm.gastado);
    const tramo = (v, op) => { const s = h('span'); s.style.flex = String(Math.max(0, v)); s.style.background = 'var(--azul)'; s.style.opacity = op; return s; };
    fin = h('section', { class: 't t-pad', id: 'fin-de-mes' },
      h('span', { class: 'sec pequeno-txt' }, fdm.fiable ? 'Si sigues así, acabarás en' : 'Aún es pronto; de momento, acabarías en'),
      h('b', { class: 'cifra-fin num', id: 'proyeccion' }, eurosRedondo(fdm.gasto)),
      pg.gasto ? h('span', { class: 'sec num' }, `Presupuesto ${eurosRedondo(pg.gasto)} · `, h('b', { class: sobre > 0 ? 'rojo' : 'ingreso' }, sobre > 0 ? `${eurosRedondo(sobre)} por encima` : `${eurosRedondo(-sobre)} por debajo`)) : null,
      h('div', { class: 'tramos-fin' }, tramo(fdm.gastado, 1), tramo(pendiente, 0.35), pg.gasto > fdm.gasto ? (() => { const s = h('span'); s.style.flex = String(pg.gasto - fdm.gasto); s.style.background = 'var(--pista)'; return s; })() : null),
      h('div', { class: 'leyenda-fin sec' }, h('span', {}, `Gastado ${eurosRedondo(fdm.gastado)}`), h('span', {}, `Lo que falta ${eurosRedondo(pendiente)}`)));
  }

  // Frente a tus meses anteriores, por grupo.
  const fam = frenteAMeses(movs, cats, hoy);
  const grupoDe = new Map(gs.map((g) => [g.id, g]));
  let frente = null;
  if (fam && fam.filas.length) {
    const maxDif = Math.max(1, ...fam.filas.map((f) => Math.abs(f.dif)));
    frente = [etq('Frente a tus meses anteriores', `a día ${fam.dia}`),
      h('section', { class: 't', id: 'frente-meses' }, fam.filas.map((f) => {
        const g = grupoDe.get(f.grupo) || { nombre: f.grupo, color: 'gris', icono: SIGUE };
        const barra = h('span', { class: 'bar' });
        if (Math.abs(f.dif) >= 100) {
          const r = h('span');
          r.style.width = Math.round((Math.abs(f.dif) / maxDif) * 50) + '%';
          r.style[f.dif > 0 ? 'left' : 'right'] = '50%';
          r.style.background = f.dif > 0 ? 'var(--rojo)' : 'var(--verde)';
          barra.append(r);
        }
        barra.append(h('i'));
        const igual = Math.abs(f.dif) < 100;
        return h('div', { class: 'dif' }, chipCat(tono(g.color), g.icono, 'p'), h('span', { class: 'nom' }, g.nombre), barra,
          h('b', { class: igual ? 'igual' : f.dif > 0 ? 'mas' : 'menos' }, igual ? 'igual' : `${f.dif > 0 ? '+' : '−'}${eurosRedondo(Math.abs(f.dif))}`));
      }))];
  } else frente = [etq('Frente a tus meses anteriores'), h('p', { class: 'sec t t-pad' }, 'Aún no hay meses anteriores para comparar.')];

  // Ahorro del mes.
  const ah = tasaAhorro(movs, tipos, mes, 1).at(-1);
  const ahorro = h('a', { class: 't fila2', href: '#/presupuesto', id: 'ahorro-mes' }, chipCat(tono('ocre'), 'M12 3.5l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9v-5l7-3Z'),
    h('span', { class: 'txt' }, h('span', { class: 'nom' }, t.ingresos ? `Ahorras el ${Math.round(((t.ingresos - t.gastos) / t.ingresos) * 100)} %` : 'Sin ingresos este mes'),
      h('span', { class: 'sub' }, t.ingresos ? `${eurosRedondo(Math.max(0, t.ingresos - t.gastos))} de ${eurosRedondo(t.ingresos)} de ingresos` : 'Se calcula cuando entra el sueldo')), icono(SIGUE));
  void ah;

  // Llama la atención: candidatos con datos; se muestran los 3 que más se salen de lo normal.
  const idsFijos = new Set(rec.aprobados.flatMap((r) => r.ids || []));
  const todo = {
    cuando: cuandoGastas(movs, tipos, hoy, idsFijos),
    cesta: tuCesta(movs, tipos, hoy),
    comprometido: comprometido(movs, rec.aprobados, hoy),
    dietas: dietasPorCobrar(movs),
    caros: mesesCaros(movs, tipos, hoy),
  };
  const elegidos = llamaLaAtencion(todo);
  const insight = (color, d, kicker, titulo, texto, extra = null, href = '#/analisis/todos') => h('a', { class: 't insight2', href },
    h('span', { class: 'kick' }, chipCat(tono(color), d, 'pp'), kicker), h('b', { class: 'tit' }, titulo), texto ? h('p', {}, texto) : null, extra);
  const PINTAR = {
    cuando: (x) => insight('morado', 'M7 3v3M17 3v3M4 8h16M5 5h14v15H5z', 'Cuándo gastas', `${DIAS[x.top[0]][0].toUpperCase() + DIAS[x.top[0]].slice(1)} y ${DIAS[x.top[1]]}, el ${x.pct} % de tu gasto variable`,
      'Media de los últimos 3 meses, sin fijos.', h('div', { class: 'dias7', role: 'img', 'aria-label': x.dias.map((v, i) => `${DIAS[i]}: ${eurosRedondo(v)}`).join(', ') },
        x.dias.map((v, i) => { const b = h('i', { class: x.top.includes(i) ? 'alto' : '' }); b.style.height = Math.max(4, Math.round((v / Math.max(...x.dias)) * 40)) + 'px'; return h('span', {}, b, LETRAS[i]); }))),
    cesta: (x) => insight('naranja', 'M4 8V6h16v2a2 2 0 0 0 0 4v2H4v-2a2 2 0 0 0 0-4ZM4 14v4h16v-4', 'Tu cesta', `Tu compra en ${x.nombre} ${x.pct > 0 ? 'sube' : 'baja'} un ${Math.abs(x.pct)} %`, null),
    comprometido: (x) => insight('azul', 'M4 7h16M4 12h16M4 17h10', 'Comprometido', `El ${x.pct} % de tu sueldo ya está en fijos`, null, null, '#/analisis/fijos'),
    dietas: (x) => insight('ocre', 'M4 8h16v11H4zM9 8V5h6v3', 'Dietas por cobrar', x.total ? `${eurosRedondo(x.total)} de la empresa en camino` : 'Todas las dietas cobradas',
      x.dias !== null ? `Suele tardar ${plural(x.dias, 'día')} en pagarlas.` : null, null, '#/analisis/dietas'),
    caros: (x) => insight('morado', 'M7 3v3M17 3v3M4 8h16M5 5h14v15H5z', 'Meses más caros', `${MESES_LARGOS[Number(x.top[0].mes.slice(5)) - 1]} y ${MESES_LARGOS[Number(x.top[1].mes.slice(5)) - 1].toLowerCase()}`,
      `${x.pct} % por encima de tu media.`),
  };
  const atencion = elegidos.length ? [etq('Llama la atención', `${elegidos.length} de ${Object.values(todo).filter(Boolean).length}`), ...elegidos.map((k) => PINTAR[k](todo[k]))] : null;

  // Todos los análisis.
  const col = colchon(await cuentas(), movs, tipos, hoy);
  const cuentasMes = porCuenta(movs, tipos, hoy);
  const fila = (href, color, d, nom, sub) => h('a', { class: 'fila2', href }, chipCat(tono(color), d, 'p'), h('span', { class: 'txt' }, h('span', { class: 'nom' }, nom), sub ? h('span', { class: 'sub' }, sub) : null), icono(SIGUE));
  const todos = h('section', { class: 't', id: 'todos-analisis' },
    fila('#/analisis/ano', 'verde', 'M7 3v3M17 3v3M4 8h16M5 5h14v15H5zM9 13h6M9 17h3', `Tu año ${hoy.slice(0, 4)}`, 'Resumen y lo que ha subido'),
    fila('#/analisis/todos/hormiga', 'naranja', 'M7 3h10l-1 7a4 4 0 0 1-8 0L7 3ZM12 14v7M8.5 21h7', 'Gasto hormiga', 'Cafés, máquinas y pequeños'),
    fila('#/analisis/todos/top', 'gris', 'M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5V20h16V9.5M9 20v-5h6v5', 'Dónde más gastas', 'Comercios del mes'),
    fila('#/analisis/dietas', 'ocre', 'M4 8h16v11H4zM9 8V5h6v3', 'Dietas por cobrar', todo.dietas?.total ? `${eurosRedondo(todo.dietas.total)} en camino` : 'Nada pendiente'),
    fila('#/analisis/todos/tendencia', 'morado', 'M4 20V10M10 20V4M16 20v-7M22 20H2', 'Tendencias', '12 meses por categoría'),
    fila('#/analisis/todos/colchon', 'ocre', 'M12 3.5l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9v-5l7-3Z', 'Colchón', col ? `${col.meses.toFixed(1).replace('.', ',')} meses de gastos` : 'Necesita saldos de tus cuentas'),
    fila('#/analisis/todos/mismo-mes', 'azul', 'M7 3v3M17 3v3M4 8h16M5 5h14v15H5z', 'Mismo mes del año pasado', 'Solo si hay datos'),
    cuentasMes ? fila('#/movimientos', 'gris', 'M3 10h18L12 4 3 10ZM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18', 'Por cuenta', cuentasMes.map(([b, v]) => `${NOMBRES_BANCO[b] || b} ${eurosRedondo(v)}`).join(' · ')) : null,
    fila('#/analisis/todos', 'gris', 'M4 6h16M4 12h16M4 18h16', 'Todo junto', 'La página completa de análisis'));

  // B-148: tarjeta de salud financiera (se rellena justo después de pintar, para no frenar la pantalla).
  const tarjetaSalud = h('a', { class: 't tarjeta-salud', href: '#/salud/analisis', id: 'tarjeta-salud', hidden: true });
  setTimeout(() => import('../saludDatos.js').then((m) => m.resumenSalud(hoy)).then((r) => {
    const color = { bien: 'var(--verde)', atencion: 'var(--c-ocre-t)', mal: 'var(--rojo)' };
    const nombre = { bien: 'Bien', atencion: 'Atención', mal: 'Mal' };
    const mesAntes = MESES_LARGOS[(Number(hoy.slice(5, 7)) + 10) % 12].toLowerCase();
    if (r.sinDatos) {
      poner(tarjetaSalud, anillo({ tam: 84, grosor: 9, fraccion: 0, pista: 'var(--pista)', contenido: h('b', {}, '—') }),
        h('span', { class: 'txt' }, h('span', { class: 'rot' }, 'Tu salud financiera'), h('span', { class: 'sec' }, r.sinDatos)), icono(SIGUE));
    } else {
      const nivel = h('b', { class: 'nivel' }, nombre[r.nivel]);
      poner(tarjetaSalud, anillo({ tam: 84, grosor: 9, fraccion: r.total / 100, color: color[r.nivel], pista: 'var(--pista)', contenido: h('b', { class: 'num' }, String(r.total)) }),
        h('span', { class: 'txt' }, h('span', { class: 'rot' }, 'Tu salud financiera'), nivel,
          r.dif == null ? null : h('span', { class: 'sec num' }, r.dif === 0 ? `Igual que en ${mesAntes}` : `${r.dif > 0 ? '▲' : '▼'} ${Math.abs(r.dif)} desde ${mesAntes}`)), icono(SIGUE));
    }
    tarjetaSalud.hidden = false;
    llenarAnillo(tarjetaSalud.querySelector('[data-anillo]')); // B-159 (la tarjeta llega después de la entrada)
  }).catch(() => {}), 0); // después de colocar la pantalla

  poner(raiz, cab, seg, tarjetaSalud, fin, frente, ahorro, atencion, etq('Todos los análisis'), todos);
}

// Fijos: total al mes, el próximo cargo y la lista (con la marca de suscripción).
async function pintarFijos(caja) {
  const rec = await estadoRecurrentes();
  const gastos = rec.aprobados.filter((r) => r.importe < 0);
  const total = gastos.reduce((s, r) => s - mensual(r), 0);
  const susc = gastos.filter((r) => r.suscripcion);
  const hoy = hoyISO();
  const prox = gastos.filter((r) => r.proxima >= hoy).sort((a, b) => (a.proxima > b.proxima ? 1 : -1))[0];
  const lista = h('div');
  await (await import('./recurrentes.js')).pintar(lista, [], { embebido: true });
  // B-148: marcar deudas (hoja «Tus deudas») y la marca «deuda» en cada cargo marcado.
  const sd = await import('../saludDatos.js');
  const aj = await sd.ajustesSalud();
  const nDeudas = Object.keys(aj.deudas).length;
  const marcarDeudas = h('button', { type: 'button', class: 't fila2', id: 'marcar-deudas', onclick: async () => {
    const { abrirDeudas } = await import('./salud.js');
    if (await abrirDeudas(await sd.salud())) refrescar();
  } }, chipCat(tono('gris'), 'M3 6h18v12H3zM3 10h18M7 15h3', 'p'), h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Marcar deudas')),
    h('span', { class: 'der-sec' }, aj.sinDeudas ? 'Ninguna' : nDeudas ? String(nDeudas) : ''), icono(SIGUE));
  for (const fila of lista.querySelectorAll('.fila.fijo[data-id]')) {
    if (aj.deudas[fila.dataset.id]) fila.querySelector('.sub')?.prepend(h('span', { class: 'marca deuda' }, icono('M3 6h18v12H3zM3 10h18'), 'deuda'));
  }
  poner(caja, marcarDeudas,
    h('section', { class: 'destacado medio' }, h('span', { class: 'rotulo' }, 'Cargos fijos al mes'),
      h('span', { class: 'cifra num', id: 'fijos-total' }, eurosRedondo(total).replace(/\s?€$/, ''), h('small', {}, ' €')),
      h('span', { class: 'detalle' }, gastos.length ? `${plural(gastos.length, 'cargo')} · ${plural(susc.length, 'suscripción', 'suscripciones')}, ${eurosRedondo(susc.reduce((s, r) => s - mensual(r), 0))}` : 'Aún no hay cargos fijos confirmados')),
    prox ? h('section', { class: 't fila2' }, chipCat(rec.mapa.get(prox.categoria) || null, rec.mapa.get(prox.categoria)?.icono, 'p'),
      h('span', { class: 'txt' }, h('span', { class: 'sub' }, 'Próximo'), h('span', { class: 'nom' }, `${prox.nombre} · ${nombreDia(prox.proxima).toLowerCase()}`)), h('span', { class: 'der' }, eurosRedondo(-prox.importe))) : null,
    ...lista.childNodes);
}

// Dietas por cobrar: las que están en camino y lo que suele tardar la empresa.
async function pintarDietas(caja) {
  const movs = await db.todos('movimientos');
  const cats = new Map((await categorias()).map((c) => [c.id, c]));
  const d = dietasPorCobrar(movs);
  const { dietasPendientes } = await import('../calculos.js');
  const { lista } = dietasPendientes(movs);
  const { filaMovimiento } = await import('../ui.js');
  poner(caja,
    h('section', { class: 'destacado medio' }, h('span', { class: 'rotulo' }, 'Dietas en camino'),
      h('span', { class: 'cifra num', id: 'dietas-total' }, eurosRedondo(d?.total || 0).replace(/\s?€$/, ''), h('small', {}, ' €')),
      h('span', { class: 'detalle' }, d?.dias != null ? `La empresa suele tardar ${plural(d.dias, 'día')}` : 'Cuando llegue un reembolso, únelo desde su detalle')),
    lista.length ? h('div', { class: 'lista' }, lista.map((m) => filaMovimiento(m, cats))) : h('p', { class: 'vacio' }, 'No hay dietas pendientes'));
}
