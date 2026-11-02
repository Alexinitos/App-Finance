// B-018 / B-092 (v2.2): Inicio. Cifra del mes con su barra, la semana con anillo y barras por día,
// accesos (por revisar, te deben, importar) y anillos por categoría. Los avisos, solo cuando los hay.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { totales, rangoMes, rangoSemana, diasDelMes, estadoRutina, aviso, presupuestoEfectivo } from '../calculos.js';
import { necesitaCopia } from '../copia.js';
import { hayEjemplo, borrarEjemplo } from '../ejemplo.js';
import { resumenSemana, ultimoLunes } from '../analisis.js';
import { gastarAlDia } from '../decidir.js';
import { pendientesDeCobro } from '../compartidos.js';
import { estado as estadoRecurrentes } from './recurrentes.js';
import { cuentas, prevision } from '../patrimonio.js';
import { h, poner, refrescar, icono, ICONOS, euros, eurosRedondo, hoyISO, nombreDia, MESES_LARGOS, anillo, tonoAviso, setOcultos, importesOcultos, plural } from '../ui.js';
import { VERSION } from '../version.js';

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const FREC = { semana: 'cada', quincena: 'cada 2 semanas,', mes: 'cada mes,' };
const SIGUE = 'M9 5.5 15.5 12 9 18.5';

const masDias = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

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
  const lista = await cuentas();
  const prev = prevision(lista, rec.aprobados, hoy);
  const dow = (new Date(hoy + 'T12:00:00').getDay() + 6) % 7;
  const semanaPasada = [6, 0, 1].includes(dow) ? resumenSemana(movs, tipos, ultimoLunes(hoy)) : null;
  const totalPres = cats.filter((c) => c.tipo === 'gasto').reduce((s, c) => s + (pres.get(c.id) || 0), 0);
  const porRevisar = movs.filter((m) => !m.categoria).length;
  const ultima = (await db.obtener('ajustes', 'ultimaImportacion'))?.valor;
  const rutina = (await db.obtener('ajustes', 'rutina'))?.valor || { frecuencia: 'semana', dia: 4 };
  const est = estadoRutina(rutina, ultima, hoy);
  const deben = pendientesDeCobro(movs, hoy);
  const totalDeben = deben.reduce((s, x) => s + x.debe, 0);
  const alDia = gastarAlDia({ movs, tipos, pres, recurrentes: rec.aprobados, hoy });

  // Cifra del mes y barra de 20 tramos.
  const disponible = totalPres - tm.gastos;
  const fraccionMes = totalPres ? tm.gastos / totalPres : 0;
  const nivelMes = aviso(tm.gastos, totalPres);
  const tramos = Array.from({ length: 20 }, (_, i) => {
    const t = h('span');
    if (i < Math.round(Math.min(1, fraccionMes) * 20)) t.className = nivelMes >= 100 ? 'lleno pasado' : nivelMes >= 90 ? 'lleno cerca' : 'lleno';
    return t;
  });
  const mesCifra = h('section', { class: 'mes-cifra' },
    h('span', { class: 'cifra-mes', id: 'gastado' }, eurosRedondo(tm.gastos).replace(/\s?€$/, ''), h('small', {}, ' €')),
    totalPres
      ? h('span', { class: 'sec' }, `de ${eurosRedondo(totalPres)} · `, h('b', { class: disponible >= 0 ? 'acento' : 'rojo' }, disponible >= 0 ? 'te quedan ' : 'te has pasado ', h('span', { id: 'disponible' }, eurosRedondo(Math.abs(disponible)))))
      : h('a', { class: 'enlace', href: '#/presupuesto' }, 'Crea tu presupuesto'),
    totalPres ? h('div', { class: 'tramos', role: 'img', 'aria-label': `${Math.round(fraccionMes * 100)} % del presupuesto del mes` }, tramos) : null,
    alDia ? h('span', { class: 'al-dia', id: 'al-dia' }, alDia.porDia > 0 ? [`Puedes gastar `, h('b', {}, eurosRedondo(alDia.porDia)), ` al día hasta el ${Number(alDia.hasta.slice(8))}`] : 'Este mes ya no queda margen') : null);

  // Semana: anillo frente al presupuesto semanal (mensual × 7 / días del mes) y barras por día.
  const [ini] = rangoSemana(hoy);
  const ts = totales(movs, tipos, ini, masDias(ini, 6));
  const semanal = Math.round((totalPres * 7) / diasDelMes(mes));
  const porDia = LETRAS.map((_, i) => { const d = masDias(ini, i); return d > hoy ? null : totales(movs, tipos, d, d).gastos; });
  const maxDia = Math.max(1, ...porDia.filter((v) => v !== null));
  const semana = h('section', { class: 'tarjeta semana-acento' },
    anillo({ tam: 100, grosor: 12, fraccion: semanal ? ts.gastos / semanal : 0, color: 'var(--semana-anillo)', pista: 'var(--semana-pista)',
      contenido: h('b', { class: 'cifra-anillo' }, semanal ? `${Math.round((ts.gastos / semanal) * 100)} %` : '—'), clase: 'anillo-semana-total' }),
    h('div', { class: 'datos-semana' },
      h('span', { class: 'etiqueta' }, 'Esta semana'),
      h('b', { class: 'cifra-semana', id: 'semana' }, eurosRedondo(ts.gastos), semanal ? h('small', {}, ` de ${eurosRedondo(semanal)}`) : null),
      h('div', { class: 'dias-semana', role: 'img', 'aria-label': porDia.map((v, i) => `${DIAS[i]}: ${v === null ? 'aún no' : eurosRedondo(v)}`).join(', ') },
        porDia.map((v, i) => {
          const barra = h('span', { class: 'barra-dia' + (i === dow ? ' hoy' : '') });
          barra.style.height = v === null ? '4px' : Math.max(4, Math.round((v / maxDia) * 30)) + 'px';
          if (v === null) barra.classList.add('futuro');
          return h('span', { class: 'dia-col' }, barra, h('span', {}, LETRAS[i]));
        }))));

  // Accesos rápidos.
  const acceso = (href, tono, cifra, nombre, sub, extra = {}) => h('a', { class: 'acceso', href, 'data-tono': tono, ...extra },
    typeof cifra === 'string' ? h('span', { class: 'cifra-acceso' }, cifra) : cifra, h('span', { class: 'nom' }, nombre), h('span', { class: 'sub' }, sub));
  const subImportar = (est.dias === null ? 'Aún nada' : est.dias === 0 ? 'Hoy' : est.dias === 1 ? 'Ayer' : `Hace ${est.dias} días`);
  const accesos = h('div', { class: 'accesos' },
    porRevisar
      ? acceso('#/revisar', 'naranja', String(porRevisar), 'por revisar', porRevisar > 3 ? `Unos ${Math.max(1, Math.round(porRevisar * 5 / 60))} min` : 'Un momento', { id: 'acceso-revisar' })
      : acceso('#/movimientos', 'verde', icono(ICONOS.ok), 'Todo revisado', 'Al día'),
    totalDeben
      ? acceso('#/analisis', 'morado', eurosRedondo(totalDeben), 'te deben', plural(deben.length, 'gasto'), { id: 'acceso-deben' })
      : acceso('#/movimientos', 'morado', icono('M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8'), 'Nadie te debe', 'Marca un gasto compartido'),
    acceso('#/importar', est.toca ? 'naranja-fuerte' : 'celeste', icono(ICONOS.bajar), est.toca ? 'Toca importar' : 'Importar', `${subImportar} · ${FREC[rutina.frecuencia]} ${DIAS[rutina.dia]}`.replace('cada mes, ', 'mensual, '), { id: 'acceso-importar' }));

  // Por categoría: las 4 con más gasto este mes, con su anillo frente al presupuesto.
  const topMes = [...tm.gasto.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const anillosCat = topMes.map(([id, v]) => {
    const c = mapa.get(id) || { nombre: id, icono: ICONOS.revisar, fondo: 'var(--relleno)', tinta: 'var(--sec)' };
    const p = pres.get(id) || 0;
    const nivel = p ? aviso(v, p) : 0;
    const color = !p ? c.tinta : nivel >= 100 ? 'var(--rojo)' : c.tinta;
    const ic = icono(c.icono);
    ic.style.color = c.tinta;
    const resto = p - v;
    return h('a', { class: 'anillo-cat', href: `#/categoria/${id}` },
      anillo({ tam: 60, grosor: 7, fraccion: p ? v / p : 1, color, pista: c.fondo, contenido: ic }),
      h('span', { class: 'nom' }, c.nombre.split(' ')[0]),
      h('span', { class: 'sub' + (p && resto < 0 ? ' pasado' : '') }, !p ? eurosRedondo(v) : resto >= 0 ? `${eurosRedondo(resto)} libres` : `${eurosRedondo(-resto)} de más`));
  });

  // Avisos: solo los que existen.
  const fila = (href, tono, d, nom, sub) => h('a', { class: 'fila', href, 'data-tono': tono }, h('span', { class: 'icono' }, icono(d)),
    h('span', { class: 'txt' }, h('span', { class: 'nom' }, nom), sub ? h('span', { class: 'sub' }, sub) : null), icono(SIGUE));
  const proximos = rec.aprobados.filter((r) => r.proxima >= hoy && r.proxima <= masDias(hoy, 7) && r.importe < 0).slice(0, 3);
  const avisos = [
    semanaPasada && !semanaPasada.vacia ? fila('#/semana', 'azul', 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4', `Tu semana: ${eurosRedondo(semanaPasada.total)}`, semanaPasada.pct === null ? 'Ver resumen' : `${semanaPasada.pct > 0 ? '+' : '−'}${Math.abs(semanaPasada.pct)} % frente a tu media`) : null,
    rec.avisos.length ? fila('#/recurrentes', 'naranja', ICONOS.aviso, plural(rec.avisos.length, 'aviso'), 'Subidas de precio o cargos nuevos') : null,
    rec.candidatos.length && !rec.aprobados.length ? fila('#/recurrentes', 'azul', 'M12 8v4l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', plural(rec.candidatos.length, 'posible cargo fijo', 'posibles cargos fijos'), 'Confírmalos para ver los próximos') : null,
    proximos.length ? fila('#/recurrentes', 'gris', 'M4 7h16v12H4zM4 11h16M8 4v3M16 4v3', `Próximos cargos: ${eurosRedondo(-proximos.reduce((s, r) => s + r.importe, 0))}`, proximos.map((r) => `${r.nombre} ${nombreDia(r.proxima)}`).join(' · ')) : null,
    prev ? h('div', { class: 'fila', 'data-tono': 'verde' }, h('span', { class: 'icono' }, icono('M3.5 17 9.5 11l4 4 7-7.5M15 7.5h5.5V13')),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Saldo a fin de mes: ', h('b', { id: 'prevision' }, eurosRedondo(prev.fin))),
        h('span', { class: 'sub' }, prev.pendientes.length ? `Hoy ${eurosRedondo(prev.actual)}, con ${plural(prev.pendientes.length, 'cargo fijo pendiente', 'cargos fijos pendientes')}` : `Hoy ${eurosRedondo(prev.actual)}`))) : null,
    copia ? fila('#/ajustes/copia', 'verde', 'M12 3.5l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9v-5l7-3Z', 'Haz una copia', copia.dias === null ? 'Aún no tienes ninguna' : 'Hay datos nuevos desde la última') : null,
  ].filter(Boolean);

  const ojo = h('button', { type: 'button', class: 'boton-icono', 'aria-label': importesOcultos() ? 'Mostrar importes' : 'Ocultar importes', 'aria-pressed': String(importesOcultos()),
    onclick: async () => { const v = !importesOcultos(); await db.guardar('ajustes', { clave: 'ocultos', valor: v }); setOcultos(v); refrescar(); } },
    icono(importesOcultos() ? 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4 9.5 6a12.6 12.6 0 0 1-2.6 3.4M6.6 7.6C4.6 9 3.2 10.9 2.5 12c1 2 4.5 6 9.5 6a9.7 9.7 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2' : 'M2.5 12C3.5 10 7 6 12 6s8.5 4 9.5 6c-1 2-4.5 6-9.5 6s-8.5-4-9.5-6ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'));
  poner(raiz,
    h('div', { class: 'cabecera' }, h('h1', { class: 'titulo-pequeno' }, `${MESES_LARGOS[Number(mes.slice(5)) - 1]} · gastado`),
      h('div', { class: 'acciones' }, ojo,
        h('a', { class: 'boton-icono', href: '#/ideas', 'aria-label': 'Ideas y mejoras' }, icono('M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z')),
        h('a', { class: 'boton-icono', href: '#/ajustes', 'aria-label': 'Ajustes' }, icono('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2.5v3M12 18.5v3M4.2 5.6l2.1 2.1M17.7 16.3l2.1 2.1M2.5 12h3M18.5 12h3M4.2 18.4l2.1-2.1M17.7 7.7l2.1-2.1')))),
    (await hayEjemplo()) ? h('div', { class: 'banda-ejemplo' }, h('span', {}, 'Estás viendo datos de ejemplo'),
      h('button', { type: 'button', class: 'enlace fuerte', onclick: async () => { await borrarEjemplo(); location.hash = '#/importar'; } }, 'Borrar y empezar')) : null,
    mesCifra,
    semana,
    accesos,
    anillosCat.length ? h('section', { class: 'tarjeta por-categoria' },
      h('div', { class: 'linea' }, h('h2', {}, 'Por categoría'), h('a', { class: 'enlace', href: '#/presupuesto' }, 'Presupuesto')),
      h('div', { class: 'anillos-cat' }, anillosCat)) : null,
    avisos.length ? h('div', { class: 'lista avisos' }, avisos) : null,
    h('p', { class: 'pie' }, 'Versión ', h('span', { id: 'v' }, VERSION)),
  );
}
