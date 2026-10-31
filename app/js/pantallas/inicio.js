// B-018: Inicio con anillo del mes, anillos de la semana y avisos.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { totales, rangoMes, rangoSemana, diasDelMes, estadoRutina, aviso } from '../calculos.js';
import { h, poner, icono, ICONOS, euros, eurosRedondo, hoyISO, MESES_LARGOS, anillo, tonoAviso } from '../ui.js';
import { VERSION } from '../version.js';

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const FREC = { semana: 'Cada', quincena: 'Cada 2 semanas,', mes: 'Cada mes,' };

export async function pintar(raiz) {
  const hoy = hoyISO();
  const mes = hoy.slice(0, 7);
  const cats = await categorias();
  const mapa = new Map(cats.map((c) => [c.id, c]));
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  const movs = await db.todos('movimientos');
  const pres = new Map((await db.todos('presupuestos')).map((p) => [p.id, p.importe]));
  const tm = totales(movs, tipos, ...rangoMes(mes));
  const totalPres = cats.filter((c) => c.tipo === 'gasto').reduce((s, c) => s + (pres.get(c.id) || 0), 0);
  const porRevisar = movs.filter((m) => !m.categoria).length;
  const ultima = (await db.obtener('ajustes', 'ultimaImportacion'))?.valor;
  const rutina = (await db.obtener('ajustes', 'rutina'))?.valor || { frecuencia: 'semana', dia: 4 };
  const est = estadoRutina(rutina, ultima, hoy);

  // Anillo del mes: disponible sobre el presupuesto (o solo el gasto si aún no hay presupuesto).
  const disponible = totalPres - tm.gastos;
  const nivelMes = aviso(tm.gastos, totalPres);
  const [colorMes, pistaMes] = tonoAviso(nivelMes);
  const tarjetaMes = h('section', { class: 'tarjeta hero' },
    anillo({ tam: 124, grosor: 12, fraccion: totalPres ? tm.gastos / totalPres : 0, color: colorMes, pista: pistaMes,
      contenido: [h('b', { class: 'cifra-anillo', id: 'disponible' }, eurosRedondo(totalPres ? Math.abs(disponible) : tm.gastos)),
        h('span', {}, totalPres ? (disponible >= 0 ? 'disponible' : 'pasado') : 'gastado')] }),
    h('div', { class: 'datos' },
      h('div', {}, h('span', { class: 'sec' }, 'Gastado'), h('b', {}, euros(tm.gastos))),
      totalPres ? h('div', {}, h('span', { class: 'sec' }, 'Presupuesto'), h('b', { class: 'sec' }, euros(totalPres)))
        : h('a', { class: 'enlace', href: '#/presupuesto' }, 'Crear presupuesto')));

  // Semana: las 3 categorías con más gasto; su presupuesto semanal es el mensual × 7 / días del mes.
  const [ini, fin] = rangoSemana(hoy);
  const ts = totales(movs, tipos, ini, fin);
  const top = [...ts.gasto.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const totalSemana = ts.gastos;
  const anillosSemana = top.map(([id, v]) => {
    const c = mapa.get(id);
    const semanal = Math.round(((pres.get(id) || 0) * 7) / diasDelMes(mes));
    const nivel = semanal ? aviso(v, semanal) : 0;
    const [color, pista] = !semanal ? [c.tinta, c.fondo] : nivel >= 90 ? tonoAviso(nivel) : ['#1B7A36', '#E6F4EA'];
    const ic = icono(c.icono);
    ic.style.color = color;
    return h('div', { class: 'anillo-semana' },
      anillo({ tam: 64, grosor: 7, fraccion: semanal ? v / semanal : 1, color, pista, contenido: ic }),
      h('b', {}, eurosRedondo(v)), h('span', {}, c.nombre));
  });

  poner(raiz,
    h('h1', {}, MESES_LARGOS[Number(mes.slice(5)) - 1]),
    tarjetaMes,
    top.length ? h('section', { class: 'tarjeta semana' },
      h('div', { class: 'linea' }, h('h2', {}, 'Esta semana'), h('span', { class: 'sec' }, euros(totalSemana))),
      h('div', { class: 'anillos' }, anillosSemana)) : null,
    porRevisar ? h('a', { class: 'tarjeta fila aviso-revisar', href: '#/revisar' },
      h('span', { class: 'icono' }, icono(ICONOS.revisar)),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, `${porRevisar} por revisar`), h('span', { class: 'sub' }, 'Un minuto y listo')),
      icono('M9 5.5 15.5 12 9 18.5')) : null,
    h('div', { class: 'tarjeta fila extracto' + (est.toca ? ' toca' : '') },
      h('a', { class: 'txt-enlace', href: '#/importar' },
        h('span', { class: 'icono' }, icono(ICONOS.bajar)),
        h('span', { class: 'txt' }, h('span', { class: 'nom' }, est.toca ? 'Toca traer tu extracto' : 'Trae tu extracto'),
          h('span', { class: 'sub' }, est.dias === null ? 'Aún no has importado nada' : est.dias === 0 ? 'Último hoy' : est.dias === 1 ? 'Último ayer' : `Último hace ${est.dias} días`))),
      h('a', { class: 'pastilla', href: '#/rutina' }, `${FREC[rutina.frecuencia]} ${DIAS[rutina.dia]}`.replace('Cada mes, ', 'Mensual, ').replace(/^Cada 2 semanas, /, 'Quincenal, '))),
    h('p', { class: 'pie' }, h('a', { class: 'enlace', href: '#/categorias' }, 'Categorías'), ' · Versión ', h('span', { id: 'v' }, VERSION)),
  );
}
