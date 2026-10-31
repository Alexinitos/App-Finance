// B-009: ver, renombrar, ocultar y crear categorías.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { h, refrescar, poner, icono } from '../ui.js';

export async function pintar(raiz) {
  const lista = await categorias();
  const grupos = [...new Set(lista.map((c) => c.grupo))];
  const nueva = h('input', { type: 'text', placeholder: 'Nueva categoría', 'aria-label': 'Nombre de la nueva categoría', class: 'campo' });
  const grupo = h('select', { 'aria-label': 'Grupo', class: 'campo' }, grupos.map((g) => h('option', { value: g }, g)));
  poner(raiz,
    h('a', { class: 'enlace', href: '#/inicio' }, '‹ Inicio'),
    h('h1', {}, 'Categorías'),
    grupos.map((g) => [h('div', { class: 'dia' }, g), h('div', { class: 'lista' }, lista.filter((c) => c.grupo === g).map((c) => {
      const ic = h('span', { class: 'icono' }, icono(c.icono));
      ic.style.background = c.fondo; ic.style.color = c.tinta;
      const nombre = h('input', { type: 'text', value: c.nombre, class: 'campo-fila', 'aria-label': 'Nombre de ' + c.nombre,
        onchange: async (e) => { const v = e.target.value.trim(); if (v) await db.guardar('categorias', { ...c, nombre: v }); } });
      const visible = h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: !c.oculta, 'aria-label': 'Mostrar ' + c.nombre,
        onchange: async (e) => db.guardar('categorias', { ...c, oculta: !e.target.checked }) });
      return h('div', { class: 'fila' }, ic, nombre, visible);
    }))]),
    h('div', { class: 'dia' }, 'Añadir'),
    h('div', { class: 'tarjeta nueva' }, nueva, grupo,
      h('button', { type: 'button', class: 'boton', onclick: async () => {
        const n = nueva.value.trim();
        if (!n) return;
        const base = lista.find((c) => c.grupo === grupo.value) || lista[0];
        const id = 'u-' + n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');
        await db.guardar('categorias', { ...base, id, nombre: n, orden: lista.length, oculta: false });
        refrescar();
      } }, 'Añadir')),
  );
}
