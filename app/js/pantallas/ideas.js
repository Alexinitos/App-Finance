// v0.8: ideas y mejoras. Notas rápidas para apuntar mejoras de la app; se pueden compartir para pasárselas a Claude.
import * as db from '../db.js';
import { h, poner, refrescar, nombreDia, hoyISO, avisar, plural } from '../ui.js';
import { VERSION } from '../version.js';

// B-083: también «Reportar un problema» (tipo problema, con versión y dispositivo).
let tipo = 'idea';

export async function pintar(raiz, [tipoParam] = []) {
  if (tipoParam === 'problema' || tipoParam === 'idea') tipo = tipoParam;
  const ideas = (await db.todos('ideas')).sort((a, b) => (a.hecha - b.hecha) || (b.creada > a.creada ? 1 : -1));
  const texto = h('textarea', { class: 'campo area', rows: '3', placeholder: tipo === 'problema' ? 'Qué ha pasado y en qué pantalla' : 'Ej.: poder ver los gastos por semana', 'aria-label': tipo === 'problema' ? 'Describe el problema' : 'Nueva idea' });
  const tipos = [['idea', 'Idea'], ['problema', 'Problema']].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(tipo === id), onclick: () => { tipo = id; refrescar(); } }, t));
  const guardar = async () => {
    const t = texto.value.trim();
    if (!t) return;
    const extra = tipo === 'problema' ? { version: VERSION, dispositivo: `${navigator.platform || ''} · ${innerWidth}×${innerHeight} · ${matchMedia('(display-mode: standalone)').matches ? 'instalada' : 'navegador'}` } : {};
    await db.guardar('ideas', { id: 'i' + Date.now(), texto: t, creada: hoyISO(), hecha: false, tipo, ...extra });
    refrescar();
  };
  texto.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) guardar(); });
  const pendientes = ideas.filter((x) => !x.hecha);
  const compartir = async () => {
    const ideasP = pendientes.filter((x) => x.tipo !== 'problema');
    const problemas = pendientes.filter((x) => x.tipo === 'problema');
    const cuerpo = [ideasP.length ? 'Ideas para la app de Finanzas:\n' + ideasP.map((x) => `- ${x.texto}`).join('\n') : '',
      problemas.length ? 'Problemas:\n' + problemas.map((x) => `- ${x.texto} (v${x.version}, ${x.creada}, ${x.dispositivo})`).join('\n') : ''].filter(Boolean).join('\n\n');
    if (navigator.share) { try { await navigator.share({ title: 'Ideas para Finanzas', text: cuerpo }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(cuerpo); avisar('Copiadas al portapapeles'); } catch { avisar('No se han podido copiar'); }
  };
  poner(raiz,
    h('a', { class: 'enlace', href: '#/ajustes' }, '‹ Ajustes'),
    h('h1', {}, 'Ideas y problemas'),
    h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Tipo' }, tipos),
    h('div', { class: 'tarjeta nueva' }, texto, h('button', { type: 'button', class: 'boton', onclick: guardar }, tipo === 'problema' ? 'Reportar' : 'Apuntar')),
    pendientes.length ? h('button', { type: 'button', class: 'boton sec-boton', onclick: compartir }, `Compartir ${plural(pendientes.length, 'nota', 'notas')}`) : null,
    ideas.length ? h('div', { class: 'lista' }, ideas.map((x) => h('div', { class: 'fila idea' + (x.hecha ? ' hecha' : '') },
      h('input', { type: 'checkbox', class: 'marca', checked: x.hecha, 'aria-label': `Hecha: ${x.texto}`, onchange: async (e) => { await db.guardar('ideas', { ...x, hecha: e.target.checked }); refrescar(); } }),
      h('span', { class: 'txt' }, h('span', { class: 'nom texto-idea' }, x.texto), h('span', { class: 'sub' }, (x.tipo === 'problema' ? 'Problema · ' : '') + nombreDia(x.creada))),
      h('button', { type: 'button', class: 'enlace peligro-txt', 'aria-label': `Borrar idea: ${x.texto}`, onclick: async () => {
        await db.borrar('ideas', x.id);
        refrescar();
        avisar('Idea borrada', { accion: 'Deshacer', alPulsar: async () => { await db.guardar('ideas', x); refrescar(); } });
      } }, '×'))))
      : h('p', { class: 'vacio' }, 'Aún no has apuntado nada'),
    h('p', { class: 'pie' }, 'Compártelas y pégalas en el chat con Claude.'),
  );
}
