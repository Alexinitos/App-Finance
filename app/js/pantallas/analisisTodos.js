// v0.6 Insights: pestaña Análisis. v2.2 (B-097): estilo A y, primero, lo que ayuda a decidir (B-102 a B-108).
import * as db from '../db.js';
import { categorias, grupos as leerGrupos } from '../clasificador.js';
import { estado as estadoRecurrentes } from './recurrentes.js';
import { comparativa, tendencia, tasaAhorro, ritmo, suscripcionesAlAño, gastoHormiga, topComercios } from '../analisis.js';
import { mesRelativo, rangoMes } from '../calculos.js';
import { pendientesDeCobro } from '../compartidos.js';
import { gastarAlDia, finDeMes, avisosSuscripciones, gastosRaros, colchon, ahorroReal, mismoMesAnterior } from '../decidir.js';
import { detectar } from '../recurrentes.js';
import { cuentas } from '../patrimonio.js';
import { presupuestoGrupos, totales } from '../calculos.js';
import { h, plural, poner, refrescar, icono, euros, eurosRedondo, hoyISO, MESES_LARGOS, mapaCategorias, barras, nombreDia } from '../ui.js';
import { descartarAviso } from './recurrentes.js';

let categoriaTendencia = '';
let topModo = 'importe';

function tarjeta(titulo, ...hijos) {
  return h('section', { class: 'tarjeta insight' }, h('h2', {}, titulo), ...hijos);
}

// Ritmo del mes: gasto acumulado día a día (línea) y lo que queda hasta la previsión (discontinua).
function graficaRitmo(acum, prevision, dias, media) {
  const W = 326, H = 110;
  const max = Math.max(prevision, media || 0, ...acum, 1);
  const x = (d) => ((d - 1) / Math.max(1, dias - 1)) * W;
  const y = (v) => H - 6 - (v / max) * (H - 16);
  const SV = 'http://www.w3.org/2000/svg';
  const el = (t, a) => { const e = document.createElementNS(SV, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
  const s = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafica ritmo', role: 'img', 'aria-label': `Llevas ${eurosRedondo(acum[acum.length - 1] || 0)}; previsión ${eurosRedondo(prevision)}` });
  const linea = acum.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  if (media) s.append(el('line', { x1: 0, x2: W, y1: y(media).toFixed(1), y2: y(media).toFixed(1), class: 'media' }));
  s.append(el('path', { d: `${linea} L${x(acum.length).toFixed(1)} ${H} L0 ${H}Z`, class: 'area' }));
  s.append(el('path', { d: `M${x(acum.length).toFixed(1)} ${y(acum[acum.length - 1] || 0).toFixed(1)} L${x(dias).toFixed(1)} ${y(prevision).toFixed(1)}`, class: 'trazo-b' }));
  s.append(el('path', { d: linea, class: 'trazo' }));
  return s;
}

const TEXTO_SUS = {
  subida: (a) => [`${a.nombre} ha subido`, `${euros(a.antes)} → ${euros(a.importe)}`],
  nueva: (a) => [`Nueva: ${a.nombre}`, `${euros(a.importe)} ${a.periodo === 'anual' ? 'al año' : 'al mes'} · desde ${nombreDia(a.fecha)}`],
  doble: (a) => [`${a.nombre}: cobrado dos veces`, `${euros(a.importe)} · ${nombreDia(a.fecha)}`],
  'sin-cobro': (a) => [`${a.nombre} ya no se cobra`, `Tocaba el ${nombreDia(a.fecha)} · ¿la diste de baja?`],
  caro: (a) => [`${a.mov.nombre}: más caro de lo normal`, `${euros(-a.mov.importe)} · lo normal ${euros(a.normal)} · ${nombreDia(a.mov.fecha)}`],
  repetido: (a) => [`${a.mov.nombre}: dos cargos iguales`, `${euros(-a.mov.importe)} el ${nombreDia(a.mov.fecha)}`],
};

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

  // B-102 / B-103: solo en el mes en curso.
  const base = new Map((await db.todos('presupuestos')).map((p) => [p.id, p.importe]));
  const arrastre = (await db.obtener('ajustes', 'arrastre'))?.valor || false;
  const pgr = presupuestoGrupos(base, movs, cats, mesHoy, arrastre, await leerGrupos());
  const pres = pgr.efectivo;
  const alDia = esActual ? gastarAlDia({ movs, tipos: pgr.tipos, pres, recurrentes: rec.aprobados, hoy }) : null;
  const fdm = esActual ? finDeMes({ movs, tipos, recurrentes: rec.aprobados, hoy }) : null;
  let acum = [];
  if (fdm) {
    let s2 = 0;
    for (let d = 1; d <= fdm.dia; d++) { const f = `${mes}-${String(d).padStart(2, '0')}`; s2 += totales(movs, tipos, f, f).gastos; acum.push(s2); }
  }
  // B-104 / B-105: avisos (los descartados no vuelven).
  const vistos = rec.vistos || new Set();
  const avisos = [...avisosSuscripciones({ movs, aprobados: rec.aprobados, todos: detectar(movs, tipos), hoy }), ...gastosRaros(movs, hoy)]
    .filter((a) => !vistos.has(a.id)).slice(0, 6);
  // B-106 / B-107 / B-108
  const lista = await cuentas();
  const col = colchon(lista, movs, tipos, hoy);
  const ahorro = ahorroReal(movs, tipos, mes);
  const anterior = mismoMesAnterior(movs, tipos, mes, hoy);
  const hayCartera = lista.some((c) => c.origen === 'cartera');

  const maxComp = Math.max(1, ...comp.filas.slice(0, 6).flatMap((f) => [f.ahora, f.media]));

  poner(raiz,
    h('div', { class: 'cabecera' },
      h('h1', {}, 'Análisis'),
      h('div', { class: 'flechas-mes pildora-mes' },
        h('a', { href: `#/analisis/${mesRelativo(mes, -1)}`, 'aria-label': 'Mes anterior' }, icono('M14.5 6 8.5 12l6 6')),
        h('span', { class: 'mes-actual' }, MESES_LARGOS[m - 1] + (a !== Number(hoy.slice(0, 4)) ? ' ' + a : '')),
        h('a', { href: `#/analisis/${mesRelativo(mes, 1)}`, 'aria-label': 'Mes siguiente' }, icono('M9.5 6l6 6-6 6')))),
    pendientes ? h('a', { class: 'franja', href: '#/revisar' }, h('b', {}, pendientes), h('span', {}, 'sin categoría este mes'), h('span', { class: 'accion' }, 'Revisar')) : null,

    alDia ? h('section', { class: 'tarjeta insight destacada', id: 'gastar-al-dia' },
      h('span', { class: 'etiqueta' }, alDia.porDia > 0 ? 'Hoy puedes gastar' : 'Este mes ya no queda margen'),
      alDia.porDia > 0 ? h('span', { class: 'cifra-grande' }, eurosRedondo(alDia.porDia), h('small', {}, ' al día')) : null,
      h('span', { class: 'sub' }, alDia.libre >= 0
        ? `Te quedan ${eurosRedondo(alDia.libre)} para ${plural(alDia.dias, 'día')}` + (alDia.pendientes ? `, ya descontados ${eurosRedondo(alDia.pendientes)} de recibos que faltan` : '')
        : `Te has pasado ${eurosRedondo(-alDia.libre)}` + (alDia.pendientes ? ` contando ${eurosRedondo(alDia.pendientes)} de recibos que faltan` : '')),
      alDia.modo === 'ingresos' ? h('span', { class: 'sub' }, 'Calculado con tus ingresos: crea un presupuesto para afinarlo') : null) : null,

    fdm && !fdm.fiable ? tarjeta('Cómo acabarás el mes',
      h('p', { class: 'frase' }, `Llevas ${eurosRedondo(fdm.gastado)} en ${plural(fdm.dia, 'día')}.`),
      h('p', { class: 'sec' }, (fdm.media ? `Tu media es ${eurosRedondo(fdm.media)} al mes. ` : '') + 'La previsión aparece a partir del día 7, con más datos del mes.')) : null,
    fdm && fdm.fiable ? tarjeta('Cómo acabarás el mes',
      h('div', { class: 'linea' }, h('span', { class: 'sec' }, `Día ${fdm.dia} de ${fdm.dias} · llevas ${eurosRedondo(fdm.gastado)}`),
        fdm.media ? h('span', { class: 'variacion ' + (fdm.gasto > fdm.media ? 'sube' : 'baja') }, `${fdm.gasto > fdm.media ? '+' : '−'}${Math.abs(Math.round(((fdm.gasto - fdm.media) / fdm.media) * 100))} % vs media`) : null),
      graficaRitmo(acum, fdm.gasto, fdm.dias, fdm.media),
      h('p', { class: 'frase' }, 'Gastarás unos ', h('b', { id: 'proyeccion' }, eurosRedondo(fdm.gasto)),
        fdm.ingresos ? [' y terminarás con ', h('b', { class: fdm.resultado >= 0 ? 'ingreso' : 'rojo', id: 'resultado-mes' }, `${fdm.resultado >= 0 ? '+' : '−'}${eurosRedondo(Math.abs(fdm.resultado))}`)] : null)) : null,

    avisos.length ? h('section', { class: 'tarjeta insight', id: 'avisos' }, h('h2', {}, 'Avisos'),
      h('div', { class: 'lista-compacta' }, avisos.map((av) => {
        const [t1, t2] = TEXTO_SUS[av.tipo](av);
        const href = av.mov ? `#/movimiento/${av.mov.id}` : '#/recurrentes';
        return h('div', { class: 'fila aviso-' + av.tipo, 'data-tono': av.tipo === 'sin-cobro' || av.tipo === 'nueva' ? 'azul' : 'naranja' },
          h('span', { class: 'icono' }, icono(av.tipo === 'subida' ? 'M4 17 10 11l4 4 6-7M15 8h5v5' : av.tipo === 'nueva' ? 'M12 5v14M5 12h14' : av.tipo === 'sin-cobro' ? 'M5 12h14' : 'M12 8v5M12 16.5h.01M10.3 4.2 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z')),
          h('a', { class: 'txt', href }, h('span', { class: 'nom' }, t1), h('span', { class: 'sub' }, t2)),
          h('button', { type: 'button', class: 'boton-icono', 'aria-label': `Descartar aviso: ${t1}`, onclick: async () => { await descartarAviso(av.id); refrescar(); } }, icono('M6 6l12 12M18 6 6 18')));
      }))) : null,

    h('div', { class: 'baldosas-insight' },
      ahorro ? h('div', { class: 'baldosa-insight', 'data-tono': 'verde' },
        h('span', { class: 'etiqueta' }, 'Ahorro'),
        h('span', { class: 'cifra', id: 'tasa-ahorro' }, Math.round(ahorro.tasa * 100) + ' %'),
        h('span', { class: 'sub' }, ahorro.invertido ? `${eurosRedondo(ahorro.invertido)} invertidos` : `${eurosRedondo(ahorro.ahorro)} de ${eurosRedondo(ahorro.ingresos)}`))
        : h('div', { class: 'baldosa-insight', 'data-tono': 'verde' }, h('span', { class: 'etiqueta' }, 'Ahorro'), h('span', { class: 'cifra', id: 'tasa-ahorro' }, '—'), h('span', { class: 'sub' }, 'Sin ingresos este mes')),
      deben.length ? h('div', { class: 'baldosa-insight', 'data-tono': 'morado' },
        h('span', { class: 'etiqueta' }, 'Te deben'), h('span', { class: 'cifra' }, eurosRedondo(totalDeben)), h('span', { class: 'sub' }, deben.length === 1 ? deben[0].m.nombre : plural(deben.length, 'gasto compartido', 'gastos compartidos')))
        : col ? h('div', { class: 'baldosa-insight', 'data-tono': 'celeste', id: 'colchon' },
          h('span', { class: 'etiqueta' }, 'Colchón'), h('span', { class: 'cifra' }, `${col.meses.toFixed(1).replace('.', ',')} meses`),
          h('span', { class: 'sub' }, `${eurosRedondo(col.efectivo)} a ${eurosRedondo(col.gastoMedio)}/mes`)) : null),

    deben.length ? h('section', { class: 'tarjeta insight', id: 'te-deben' }, h('h2', {}, 'Te deben'),
      h('span', { class: 'grande-2 naranja' }, eurosRedondo(totalDeben)),
      h('div', { class: 'lista-compacta' }, deben.slice(0, 5).map((x) => h('a', { class: 'linea', href: `#/movimiento/${x.m.id}` },
        h('span', {}, x.m.nombre, h('span', { class: 'sec' }, ` · ${x.m.fecha.slice(8)}/${x.m.fecha.slice(5, 7)}`)), h('b', {}, eurosRedondo(x.debe)))))) : null,

    deben.length && col ? h('section', { class: 'tarjeta insight', id: 'colchon' }, h('h2', {}, 'Colchón'),
      h('p', { class: 'frase' }, 'Podrías vivir ', h('b', {}, `${col.meses.toFixed(1).replace('.', ',')} meses`), ' con tu efectivo'),
      h('span', { class: 'sec' }, `${eurosRedondo(col.efectivo)} en cuentas · gastas ${eurosRedondo(col.gastoMedio)} al mes`)) : null,

    ahorro ? h('section', { class: 'tarjeta insight', id: 'ahorro' }, h('h2', {}, 'Ahorro real'),
      h('div', { class: 'reparto-ahorro' },
        h('div', {}, h('span', { class: 'sec' }, 'Ahorras'), h('b', { class: ahorro.ahorro >= 0 ? 'ingreso' : 'rojo' }, eurosRedondo(ahorro.ahorro))),
        h('div', {}, h('span', { class: 'sec' }, 'Invertido'), h('b', {}, eurosRedondo(ahorro.invertido))),
        h('div', {}, h('span', { class: 'sec' }, 'En la cuenta'), h('b', {}, eurosRedondo(ahorro.enCuenta)))),
      ahorro.invertido ? h('p', { class: 'sec' }, `${Math.round(ahorro.tasaInversion * 100)} % de lo que entra va a tu cartera`) : null,
      barras(tasa.map((t) => ({ mes: t.mes, valor: t.ahorro, conDatos: t.conDatos })), { color: 'var(--verde)', etiqueta: 'Ahorro de los últimos 6 meses' })) : null,

    tarjeta('Frente a tu media',
      h('p', { class: 'sec' }, comp.meses ? `${MESES_LARGOS[m - 1]} frente a la media de ${comp.meses === 1 ? 'el mes anterior' : `los ${comp.meses} meses anteriores`}` : 'Aún no hay meses anteriores para comparar'),
      h('div', { class: 'lista-compacta' }, comp.filas.slice(0, 6).map((f) => {
        const c = mapa.get(f.id);
        const sube = f.dif > 0;
        const barra = h('span', { class: 'barra-comp' }, h('span', { class: 'lleno' }), h('span', { class: 'marca' }));
        barra.firstChild.style.width = Math.round((f.ahora / maxComp) * 100) + '%';
        barra.firstChild.style.background = c?.tinta || 'var(--sec)';
        barra.lastChild.style.left = Math.round((f.media / maxComp) * 100) + '%';
        return h('a', { class: 'fila comp', 'data-cat': f.id, href: `#/categoria/${f.id}/${mes}` }, icoCat(c),
          h('span', { class: 'txt' }, h('span', { class: 'linea' }, h('span', { class: 'nom' }, c?.nombre || 'Otros'),
            h('span', { class: 'variacion ' + (sube ? 'sube' : 'baja') }, f.pct === null ? 'nuevo' : `${sube ? '+' : '−'}${Math.abs(f.pct)} %`)), barra,
            h('span', { class: 'sub' }, `${eurosRedondo(f.ahora)} · media ${eurosRedondo(f.media)}`)));
      }))),

    anterior ? h('section', { class: 'tarjeta insight', id: 'mismo-mes' }, h('h2', {}, `Frente a ${MESES_LARGOS[m - 1].toLowerCase()} de ${a - 1}`),
      h('p', { class: 'frase' }, h('b', { class: anterior.delta > 0 ? 'rojo' : 'ingreso' }, `${anterior.delta > 0 ? '+' : '−'}${eurosRedondo(Math.abs(anterior.delta))}`),
        ` (${eurosRedondo(anterior.gastos)} frente a ${eurosRedondo(anterior.gastosAntes)}${anterior.hastaDia ? `, hasta el día ${anterior.hastaDia}` : ''})`),
      anterior.cambios.length ? h('div', { class: 'lista-compacta' }, anterior.cambios.map((x) => h('div', { class: 'linea' }, h('span', {}, mapa.get(x.categoria)?.nombre || 'Otros'),
        h('span', { class: 'variacion ' + (x.delta > 0 ? 'sube' : 'baja') }, `${x.delta > 0 ? '+' : '−'}${eurosRedondo(Math.abs(x.delta))}`)))) : null) : null,

    hayCartera ? h('a', { class: 'tarjeta fila', href: '#/patrimonio/inversiones', 'data-tono': 'morado' }, h('span', { class: 'icono' }, icono('M3.5 17 9.5 11l4 4 7-7.5M15 7.5h5.5V13')),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, '¿Y si sigo así?'), h('span', { class: 'sub' }, 'Proyección de tu cartera y de tus objetivos')), icono('M9 5.5 15.5 12 9 18.5')) : null,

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
