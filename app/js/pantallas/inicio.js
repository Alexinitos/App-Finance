// B-018: Inicio con anillo del mes, anillos de la semana y avisos.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { totales, rangoMes, rangoSemana, diasDelMes, estadoRutina, aviso, presupuestoEfectivo } from '../calculos.js';
import { necesitaCopia } from '../copia.js';
import { hayEjemplo, borrarEjemplo } from '../ejemplo.js';
import { resumenSemana, ultimoLunes } from '../analisis.js';
import { estado as estadoRecurrentes } from './recurrentes.js';
import { cuentas, prevision } from '../patrimonio.js';
import { h, poner, refrescar, icono, ICONOS, euros, eurosRedondo, hoyISO, nombreDia, MESES_LARGOS, anillo, tonoAviso, setOcultos, importesOcultos } from '../ui.js';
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
  const base = new Map((await db.todos('presupuestos')).map((p) => [p.id, p.importe]));
  const arrastre = (await db.obtener('ajustes', 'arrastre'))?.valor || false;
  const pres = presupuestoEfectivo(base, movs, tipos, mes, arrastre).efectivo;
  const tm = totales(movs, tipos, ...rangoMes(mes));
  const copia = await necesitaCopia(hoy);
  const rec = await estadoRecurrentes();
  const prev = prevision(await cuentas(), rec.aprobados, hoy);
  const dow = (new Date(hoy + 'T12:00:00').getDay() + 6) % 7;
  const semana = [6, 0, 1].includes(dow) ? resumenSemana(movs, tipos, ultimoLunes(hoy)) : null;
  const proximos = rec.aprobados.filter((r) => r.proxima >= hoy && r.proxima <= new Date(Date.parse(hoy) + 7 * 86400000).toISOString().slice(0, 10) && r.importe < 0).slice(0, 3);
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
    const [color, pista] = !semanal ? [c.tinta, c.fondo] : nivel >= 90 ? tonoAviso(nivel) : ['var(--verde)', 'var(--verde-suave)'];
    const ic = icono(c.icono);
    ic.style.color = color;
    return h('div', { class: 'anillo-semana' },
      anillo({ tam: 64, grosor: 7, fraccion: semanal ? v / semanal : 1, color, pista, contenido: ic }),
      h('b', {}, eurosRedondo(v)), h('span', {}, c.nombre));
  });

  const ojo = h('button', { type: 'button', class: 'boton-icono', 'aria-label': importesOcultos() ? 'Mostrar importes' : 'Ocultar importes', 'aria-pressed': String(importesOcultos()),
    onclick: async () => { const v = !importesOcultos(); await db.guardar('ajustes', { clave: 'ocultos', valor: v }); setOcultos(v); refrescar(); } },
    icono(importesOcultos() ? 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4 9.5 6a12.6 12.6 0 0 1-2.6 3.4M6.6 7.6C4.6 9 3.2 10.9 2.5 12c1 2 4.5 6 9.5 6a9.7 9.7 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2' : 'M2.5 12C3.5 10 7 6 12 6s8.5 4 9.5 6c-1 2-4.5 6-9.5 6s-8.5-4-9.5-6ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'));
  poner(raiz,
    h('div', { class: 'cabecera' }, h('h1', {}, MESES_LARGOS[Number(mes.slice(5)) - 1]),
      h('div', { class: 'acciones' }, ojo,
        h('a', { class: 'boton-icono', href: '#/ideas', 'aria-label': 'Ideas y mejoras' }, icono('M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z')),
        h('a', { class: 'boton-icono', href: '#/ajustes', 'aria-label': 'Ajustes' },
        icono('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 13.5a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V20a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H4a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H10a1.6 1.6 0 0 0 1-1.5V4a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V10a1.6 1.6 0 0 0 1.5 1H20a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z')))),
    (await hayEjemplo()) ? h('div', { class: 'banda-ejemplo' }, h('span', {}, 'Estás viendo datos de ejemplo'),
      h('button', { type: 'button', class: 'enlace fuerte', onclick: async () => { await borrarEjemplo(); location.hash = '#/importar'; } }, 'Borrar y empezar')) : null,
    tarjetaMes,
    top.length ? h('section', { class: 'tarjeta semana' },
      h('div', { class: 'linea' }, h('h2', {}, 'Esta semana'), h('span', { class: 'sec' }, euros(totalSemana))),
      h('div', { class: 'anillos' }, anillosSemana)) : null,
    semana && !semana.vacia ? h('a', { class: 'tarjeta fila tarjeta-semana', href: '#/semana' },
      h('span', { class: 'icono' }, icono('M4 5h16v15H4zM4 10h16M9 3v4M15 3v4')),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, `Tu semana: ${eurosRedondo(semana.total)}`),
        h('span', { class: 'sub' }, semana.pct === null ? 'Ver resumen' : `${semana.pct > 0 ? '+' : '−'}${Math.abs(semana.pct)} % frente a tu media`)),
      icono('M9 5.5 15.5 12 9 18.5')) : null,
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
    rec.avisos.length ? h('a', { class: 'tarjeta fila aviso-revisar', href: '#/recurrentes' },
      h('span', { class: 'icono' }, icono(ICONOS.aviso)),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, rec.avisos.length === 1 ? '1 aviso' : `${rec.avisos.length} avisos`), h('span', { class: 'sub' }, 'Subidas de precio o gastos inusuales')),
      icono('M9 5.5 15.5 12 9 18.5')) : null,
    rec.candidatos.length && !rec.aprobados.length ? h('a', { class: 'tarjeta fila', href: '#/recurrentes' },
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, `${rec.candidatos.length} posibles cargos fijos`), h('span', { class: 'sub' }, 'Confírmalos para ver los próximos cargos')),
      icono('M9 5.5 15.5 12 9 18.5')) : null,
    proximos.length ? h('section', { class: 'tarjeta proximos' }, h('div', { class: 'linea' }, h('h2', {}, 'Próximos cargos'), h('a', { class: 'enlace', href: '#/recurrentes' }, 'Ver')),
      proximos.map((r) => h('div', { class: 'linea' }, h('span', {}, `${r.nombre}`), h('span', { class: 'sec' }, `${nombreDia(r.proxima)} · ${euros(-r.importe)}`)))) : null,
    prev ? h('section', { class: 'tarjeta prevision' }, h('div', { class: 'linea' }, h('span', { class: 'sec' }, 'Saldo previsto a fin de mes'), h('b', { id: 'prevision' }, eurosRedondo(prev.fin))),
      h('span', { class: 'pie izq' }, prev.pendientes.length ? `Hoy ${eurosRedondo(prev.actual)}, con ${prev.pendientes.length} cargos fijos pendientes` : `Hoy ${eurosRedondo(prev.actual)}`)) : null,
    copia ? h('a', { class: 'tarjeta fila aviso-copia', href: '#/ajustes' },
      h('span', { class: 'icono' }, icono('M12 3.5l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9v-5l7-3Z')),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Haz una copia'), h('span', { class: 'sub' }, copia.dias === null ? 'Aún no tienes ninguna' : `Hay datos nuevos desde la última`)),
      icono('M9 5.5 15.5 12 9 18.5')) : null,
    h('p', { class: 'pie' }, 'Versión ', h('span', { id: 'v' }, VERSION)),
  );
}
