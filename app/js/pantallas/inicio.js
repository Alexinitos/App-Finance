// B-018 / B-092 / v2.4 (B-129): Inicio ligero. Lo que te queda, el ritmo del mes con su barra de equilibrio,
// la semana y, solo si hay algo que hacer, los pendientes (revisar, importar, copia).
import * as db from '../db.js';
import { categorias, grupos } from '../clasificador.js';
import { totales, rangoMes, rangoSemana, diasDelMes, estadoRutina, presupuestoGrupos } from '../calculos.js';
import { necesitaCopia } from '../copia.js';
import { hayEjemplo, borrarEjemplo } from '../ejemplo.js';
import { gastarAlDia } from '../decidir.js';
import { estado as estadoRecurrentes } from './recurrentes.js';
import { acumuladoMes, equilibrio, semanaDe } from '../perspectivas.js';
import { contar, dibujar } from '../motion.js';
import { h, poner, refrescar, icono, ICONOS, eurosRedondo, hoyISO, MESES_LARGOS, setOcultos, importesOcultos, chipCat, graficaRitmo, plural } from '../ui.js';
import { VERSION } from '../version.js';

const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

export async function pintar(raiz) {
  const hoy = hoyISO();
  const mes = hoy.slice(0, 7);
  const cats = await categorias();
  const movs = await db.todos('movimientos');
  const base = new Map((await db.todos('presupuestos')).map((p) => [p.id, p.importe]));
  const arrastre = (await db.obtener('ajustes', 'arrastre'))?.valor || false;
  const pg = presupuestoGrupos(base, movs, cats, mes, arrastre, await grupos());
  const tipos = pg.tipos;
  const tm = totales(movs, tipos, ...rangoMes(mes));
  const totalPres = pg.gasto;
  const rec = await estadoRecurrentes();
  const alDia = gastarAlDia({ movs, tipos, pres: pg.efectivo, recurrentes: rec.aprobados, hoy });
  const porRevisar = movs.filter((m) => !m.categoria).length;
  const ultima = (await db.obtener('ajustes', 'ultimaImportacion'))?.valor;
  const rutina = (await db.obtener('ajustes', 'rutina'))?.valor || { frecuencia: 'semana', dia: 4 };
  const est = estadoRutina(rutina, ultima, hoy);
  const copia = await necesitaCopia(hoy);

  // Lo que te queda (o lo gastado si aún no hay presupuesto).
  const disponible = totalPres - tm.gastos;
  const cifra = h('span', { class: 'cifra num', id: 'disponible' });
  const valor = totalPres ? Math.abs(disponible) : tm.gastos;
  const hero = h('section', { class: 'destacado' },
    h('span', { class: 'rotulo' }, !totalPres ? 'Gastado este mes' : disponible >= 0 ? 'Te quedan' : 'Te has pasado'),
    cifra,
    totalPres
      ? h('span', { class: 'detalle', id: 'al-dia' }, alDia && alDia.porDia > 0 && disponible > 0
        ? [`para ${plural(alDia.dias, 'día')} · `, h('b', { class: 'num' }, `${eurosRedondo(alDia.porDia)} al día`)]
        : `de ${eurosRedondo(totalPres)} del mes`)
      : h('a', { class: 'enlace', href: '#/asistente/presupuesto' }, 'Crea tu presupuesto'));
  if (totalPres && disponible < 0) cifra.classList.add('rojo');
  const pintarCifra = (n) => { poner(cifra, eurosRedondo(n).replace(/\s?€$/, ''), h('small', {}, ' €')); };
  pintarCifra(valor);

  // Ritmo del mes y equilibrio.
  const dias = diasDelMes(mes);
  const serie = acumuladoMes(movs, tipos, hoy);
  const eq = equilibrio(totalPres, tm.gastos, hoy);
  let ritmo = null;
  if (!tm.gastos) ritmo = h('section', { class: 't t-pad ritmo' }, h('div', { class: 'cab' }, h('b', {}, 'Ritmo del mes')), h('p', { class: 'sec' }, 'Aún no hay gastos este mes.'));
  else {
    const desvio = eq ? h('span', { class: 'desvio ' + (eq.diferencia > 0 ? 'encima' : 'debajo'), id: 'equilibrio' },
      Math.abs(eq.diferencia) < 100 ? 'A ritmo' : `${eurosRedondo(Math.abs(eq.diferencia))} por ${eq.diferencia > 0 ? 'encima' : 'debajo'}`) : null;
    let barraEq = null;
    if (eq) {
      const relleno = h('span');
      const w = Math.abs(eq.fraccion) * 50;
      relleno.style.width = w + '%';
      relleno.style[eq.diferencia > 0 ? 'left' : 'right'] = '50%';
      relleno.style.background = eq.diferencia > 0 ? 'var(--rojo)' : 'var(--verde)';
      barraEq = h('div', { class: 'eq', role: 'img', 'aria-label': `Equilibrio: ${desvio.textContent}` }, relleno, h('i'));
    }
    ritmo = h('a', { class: 't t-pad ritmo', href: '#/analisis' }, h('div', { class: 'cab' }, h('b', {}, 'Ritmo del mes'), desvio), graficaRitmo(serie, totalPres, dias), barraEq);
  }

  // Semana: una franja con la cifra y las barras de cada día.
  const [lunes] = rangoSemana(hoy);
  const sem = semanaDe(movs, tipos, hoy, lunes);
  const semanal = totalPres ? Math.round((totalPres * 7) / dias) : 0;
  const maxDia = Math.max(1, ...sem.porDia.filter((v) => v !== null));
  const dow = (new Date(hoy + 'T12:00:00').getDay() + 6) % 7;
  const semana = h('a', { class: 't t-pad semana2', href: '#/analisis/semana' },
    h('span', { class: 'izq' }, h('span', { class: 'sec pequeno-txt' }, 'Esta semana'),
      h('b', { id: 'semana' }, eurosRedondo(sem.total), semanal ? h('small', {}, ` de ${eurosRedondo(semanal).replace(' €', '')}`) : null)),
    h('span', { class: 'dias', role: 'img', 'aria-label': sem.porDia.map((v, i) => `${DIAS[i]}: ${v === null ? 'aún no' : eurosRedondo(v)}`).join(', ') },
      sem.porDia.map((v, i) => { const b = h('i'); b.style.height = (v === null ? 4 : Math.max(4, Math.round((v / maxDia) * 34))) + 'px'; return h('span', { class: i === dow ? 'hoy' : '' }, b, LETRAS[i]); })));

  // Pendientes: solo si hay algo que hacer.
  const pill = (href, color, d, texto, id) => h('a', { href, id }, chipCat({ fondo: `var(--c-${color}-f)`, tinta: `var(--c-${color}-t)` }, d, 'pp'), h('span', {}, texto));
  const pendientes = [
    porRevisar ? pill('#/revisar', 'morado', ICONOS.ok, `${porRevisar} por revisar`, 'acceso-revisar') : null,
    est.toca ? pill('#/importar', 'gris', ICONOS.bajar, est.dias ? `Importar · ${est.dias} d` : 'Importar', 'acceso-importar') : null,
    copia ? pill('#/ajustes/copia', 'verde', 'M12 3.5l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9v-5l7-3Z', 'Haz una copia', 'acceso-copia') : null,
  ].filter(Boolean);

  const ojo = h('button', { type: 'button', class: 'boton-redondo', 'aria-label': importesOcultos() ? 'Mostrar importes' : 'Ocultar importes', 'aria-pressed': String(importesOcultos()),
    onclick: async () => { const v = !importesOcultos(); await db.guardar('ajustes', { clave: 'ocultos', valor: v }); setOcultos(v); refrescar(); } },
    icono(importesOcultos() ? 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4 9.5 6a12.6 12.6 0 0 1-2.6 3.4M6.6 7.6C4.6 9 3.2 10.9 2.5 12c1 2 4.5 6 9.5 6a9.7 9.7 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2' : 'M2.5 12C3.5 10 7 6 12 6s8.5 4 9.5 6c-1 2-4.5 6-9.5 6s-8.5-4-9.5-6ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'));
  // B-148: píldora «Salud 74 ›» (se rellena justo después de pintar, para no frenar el arranque).
  const pildoraSalud = h('a', { class: 'pildora-salud', href: '#/salud/inicio', id: 'pildora-salud', hidden: true });
  setTimeout(() => import('../saludDatos.js').then((m) => m.resumenSalud()).then((r) => {
    if (r.sinDatos) return;
    const punto = h('span', { class: 'sal-punto' });
    punto.style.background = { bien: 'var(--verde)', atencion: 'var(--c-ocre-t)', mal: 'var(--rojo)' }[r.nivel];
    poner(pildoraSalud, punto, h('span', { class: 'rot-salud' }, 'Salud '), h('b', { class: 'num' }, String(r.total)), icono('M9.5 6 15.5 12l-6 6'));
    pildoraSalud.setAttribute('aria-label', `Salud financiera: ${r.total}`);
    pildoraSalud.hidden = false;
  }).catch(() => {}), 0); // después de colocar la pantalla
  poner(raiz,
    h('div', { class: 'cab-grande' }, h('span', { class: 'cab-mes' }, MESES_LARGOS[Number(mes.slice(5)) - 1]),
      h('div', { class: 'acciones' }, pildoraSalud, ojo,
        h('a', { class: 'boton-redondo', href: '#/ajustes', 'aria-label': 'Ajustes' }, icono('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2.5v3M12 18.5v3M4.2 5.6l2.1 2.1M17.7 16.3l2.1 2.1M2.5 12h3M18.5 12h3M4.2 18.4l2.1-2.1M17.7 7.7l2.1-2.1')))),
    (await hayEjemplo()) ? h('div', { class: 'banda-ejemplo' }, h('span', {}, 'Estás viendo datos de ejemplo'),
      h('button', { type: 'button', class: 'enlace fuerte', onclick: async () => { await borrarEjemplo(); location.hash = '#/importar'; } }, 'Borrar y empezar')) : null,
    hero, ritmo, semana,
    pendientes.length ? h('div', { class: 'pend' }, pendientes) : null,
    h('p', { class: 'pie' }, 'Versión ', h('span', { id: 'v' }, VERSION)),
  );
  // Motions 4 y 10: la cifra cuenta hasta su valor y la línea del mes se traza hasta hoy (solo la primera vez en la sesión).
  if (!sessionStorage.getItem('inicioAnimado')) {
    try { sessionStorage.setItem('inicioAnimado', '1'); } catch { /* sin almacenamiento de sesión */ }
    requestAnimationFrame(() => {
      if (!importesOcultos()) contar(cifra.firstChild || cifra, 0, valor / 100, { formato: (n) => eurosRedondo(Math.round(n) * 100).replace(/\s?€$/, '') });
      dibujar(raiz.querySelector('.ritmo .trazo'));
    });
  }
}
