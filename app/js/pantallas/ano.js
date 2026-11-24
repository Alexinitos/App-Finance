// B-040: resumen del año y B-039: lo que han subido tus fijos. Vive dentro de Análisis (#/analisis/ano[/AAAA]).
import * as db from '../db.js';
import { categorias, grupos as leerGrupos } from '../clasificador.js';
import { resumenAño, añosConDatos, inflacionFijos } from '../resumenAno.js';
import { tonosDe } from '../categorias.js';
import { h, poner, eurosRedondo, euros, hoyISO, MESES_LARGOS, chipCat, barraFina, etq, barras, segmentado, info, plural } from '../ui.js';

const pct = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`;
const mesLargo = (n) => MESES_LARGOS[n - 1];

export async function pintar(caja, [añoParam] = []) {
  const hoy = hoyISO();
  const movs = await db.todos('movimientos');
  const cats = await categorias();
  const gs = await leerGrupos();
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  const años = añosConDatos(movs);
  if (!años.length) return poner(caja, h('p', { class: 'vacio' }, 'Aún no hay movimientos'));
  const año = años.includes(añoParam) ? añoParam : años[0];
  const r = resumenAño({ movs, tipos, cats, grupos: gs, año, hoy });
  const selector = años.length > 1
    ? segmentado(años.slice(0, 3).reverse().map((a) => [a, a]), año, (v) => { location.hash = `#/analisis/ano/${v}`; }, { etiqueta: 'Año', claro: true })
    : null;
  if (r.sinDatos) return poner(caja, selector, h('p', { class: 'vacio' }, `No hay movimientos en ${año}`));

  const periodo = r.completo ? `Todo ${año}` : `De enero a ${mesLargo(Number(r.hasta.slice(5, 7))).toLowerCase()}`;
  const hero = h('section', { class: 'destacado medio' },
    h('span', { class: 'rotulo' }, `Gastaste en ${año}`),
    h('span', { class: 'cifra num', id: 'ano-gastos' }, eurosRedondo(r.gastos).replace(/\s?€$/, ''), h('small', {}, ' €')),
    h('span', { class: 'detalle' }, periodo,
      r.anterior ? [' · ', h('b', { class: r.anterior.pct > 0 ? 'rojo' : 'ingreso', id: 'ano-frente' }, `${pct(r.anterior.pct)} que en ${r.anterior.año}`)] : null));

  // Ingresos, ahorro y tasa.
  const cifras = h('section', { class: 't cifras-ano' },
    h('div', {}, h('span', { class: 'sec' }, 'Ingresos'), h('b', { class: 'num', id: 'ano-ingresos' }, eurosRedondo(r.ingresos))),
    h('div', {}, h('span', { class: 'sec' }, 'Te quedó'), h('b', { class: 'num', id: 'ano-saldo' }, eurosRedondo(r.ingresos - r.gastos))),
    h('div', {}, h('span', { class: 'sec' }, 'Ahorras'), h('b', { class: 'num', id: 'ano-tasa' }, r.tasaAhorro === null ? '—' : `${r.tasaAhorro} %`)));

  // Mes a mes.
  const puntos = r.porMes.map((v, i) => ({ mes: `${año}-${String(i + 1).padStart(2, '0')}`, valor: v || 0, conDatos: v !== null }));
  const mesAMes = h('section', { class: 't t-pad mes-a-mes' },
    h('div', { class: 'cab' }, h('b', {}, 'Mes a mes'), h('span', { class: 'sec pequeno-txt' }, plural(r.meses, 'mes', 'meses') + ' con datos')),
    barras(puntos, { etiqueta: `Gasto por mes en ${año}` }),
    r.masCaro ? h('p', { class: 'sec pequeno-txt sin-margen', id: 'ano-extremos' },
      `El más caro, ${mesLargo(r.masCaro.mes).toLowerCase()} (${eurosRedondo(r.masCaro.gastos)}); el más tranquilo, ${mesLargo(r.masBarato.mes).toLowerCase()} (${eurosRedondo(r.masBarato.gastos)}).`)
      : h('p', { class: 'sec pequeno-txt sin-margen' }, 'Con dos meses cerrados verás el más caro y el más tranquilo.'));

  // En qué se fue.
  const maxG = Math.max(1, ...r.porGrupos.map((g) => g.importe));
  const enQue = r.porGrupos.length ? [etq('En qué se fue', `${r.pctFijos} % en fijos`),
    h('section', { class: 't', id: 'ano-grupos' }, r.porGrupos.map((g) => {
      const [fondo, tinta] = tonosDe(g.color);
      return h('div', { class: 'fila2' }, chipCat({ fondo, tinta }, (gs.find((x) => x.id === g.id) || {}).icono, 'p'),
        h('span', { class: 'txt' }, h('span', { class: 'nom' }, g.nombre), barraFina(g.importe / maxG, tinta)),
        h('span', { class: 'der' }, h('b', { class: 'num' }, eurosRedondo(g.importe)), h('span', { class: 'sub' }, `${g.pct} %`)));
    }))] : null;

  // Dónde más.
  const top = r.topImporte.length ? [etq('Dónde más', r.topVisitas ? `más visitas: ${r.topVisitas.nombre}` : ''),
    h('section', { class: 't', id: 'ano-top' }, r.topImporte.map((c, i) => h('div', { class: 'fila2' },
      h('span', { class: 'puesto num' }, String(i + 1)),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, c.nombre), h('span', { class: 'sub' }, plural(c.veces, 'vez', 'veces'))),
      h('b', { class: 'num der' }, eurosRedondo(c.total)))))] : null;

  // B-039: lo que han subido tus fijos en un año.
  const inf = inflacionFijos(movs, tipos, hoy);
  const fila = (x) => h('div', { class: 'fila2' },
    h('span', { class: 'txt' }, h('span', { class: 'nom' }, x.nombre), h('span', { class: 'sub num' }, `${euros(x.antes)} → ${euros(x.ahora)}`)),
    h('span', { class: 'der' }, h('b', { class: 'num ' + (x.pct > 0 ? 'rojo' : 'ingreso') }, pct(x.pct)), h('span', { class: 'sub num' }, `${x.alAño > 0 ? '+' : '−'}${eurosRedondo(Math.abs(x.alAño))} al año`)));
  const subidas = [etq('Lo que ha subido', ''),
    inf ? h('section', { class: 't', id: 'inflacion' },
      h('div', { class: 't-pad infl-cab' },
        h('span', { class: 'sec' }, 'Tus fijos, en un año', info('Cada cargo fijo de hoy frente al mismo cargo de hace un año. Solo cuenta lo que lleva más de un año cobrándose. No incluye la compra ni lo que varía.')),
        h('b', { class: 'cifra-m num ' + (inf.pct > 0 ? 'rojo' : inf.pct < 0 ? 'ingreso' : ''), id: 'inflacion-pct' }, pct(inf.pct)),
        h('span', { class: 'sec pequeno-txt' }, `${inf.alAño >= 0 ? '+' : '−'}${eurosRedondo(Math.abs(inf.alAño))} al año · ${plural(inf.comparados, 'cargo comparado', 'cargos comparados')}`)),
      [...inf.subidas, ...inf.bajadas].slice(0, 6).map(fila),
      inf.iguales ? h('p', { class: 'sec pequeno-txt t-pad sin-arriba' }, `${plural(inf.iguales, 'cargo sigue', 'cargos siguen')} igual.`) : null)
      : h('section', { class: 't t-pad', id: 'inflacion' }, h('p', { class: 'sec sin-margen' }, 'Aún no hay un año de historia de tus cargos fijos para compararlos.'))];

  poner(caja, selector, hero, cifras, mesAMes, enQue, top, subidas,
    h('p', { class: 'pie' }, `${plural(r.movimientos, 'movimiento')} en ${año}`));
}
