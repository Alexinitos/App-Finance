// B-009 / v2.4 (B-124): Ajustes › Categorías. Grupos desplegables con sus subcategorías: añadir, editar (nombre, grupo,
// tipo, icono), ordenar arrastrando y borrar pidiendo a dónde pasan los movimientos. Nuevo grupo con su color.
import * as db from '../db.js';
import { categorias, grupos as leerGrupos, guardarGrupos } from '../clasificador.js';
import { COLORES_GRUPO, tonosDe, ICONOS_CAT } from '../categorias.js';
import { crearSubcategoria, editarSubcategoria, ICONOS_ELEGIBLES } from '../editorCategorias.js';
import { h, refrescar, poner, icono, chipCat, info, abrirHoja, avisar } from '../ui.js';

const abiertos = new Set(['comida']);

export async function pintar(raiz) {
  const gs = await leerGrupos();
  const cats = await categorias();

  function grupo(g) {
    const subs = cats.filter((c) => c.grupo === g.id);
    const [fondo, tinta] = tonosDe(g.color);
    const abierto = abiertos.has(g.id);
    const lista = h('div', { class: 'subs-lista' });
    const caja = h('div', { class: 'grupo-cat', 'data-grupo': g.id },
      h('button', { type: 'button', class: 'fila2 cab-grupo', 'aria-expanded': String(abierto), onclick: () => { if (abiertos.has(g.id)) abiertos.delete(g.id); else abiertos.add(g.id); refrescar(); } },
        chipCat({ fondo, tinta }, g.icono), h('span', { class: 'txt' }, h('span', { class: 'nom' }, g.nombre)), h('span', { class: 'der-sec' }, String(subs.filter((c) => !c.oculta).length)),
        icono(abierto ? 'M6 9.5 12 15.5l6-6' : 'M9.5 6 15.5 12l-6 6')), lista);
    if (!abierto) return caja;
    for (const c of subs) {
      const asa = h('span', { class: 'asa arrastrable', 'aria-label': `Arrastrar ${c.nombre} para ordenar`, role: 'button', tabindex: '0' }, icono('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01'));
      const fila = h('div', { class: 'cat-sub' + (c.oculta ? ' oculta' : ''), 'data-id': c.id },
        h('button', { type: 'button', class: 'nom', onclick: async () => { if (await editarSubcategoria(c)) refrescar(); } }, c.nombre, c.oculta ? h('span', { class: 'sec' }, ' · oculta') : null),
        h('input', { type: 'checkbox', role: 'switch', class: 'interruptor pequeno', checked: !c.oculta, 'aria-label': 'Mostrar ' + c.nombre,
          onchange: async (e) => { await db.guardar('categorias', { ...(await db.obtener('categorias', c.id)), oculta: !e.target.checked }); } }),
        asa);
      ordenable(asa, fila, lista, g.id);
      lista.append(fila);
    }
    lista.append(h('button', { type: 'button', class: 'cat-add', onclick: async () => { if (await crearSubcategoria('', g.id)) refrescar(); } }, icono('M12 5v14M5 12h14'), 'Añadir subcategoría'),
      h('button', { type: 'button', class: 'cat-add sec-add', onclick: () => editarGrupo(g) }, icono('M4 20h4L19 9l-4-4L4 16v4Z'), 'Editar grupo'));
    return caja;
  }

  poner(raiz,
    h('a', { class: 'enlace', href: '#/ajustes' }, '‹ Ajustes'),
    h('div', { class: 'cab-grande' }, h('h1', {}, 'Categorías'), info('Cada grupo tiene su color y su presupuesto; las subcategorías lo heredan. Mejor no más de 6 grupos de gasto.')),
    h('section', { class: 't', id: 'lista-grupos' }, gs.map(grupo)),
    h('button', { type: 'button', class: 'boton-pastilla centrado', onclick: () => editarGrupo(null) }, icono('M12 5v14M5 12h14'), 'Nuevo grupo'),
    h('a', { class: 't fila2', href: '#/asistente/categorias', id: 'rehacer-presupuesto' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Rehacer el presupuesto'), h('span', { class: 'sub' }, 'Paso a paso, con tus medias')), icono('M9.5 6 15.5 12l-6 6')),
    h('a', { class: 't fila2', href: '#/biblioteca' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Comercios'), h('span', { class: 'sub' }, 'Nombres y categoría de cada comercio')), icono('M9.5 6 15.5 12l-6 6')),
  );

  // Nuevo grupo o editar uno: nombre, color, icono y tipo.
  async function editarGrupo(g) {
    const nombre = h('input', { type: 'text', class: 'texto', value: g?.nombre || '', 'aria-label': 'Nombre del grupo', maxlength: '30' });
    let color = g?.color || COLORES_GRUPO.find((c) => !gs.some((x) => x.color === c)) || 'gris';
    let ic = g?.icono || ICONOS_CAT.puntos;
    let tipo = g?.tipo || 'gasto';
    const colores = h('div', { class: 'colores' }, COLORES_GRUPO.map((c) => {
      const b = h('button', { type: 'button', 'aria-label': c, 'aria-pressed': String(c === color), onclick: () => { color = c; colores.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); } });
      b.style.background = tonosDe(c)[1];
      return b;
    }));
    const iconos = h('div', { class: 'iconos-elegir' }, ICONOS_ELEGIBLES.map((k) => h('button', { type: 'button', 'aria-label': k, 'aria-pressed': String(ICONOS_CAT[k] === ic),
      onclick: (e) => { ic = ICONOS_CAT[k]; iconos.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === e.currentTarget))); } }, icono(ICONOS_CAT[k]))));
    const tipos = h('div', { class: 'seg claro', role: 'group', 'aria-label': 'Tipo' }, [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['ahorro', 'Ahorro']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === tipo),
      onclick: (e) => { tipo = k; tipos.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === e.currentTarget))); } }, t)));
    const ok = await abrirHoja((cerrar) => [
      h('div', { class: 'cab' }, h('button', { type: 'button', onclick: () => cerrar(false) }, 'Cancelar'), h('b', {}, g ? 'Grupo' : 'Nuevo grupo'), h('button', { type: 'button', class: 'ok', onclick: () => cerrar(true) }, 'Guardar')),
      h('label', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Nombre'), h('span', { class: 'campo-caja' }, nombre)),
      h('div', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Color'), colores),
      g ? null : h('div', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Tipo'), tipos),
      h('div', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Icono'), iconos),
    ], { etiqueta: g ? 'Editar grupo' : 'Nuevo grupo' });
    const n = nombre.value.trim();
    if (!ok || !n) return;
    if (!g && tipo === 'gasto' && gs.filter((x) => x.tipo === 'gasto').length >= 6) avisar('Ya tienes 6 grupos de gasto: el presupuesto se lee mejor con pocos');
    const id = g?.id || 'g-' + n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');
    const nuevo = { ...(g || { id, orden: gs.length }), nombre: n, color, icono: ic, tipo: g?.tipo || tipo };
    const lista = g ? gs.map((x) => (x.id === g.id ? nuevo : x)) : [...gs.filter((x) => x.tipo !== 'traspaso'), nuevo, ...gs.filter((x) => x.tipo === 'traspaso')];
    await guardarGrupos(lista);
    abiertos.add(id);
    refrescar();
  }
}

// Motion: ordenar arrastrando desde el asa; al soltar se guarda el orden del grupo.
function ordenable(asa, fila, lista, grupoId) {
  let y0 = null;
  asa.addEventListener('pointerdown', (e) => { y0 = e.clientY; fila.classList.add('moviendo'); try { asa.setPointerCapture(e.pointerId); } catch { /* sin captura */ } });
  asa.addEventListener('pointermove', (e) => {
    if (y0 === null) return;
    fila.style.transform = `translateY(${e.clientY - y0}px)`;
    const hermanos = [...lista.querySelectorAll('.cat-sub')].filter((x) => x !== fila);
    const destino = hermanos.find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
    const antes = fila.getBoundingClientRect().top;
    if (destino && destino !== fila.nextElementSibling) lista.insertBefore(fila, destino);
    else if (!destino && fila !== hermanos.at(-1)?.nextElementSibling) hermanos.at(-1)?.after(fila);
    const despues = fila.getBoundingClientRect().top;
    if (antes !== despues) { y0 += despues - antes; fila.style.transform = `translateY(${e.clientY - y0}px)`; }
  });
  const soltar = async () => {
    if (y0 === null) return;
    y0 = null;
    fila.classList.remove('moviendo');
    fila.style.transform = '';
    const ids = [...lista.querySelectorAll('.cat-sub')].map((x) => x.dataset.id);
    const todas = await db.todos('categorias');
    const cambios = ids.map((id, i) => ({ ...todas.find((c) => c.id === id), orden: i })).filter((c) => c.id);
    await db.guardar('categorias', ...cambios);
    void grupoId;
  };
  asa.addEventListener('pointerup', soltar);
  asa.addEventListener('pointercancel', soltar);
}
