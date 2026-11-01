// B-019: frecuencia y día de importación, aviso en la app e historial de extractos.
import * as db from '../db.js';
import { estadoRutina, PERIODO } from '../calculos.js';
import { h, info, plural, refrescar, poner, icono, ICONOS, hoyISO, nombreDia } from '../ui.js';

const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const NOMBRES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const FRECUENCIAS = [['semana', 'Semana'], ['quincena', '2 semanas'], ['mes', 'Mes']];

export async function pintar(raiz) {
  const rutina = (await db.obtener('ajustes', 'rutina'))?.valor || { frecuencia: 'semana', dia: 4 };
  const ultima = (await db.obtener('ajustes', 'ultimaImportacion'))?.valor;
  const lotes = (await db.todos('lotes')).sort((a, b) => (b.creado > a.creado ? 1 : -1));
  const est = estadoRutina(rutina, ultima, hoyISO());
  const guardar = async (cambio) => { await db.guardar('ajustes', { clave: 'rutina', valor: { ...rutina, ...cambio } }); refrescar(); };

  // Historial: los últimos 6 periodos, marcando los que no tuvieron extracto.
  const periodo = PERIODO[rutina.frecuencia];
  const filas = [];
  let finP = Date.parse(hoyISO());
  for (let i = 0; i < 6; i++) {
    const iniP = finP - periodo * 86400000;
    const dentro = lotes.filter((l) => { const t = Date.parse(l.creado.slice(0, 10)); return t > iniP && t <= finP; });
    const n = dentro.reduce((s, l) => s + l.n, 0);
    const fecha = new Date(finP).toISOString().slice(0, 10);
    const ok = dentro.length > 0;
    const ic = h('span', { class: 'icono pequeno' }, icono(ok ? ICONOS.ok : 'M6 12h12'));
    ic.style.background = ok ? 'var(--verde-suave)' : 'var(--naranja-suave)'; ic.style.color = ok ? 'var(--verde)' : 'var(--naranja-texto)';
    filas.push(h('div', { class: 'fila' }, ic,
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, i === 0 ? 'Este periodo' : 'Hasta ' + nombreDia(fecha))),
      h('span', { class: 'sec' }, ok ? plural(n, 'nuevo') : 'Sin importar')));
    finP = iniP;
  }

  poner(raiz,
    h('a', { class: 'enlace', href: '#/inicio' }, '‹ Inicio'),
    h('h1', {}, 'Importar cada', info('El aviso aparece dentro de la app; sin servidor no puede enviar notificaciones.')),
    h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Frecuencia' },
      FRECUENCIAS.map(([id, txt]) => h('button', { type: 'button', 'aria-pressed': String(rutina.frecuencia === id), onclick: () => guardar({ frecuencia: id }) }, txt))),
    h('section', { class: 'tarjeta' },
      h('span', { class: 'sec' }, 'Día'),
      h('div', { class: 'dias', role: 'group', 'aria-label': 'Día de la semana' },
        DIAS.map((d, i) => h('button', { type: 'button', class: 'dia-btn', 'aria-pressed': String(rutina.dia === i), 'aria-label': NOMBRES[i], onclick: () => guardar({ dia: i }) }, d))),
      h('p', { class: 'sec' }, est.dias === null ? 'Aún no has importado nada.' : est.toca ? 'Toca importar: lo verás en Inicio.' : `Próximo aviso: ${nombreDia(est.proxima)}.`)),
    h('div', { class: 'dia' }, 'Últimos extractos'),
    h('div', { class: 'lista' }, filas),
  );
}
