// B-014 (resto): reglas aprendidas. Categoría, rango de importe, "preguntar siempre" y borrar.
import * as db from '../db.js';
import { borrarFila } from '../vida.js';
import { categorias, recategorizarPendientes } from '../clasificador.js';
import { h, info, poner, refrescar, leerEuros } from '../ui.js';

const aTexto = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ',').replace(',00', ''));

export async function pintar(raiz) {
  const cats = (await categorias()).filter((c) => !c.oculta);
  const reglas = (await db.todos('reglas')).filter((r) => r.origen === 'usuario').sort((a, b) => a.clave.localeCompare(b.clave) || (a.importeMin ?? 0) - (b.importeMin ?? 0));
  const guardar = async (r) => { await db.guardar('reglas', r); await recategorizarPendientes(); };

  const fila = (r) => {
    const sel = h('select', { class: 'campo', 'aria-label': `Categoría para ${r.clave}`, onchange: (e) => guardar({ ...r, categoria: e.target.value }) },
      cats.map((c) => h('option', { value: c.id, selected: c.id === r.categoria }, c.nombre)));
    const min = h('input', { type: 'text', inputmode: 'decimal', class: 'campo corto', placeholder: 'desde', value: aTexto(r.importeMin), 'aria-label': `Importe mínimo para ${r.clave}` });
    const max = h('input', { type: 'text', inputmode: 'decimal', class: 'campo corto', placeholder: 'hasta', value: aTexto(r.importeMax), 'aria-label': `Importe máximo para ${r.clave}` });
    const rango = async () => {
      const a = min.value.trim() ? leerEuros(min.value) : null;
      const b = max.value.trim() ? leerEuros(max.value) : null;
      const n = { ...r, importeMin: a, importeMax: b };
      // El id incluye el rango para poder tener varias reglas del mismo comercio.
      n.id = 'u:' + r.clave + (a != null || b != null ? `:${a ?? ''}-${b ?? ''}` : '');
      if (n.id !== r.id) await db.borrar('reglas', r.id);
      await guardar(n);
      refrescar();
    };
    min.addEventListener('change', rango);
    max.addEventListener('change', rango);
    const preg = h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: !!r.preguntar, 'aria-label': `Preguntar siempre por ${r.clave}`,
      onchange: (e) => guardar({ ...r, preguntar: e.target.checked }) });
    // B-157: la regla se va, se pliega y se puede deshacer.
    return h('div', { class: 'tarjeta regla', 'data-vida-id': 'regla:' + r.id },
      h('div', { class: 'linea' }, h('b', {}, r.clave), h('button', { type: 'button', class: 'enlace peligro-txt', 'aria-label': `Borrar regla de ${r.clave}`,
        onclick: (e) => borrarFila(e.currentTarget.closest('.regla'), { texto: `Regla de ${r.clave} borrada`,
          borrar: async () => { await db.borrar('reglas', r.id); await recategorizarPendientes(); },
          deshacer: async () => { await db.guardar('reglas', r); await recategorizarPendientes(); } }) }, 'Borrar')),
      sel,
      h('div', { class: 'rango' }, h('span', { class: 'sec' }, 'Solo importes de'), min, h('span', { class: 'sec' }, 'a'), max, h('span', { class: 'sec' }, '€')),
      h('label', { class: 'linea' }, h('span', {}, 'Preguntar siempre'), preg),
      h('button', { type: 'button', class: 'enlace', onclick: async () => {
        await db.guardar('reglas', { ...r, id: 'u:' + r.clave + ':nueva' + Date.now(), importeMin: 0, importeMax: null, preguntar: false });
        refrescar();
      } }, 'Añadir otra regla para este comercio por importe'));
  };

  poner(raiz,
    h('a', { class: 'enlace', href: '#/ajustes' }, '‹ Ajustes'),
    h('h1', {}, 'Reglas', info('Se crean al confirmar con "Recordar". Con un rango de importe, un mismo comercio puede ir a categorías distintas.')),
    reglas.length ? reglas.map(fila) : h('p', { class: 'vacio' }, 'Aún no hay reglas'),
  );
}
