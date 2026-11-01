// v0.8: biblioteca de comercios. Cada comercio con su nombre, categoría, origen y nº de movimientos.
// Permite renombrarlo y fijar su categoría para todos sus movimientos.
import * as db from '../db.js';
import { categorias, editarComercio, unirComercios, sugerirUniones, categoriasRecientes } from '../clasificador.js';
import { BIBLIOTECA_COMUN, buscar } from '../biblioteca.js';
import { h, plural, poner, refrescar, icono, euros, sinAcentosUI, mapaCategorias, elegirCategoria, avisar, enfocarSiTeclado } from '../ui.js';

let filtro = 'todos';
let texto = '';

export async function pintar(raiz) {
  const cats = await categorias();
  const mapa = mapaCategorias(cats);
  const movs = await db.todos('movimientos');
  const reglas = await db.todos('reglas');
  const alias = new Map((await db.todos('comercios')).map((c) => [c.id, c.nombre]));
  const reglaUsuario = new Map(reglas.filter((r) => r.origen === 'usuario' && r.importeMin == null && r.importeMax == null).map((r) => [r.clave, r]));
  const reglaExcel = reglas.filter((r) => r.origen === 'excel');

  const grupos = new Map();
  for (const m of movs) {
    if (!m.comercio || /^(BIZUM|TRANSFERENCIA)/.test(m.comercio)) continue;
    const g = grupos.get(m.comercio) || grupos.set(m.comercio, { clave: m.comercio, movs: [], cats: new Map() }).get(m.comercio);
    g.movs.push(m);
    if (m.categoria) g.cats.set(m.categoria, (g.cats.get(m.categoria) || 0) + 1);
  }
  const lista = [...grupos.values()].map((g) => {
    const ru = reglaUsuario.get(g.clave);
    const ex = buscar(g.clave, reglaExcel);
    const co = buscar(g.clave, BIBLIOTECA_COMUN);
    const masUsada = [...g.cats.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const categoria = ru?.categoria || masUsada || null;
    const origen = ru ? (ru.preguntar ? 'Preguntar siempre' : 'Tu regla') : masUsada ? (ex ? 'Tu Excel' : co ? 'Biblioteca común' : 'Categorizado por ti') : 'Sin categoría';
    const ultimo = g.movs.sort((a, b) => (b.fecha > a.fecha ? 1 : -1))[0];
    return { ...g, categoria, origen, nombre: alias.get(g.clave) || ultimo.nombre || g.clave, total: g.movs.reduce((s, m) => s + m.importe, 0) };
  }).sort((a, b) => b.movs.length - a.movs.length);

  const zonaEditar = h('div', { class: 'zona' });
  const recientes = await categoriasRecientes();
  const titulo = (s) => s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (x) => x.toUpperCase());
  const unir = async (claves, destino, nombre) => {
    const r = await unirComercios(claves, destino, nombre);
    refrescar();
    avisar(`${nombre}: ${plural(r.n, 'movimiento unido', 'movimientos unidos')}`, { accion: 'Deshacer', alPulsar: async () => { await r.deshacer(); refrescar(); } });
  };
  const sugerencias = sugerirUniones(lista.map((c) => c.clave));
  const contenedor = h('div', { class: 'lista' });
  const cuenta = h('p', { class: 'pie izq' });

  function editar(c) {
    let categoria = c.categoria;
    const nombre = h('input', { type: 'text', class: 'campo', value: c.nombre, 'aria-label': 'Nombre del comercio' });
    const botonCat = h('button', { type: 'button', class: 'chip', 'aria-label': 'Categoría del comercio' });
    const pintarCat = () => poner(botonCat, mapa.get(categoria)?.nombre || 'Elegir categoría');
    botonCat.addEventListener('click', async () => { const id = await elegirCategoria(cats, categoria, { recientes }); if (id) { categoria = id; pintarCat(); } });
    pintarCat();
    poner(zonaEditar, h('div', { class: 'tarjeta nueva editar-comercio' },
      h('div', { class: 'linea' }, h('h2', {}, 'Editar comercio'), h('button', { type: 'button', class: 'enlace', onclick: () => poner(zonaEditar) }, 'Cerrar')),
      h('span', { class: 'bruto' }, `Texto del banco: ${c.movs[0].descripcion}`),
      nombre, botonCat,
      h('p', { class: 'pie izq' }, `Se aplicará a ${c.movs.length === 1 ? 'su movimiento' : `sus ${c.movs.length} movimientos`} y a los que importes en el futuro.`),
      h('select', { class: 'campo', 'aria-label': 'Unir con otro comercio', onchange: (e) => {
        const otro = lista.find((x) => x.clave === e.target.value);
        if (otro) unir([c.clave], otro.clave, otro.nombre);
      } }, h('option', { value: '' }, 'Unir con otro comercio…'), lista.filter((x) => x.clave !== c.clave).map((x) => h('option', { value: x.clave }, x.nombre))),
      h('button', { type: 'button', class: 'boton', onclick: async () => {
        const nuevoNombre = nombre.value.trim();
        const r = await editarComercio(c.clave, { nombre: nuevoNombre && nuevoNombre !== c.nombre ? nuevoNombre : undefined, categoria: categoria !== c.categoria || c.origen === 'Sin categoría' ? categoria : undefined });
        refrescar();
        avisar(plural(c.movs.length, 'movimiento actualizado', 'movimientos actualizados'), { accion: 'Deshacer', alPulsar: async () => { await r.deshacer(); refrescar(); } });
      } }, 'Guardar')));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    enfocarSiTeclado(nombre);
  }

  function render() {
    const vis = lista.filter((c) => (filtro === 'todos' || (filtro === 'sin' && !c.categoria) || (filtro === 'reglas' && c.origen === 'Tu regla'))
      && (!texto || sinAcentosUI(`${c.nombre} ${c.clave} ${mapa.get(c.categoria)?.nombre || ''}`).includes(texto)));
    cuenta.textContent = `${vis.length} de ${lista.length} comercios`;
    poner(contenedor, vis.slice(0, 300).map((c) => {
      const cat = mapa.get(c.categoria);
      const ic = h('span', { class: 'icono' }, icono(cat?.icono || 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01'));
      ic.style.background = cat?.fondo || 'var(--naranja-suave)'; ic.style.color = cat?.tinta || 'var(--naranja-texto)';
      return h('button', { type: 'button', class: 'fila comercio-fila', 'aria-label': `Editar ${c.nombre}`, onclick: () => editar(c) }, ic,
        h('span', { class: 'txt' }, h('span', { class: 'nom' }, c.nombre), h('span', { class: 'sub' }, `${cat?.nombre || 'Sin categoría'} · ${c.origen}`)),
        h('span', { class: 'sec der' }, h('span', {}, `${c.movs.length}×`), h('span', { class: 'pequeno-txt' }, euros(Math.abs(c.total)))));
    }));
  }

  const entrada = h('input', { type: 'search', placeholder: 'Buscar comercio', 'aria-label': 'Buscar comercio', value: texto,
    oninput: (e) => { texto = sinAcentosUI(e.target.value); render(); } });
  const botones = [['todos', 'Todos'], ['sin', 'Sin categoría'], ['reglas', 'Con regla']].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(filtro === id),
    onclick: () => { filtro = id; botones.forEach((b, i) => b.setAttribute('aria-pressed', String(['todos', 'sin', 'reglas'][i] === id))); render(); } }, t));

  poner(raiz,
    h('a', { class: 'enlace', href: '#/ajustes' }, '‹ Ajustes'),
    h('h1', {}, 'Biblioteca'),
    h('p', { class: 'pie izq' }, `${lista.length} comercios tuyos · ${reglaExcel.length} de tu Excel · ${BIBLIOTECA_COMUN.length} marcas conocidas`),
    zonaEditar,
    sugerencias.length ? h('details', { class: 'tarjeta detalles duplicados' }, h('summary', {}, `${sugerencias.length} posibles duplicados`),
      sugerencias.map((g) => h('div', { class: 'linea duplicado' },
        h('span', {}, g.claves.map((k) => lista.find((x) => x.clave === k)?.nombre || k).join(' · ')),
        h('button', { type: 'button', class: 'enlace fuerte', 'aria-label': `Unir como ${titulo(g.destino)}`, onclick: () => unir(g.claves, g.destino, titulo(g.destino)) }, 'Unir')))) : null,
    h('label', { class: 'buscar' }, icono('M16 16l4 4M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Z'), entrada),
    h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Filtro de comercios' }, botones),
    cuenta, contenedor);
  render();
}
