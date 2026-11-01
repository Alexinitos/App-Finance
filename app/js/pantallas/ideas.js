// v0.8: ideas y mejoras. Notas rápidas para apuntar mejoras de la app; se pueden compartir para pasárselas a Claude.
import * as db from '../db.js';
import { h, poner, refrescar, nombreDia, hoyISO, avisar } from '../ui.js';

export async function pintar(raiz) {
  const ideas = (await db.todos('ideas')).sort((a, b) => (a.hecha - b.hecha) || (b.creada > a.creada ? 1 : -1));
  const texto = h('textarea', { class: 'campo area', rows: '3', placeholder: 'Ej.: poder ver los gastos por semana', 'aria-label': 'Nueva idea' });
  const guardar = async () => {
    const t = texto.value.trim();
    if (!t) return;
    await db.guardar('ideas', { id: 'i' + Date.now(), texto: t, creada: hoyISO(), hecha: false });
    refrescar();
  };
  texto.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) guardar(); });
  const pendientes = ideas.filter((x) => !x.hecha);
  const compartir = async () => {
    const cuerpo = 'Ideas para la app de Finanzas:\n' + pendientes.map((x) => `- ${x.texto}`).join('\n');
    if (navigator.share) { try { await navigator.share({ title: 'Ideas para Finanzas', text: cuerpo }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(cuerpo); avisar('Copiadas al portapapeles'); } catch { avisar('No se han podido copiar'); }
  };
  poner(raiz,
    h('a', { class: 'enlace', href: '#/ajustes' }, '‹ Ajustes'),
    h('h1', {}, 'Ideas y mejoras'),
    h('div', { class: 'tarjeta nueva' }, texto, h('button', { type: 'button', class: 'boton', onclick: guardar }, 'Apuntar')),
    pendientes.length ? h('button', { type: 'button', class: 'boton sec-boton', onclick: compartir }, `Compartir ${pendientes.length} ${pendientes.length === 1 ? 'idea' : 'ideas'}`) : null,
    ideas.length ? h('div', { class: 'lista' }, ideas.map((x) => h('div', { class: 'fila idea' + (x.hecha ? ' hecha' : '') },
      h('input', { type: 'checkbox', class: 'marca', checked: x.hecha, 'aria-label': `Hecha: ${x.texto}`, onchange: async (e) => { await db.guardar('ideas', { ...x, hecha: e.target.checked }); refrescar(); } }),
      h('span', { class: 'txt' }, h('span', { class: 'nom texto-idea' }, x.texto), h('span', { class: 'sub' }, nombreDia(x.creada))),
      h('button', { type: 'button', class: 'enlace peligro-txt', 'aria-label': `Borrar idea: ${x.texto}`, onclick: async () => {
        await db.borrar('ideas', x.id);
        refrescar();
        avisar('Idea borrada', { accion: 'Deshacer', alPulsar: async () => { await db.guardar('ideas', x); refrescar(); } });
      } }, '×'))))
      : h('p', { class: 'vacio' }, 'Aún no has apuntado nada'),
    h('p', { class: 'pie' }, 'Comparte la lista y pégala en el chat con Claude para que las tenga en cuenta.'),
  );
}
