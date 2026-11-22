// B-124 / B-134: crear y editar subcategorías (hojas compartidas por Revisar y Ajustes › Categorías).
import * as db from './db.js';
import { categorias, grupos as leerGrupos } from './clasificador.js';
import { ICONOS_CAT, tonosDe } from './categorias.js';
import { h, icono, abrirHoja, avisar, sinAcentosUI } from './ui.js';

export const ICONOS_ELEGIBLES = ['carro', 'cubiertos', 'copa', 'maletin', 'tienda', 'casa', 'llave', 'rayo', 'movil', 'wifi', 'chispa', 'bus', 'coche', 'surtidor',
  'avion', 'cama', 'maleta', 'mapa', 'estrella', 'ticket', 'musica', 'tv', 'camiseta', 'tijeras', 'pesa', 'salud', 'libro', 'regalo', 'escudo', 'balanza', 'hucha', 'grafica', 'persona', 'puntos'];

const idDe = (nombre) => 'u-' + sinAcentosUI(nombre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Botones de grupo (dos columnas). Devuelve [nodo, () => id elegido].
function selectorGrupo(gs, actual) {
  let elegido = actual;
  const botones = gs.map((g) => {
    const [fondo, tinta] = tonosDe(g.color);
    const b = h('button', { type: 'button', 'aria-pressed': String(g.id === elegido), 'data-id': g.id, onclick: () => { elegido = g.id; botones.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.id === elegido))); } },
      icono(g.icono), g.nombre);
    b.style.color = tinta; b.style.background = g.id === elegido ? fondo : '';
    b.addEventListener('click', () => botones.forEach((x) => { x.style.background = x.dataset.id === elegido ? tonosDe(gs.find((y) => y.id === x.dataset.id).color)[0] : ''; }));
    return b;
  });
  return [h('div', { class: 'grupos-elegir' }, botones), () => elegido];
}

// Hoja corta «Nueva subcategoría»: nombre y grupo. Devuelve el id creado o null.
export async function crearSubcategoria(nombre = '', grupoInicial = null) {
  const gs = (await leerGrupos()).filter((g) => g.tipo !== 'traspaso');
  const cats = await categorias();
  const entrada = h('input', { type: 'text', class: 'texto', value: nombre, 'aria-label': 'Nombre', maxlength: '40' });
  const [selector, grupo] = selectorGrupo(gs, grupoInicial || gs.find((g) => g.id === 'otros')?.id || gs[0].id);
  const ok = await abrirHoja((cerrar) => [
    h('div', { class: 'cab' }, h('button', { type: 'button', onclick: () => cerrar(false) }, 'Atrás'), h('b', {}, 'Nueva subcategoría'), h('span')),
    h('label', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Nombre'), h('span', { class: 'campo-caja' }, entrada)),
    h('div', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'En el grupo'), selector),
    h('button', { type: 'button', class: 'boton', onclick: () => cerrar(true) }, 'Crear y usar'),
  ], { etiqueta: 'Nueva subcategoría' });
  const n = entrada.value.trim();
  if (!ok || !n) return null;
  const g = gs.find((x) => x.id === grupo());
  const existe = cats.find((c) => sinAcentosUI(c.nombre) === sinAcentosUI(n) && c.grupo === g.id);
  if (existe) return existe.id;
  let id = idDe(n);
  while (cats.some((c) => c.id === id)) id += '-2';
  const icono = ICONOS_CAT[{ comida: 'cubiertos', casa: 'casa', movilidad: 'bus', personal: 'persona', ocio: 'estrella', ingresos: 'sueldo', ahorro: 'hucha' }[g.id] || 'puntos'];
  const [fondo, tinta] = tonosDe(g.color);
  await db.guardar('categorias', { id, nombre: n, grupo: g.id, tipo: g.tipo, icono, fondo, tinta, orden: 200 + cats.length, oculta: false });
  avisar(`Creada «${n}» en ${g.nombre}`);
  return id;
}

// Hoja «Subcategoría»: nombre, grupo, tipo e icono; borrar pide a dónde pasan sus movimientos (con Deshacer).
export async function editarSubcategoria(c) {
  const gs = await leerGrupos();
  const cats = await categorias();
  const entrada = h('input', { type: 'text', class: 'texto', value: c.nombre, 'aria-label': 'Nombre', maxlength: '40' });
  const [selector, grupo] = selectorGrupo(gs, c.grupo);
  let tipo = c.tipo;
  const TIPOS = [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['ahorro', 'Ahorro'], ['traspaso', 'Fuera']];
  const segTipo = h('div', { class: 'seg claro', role: 'group', 'aria-label': 'Tipo' }, TIPOS.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === tipo),
    onclick: (e) => { tipo = k; segTipo.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, t)));
  segTipo.querySelectorAll('button').forEach((b) => { b.style.background = ''; });
  let iconoSel = c.icono;
  const [fondo, tinta] = tonosDe(gs.find((g) => g.id === c.grupo)?.color);
  const rejilla = h('div', { class: 'iconos-elegir' }, ICONOS_ELEGIBLES.map((k) => {
    const b = h('button', { type: 'button', 'aria-label': k, 'aria-pressed': String(ICONOS_CAT[k] === iconoSel), onclick: () => {
      iconoSel = ICONOS_CAT[k]; rejilla.querySelectorAll('button').forEach((x) => { const on = x === b; x.setAttribute('aria-pressed', String(on)); x.style.background = on ? fondo : ''; x.style.color = on ? tinta : ''; });
    } }, icono(ICONOS_CAT[k]));
    if (ICONOS_CAT[k] === iconoSel) { b.style.background = fondo; b.style.color = tinta; }
    return b;
  }));
  const accion = await abrirHoja((cerrar) => [
    h('div', { class: 'cab' }, h('button', { type: 'button', onclick: () => cerrar(undefined) }, 'Cancelar'), h('b', {}, 'Subcategoría'),
      h('button', { type: 'button', class: 'ok', onclick: () => cerrar('guardar') }, 'Guardar')),
    h('label', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Nombre'), h('span', { class: 'campo-caja' }, entrada)),
    h('div', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Grupo'), selector),
    h('div', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Tipo'), segTipo),
    h('div', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Icono · el color es el del grupo'), rejilla),
    h('button', { type: 'button', class: 'peligro-suave', onclick: () => cerrar('borrar') }, icono('M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'), 'Borrar subcategoría'),
  ], { etiqueta: 'Editar subcategoría' });
  if (accion === 'guardar') {
    const n = entrada.value.trim() || c.nombre;
    await db.guardar('categorias', { ...(await db.obtener('categorias', c.id)), nombre: n, grupo: grupo(), tipo, icono: iconoSel });
    return 'guardado';
  }
  if (accion === 'borrar') return borrarSubcategoria(c, cats);
  return null;
}

// Borrar: sus movimientos (y reglas y partes) pasan a la que elijas; Deshacer lo devuelve todo.
async function borrarSubcategoria(c, cats) {
  const otras = cats.filter((x) => x.id !== c.id && !x.oculta && x.tipo === c.tipo);
  const movs = (await db.todos('movimientos')).filter((m) => m.categoria === c.id || m.sugerencia === c.id || m.partes?.some((p) => p.categoria === c.id));
  const reglas = (await db.todos('reglas')).filter((r) => r.categoria === c.id);
  const destino = await abrirHoja((cerrar) => [
    h('div', { class: 'cab' }, h('button', { type: 'button', onclick: () => cerrar(undefined) }, 'Cancelar'), h('b', {}, `¿A dónde pasan ${movs.length}?`), h('span')),
    h('div', { class: 'lista-sub' }, otras.map((x) => h('button', { type: 'button', class: 'linea', onclick: () => cerrar(x.id) }, h('span', {}, x.nombre), h('span', { class: 'sec' }, x.grupoNombre)))),
  ], { etiqueta: 'Elegir destino' });
  if (!destino) return null;
  const previos = movs.map((m) => ({ ...m }));
  const cambia = (id) => (id === c.id ? destino : id);
  await db.guardar('movimientos', ...movs.map((m) => ({ ...m, categoria: cambia(m.categoria), sugerencia: cambia(m.sugerencia), partes: m.partes?.map((p) => ({ ...p, categoria: cambia(p.categoria) })) || m.partes })));
  if (reglas.length) await db.guardar('reglas', ...reglas.map((r) => ({ ...r, categoria: destino })));
  const original = await db.obtener('categorias', c.id);
  await db.borrar('categorias', c.id);
  avisar(`Borrada «${c.nombre}»`, { accion: 'Deshacer', alPulsar: async () => {
    await db.guardar('categorias', original);
    if (previos.length) await db.guardar('movimientos', ...previos);
    if (reglas.length) await db.guardar('reglas', ...reglas);
    location.reload();
  } });
  return 'borrado';
}
