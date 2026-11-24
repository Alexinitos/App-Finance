import { PENDIENTE } from './categorias.js';

// Utilidades de interfaz: creación de nodos sin innerHTML y formatos de pantalla.

export function h(etiqueta, attrs = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of hijos.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';
export function icono(d) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}

export const ICONOS = {
  revisar: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01',
  ok: 'm5 12.5 4.5 4.5L19 7.5',
  aviso: 'M12 8v5M12 16.5h.01M10.3 4.2 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z',
  buscar: 'M16 16l4 4M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Z',
  bajar: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14',
};

// B-026: ocultar importes (se activa desde Ajustes o el ojo de Inicio).
let ocultos = false;
export function setOcultos(v) { ocultos = !!v; document.documentElement.classList.toggle('importes-ocultos', ocultos); }
export function importesOcultos() { return ocultos; }

// 320469 → "3.204,69 €" (agrupa siempre los miles, también con 4 cifras).
export function euros(cent, { signo = false } = {}) {
  if (ocultos) return '•••• €';
  const neg = cent < 0;
  const abs = Math.abs(cent);
  const ent = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dec = String(abs % 100).padStart(2, '0');
  return (neg ? '-' : signo && cent > 0 ? '+' : '') + ent + ',' + dec + ' €';
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
export const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export function hoyISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function nombreDia(iso, hoy = hoyISO()) {
  const ayer = hoyISO(new Date(Date.parse(hoy + 'T12:00:00') - 86400000));
  if (iso === hoy) return 'Hoy';
  if (iso === ayer) return 'Ayer';
  const [a, m, d] = iso.split('-').map(Number);
  return `${d} ${MESES[m - 1]}` + (a !== Number(hoy.slice(0, 4)) ? ` ${a}` : '');
}

// Nombre provisional del comercio hasta B-010: texto del banco en tipo título.
export function nombreMovimiento(m) {
  const base = m.descripcion || m.concepto || 'Movimiento';
  return base.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
}

// cats: Map id → categoría. Pulsar la fila abre Revisar para ese movimiento.
// v2.4: marcas «al momento» (Apple Pay, B-119), «empresa» (dieta, B-125) y «suscripción» (B-131).
export function filaMovimiento(m, cats = new Map(), { enlace = true, suscripciones = null, adjuntos = null } = {}) {
  const cat = (m.categoria && cats.get(m.categoria)) || PENDIENTE;
  const pendiente = !m.categoria;
  const ic = h('span', { class: 'icono' + (m.provisional ? ' pendiente-apunte' : '') }, icono(cat.icono));
  ic.style.background = cat.fondo;
  ic.style.color = cat.tinta;
  const marcas = [
    m.provisional ? h('span', { class: 'marca momento' }, icono('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2'), 'al momento') : null,
    m.dieta ? h('span', { class: 'marca empresa' }, icono('M4 8h16v11H4zM9 8V5h6v3'), 'empresa') : null,
    adjuntos?.has(m.id) ? h('span', { class: 'marca clip', 'aria-label': 'Con ticket' }, icono('M8.5 12.5l6-6a3 3 0 0 1 4.2 4.2l-7.5 7.5a5 5 0 0 1-7-7L11 4.5')) : null,
    suscripciones?.has(m.id) ? h('span', { class: 'marca susc' }, icono('M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4'), 'suscripción') : null,
  ].filter(Boolean);
  const sub = h('span', { class: 'sub' + (pendiente ? ' pendiente' : '') }, marcas,
    (pendiente ? (m.sugerencia && cats.get(m.sugerencia) ? `¿${cats.get(m.sugerencia).nombre}?` : 'Por revisar') : cat.nombre) + (m.nota ? ` · ${m.nota}` : ''));
  return h(enlace ? 'a' : 'div', { class: 'fila', href: enlace ? (pendiente ? `#/revisar/${m.id}` : `#/movimiento/${m.id}`) : null },
    ic,
    h('div', { class: 'txt' }, h('span', { class: 'nom' }, m.nombre || nombreMovimiento(m)), sub),
    h('span', { class: 'imp' + (m.importe > 0 ? ' ingreso' : '') }, m.importe < 0 ? euros(-m.importe) : euros(m.importe, { signo: true })));
}

export function mapaCategorias(lista) {
  return new Map(lista.map((c) => [c.id, c]));
}

export function sinAcentosUI(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// replaceChildren que ignora null/false (para hijos condicionales).
export function poner(el, ...hijos) {
  el.replaceChildren(...hijos.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
}

// Anillo de progreso (SVG). fraccion 0..1; contenido: nodo centrado encima.
export function anillo({ tam = 124, grosor = 12, fraccion = 0, color = 'var(--azul)', pista = 'var(--azul-suave)', contenido = null, clase = '' }) {
  const r = (tam - grosor) / 2;
  const c = 2 * Math.PI * r;
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', `0 0 ${tam} ${tam}`);
  s.setAttribute('width', tam);
  s.setAttribute('height', tam);
  s.setAttribute('aria-hidden', 'true');
  const circulo = (stroke, dash) => {
    const e = document.createElementNS(SVG, 'circle');
    e.setAttribute('cx', tam / 2); e.setAttribute('cy', tam / 2); e.setAttribute('r', r);
    e.setAttribute('fill', 'none'); e.style.stroke = stroke; e.setAttribute('stroke-width', grosor);
    if (dash !== undefined) {
      e.setAttribute('stroke-linecap', 'round');
      e.setAttribute('stroke-dasharray', `${dash} ${c}`);
      e.setAttribute('transform', `rotate(-90 ${tam / 2} ${tam / 2})`);
    }
    return e;
  };
  s.append(circulo(pista));
  const f = Math.max(0, Math.min(1, fraccion));
  if (f > 0) { const arco = circulo(color, (c * f).toFixed(1)); arco.dataset.anillo = (c * f).toFixed(1); s.append(arco); } // B-159
  const caja = h('div', { class: 'anillo ' + clase }, s, contenido ? h('div', { class: 'centro' }, contenido) : null);
  caja.style.width = tam + 'px';
  caja.style.height = tam + 'px';
  return caja;
}

// Colores por nivel de aviso del presupuesto.
export function tonoAviso(nivel) {
  return nivel >= 100 ? ['var(--rojo)', 'var(--rojo-suave)'] : nivel >= 90 ? ['var(--naranja)', 'var(--naranja-suave)'] : ['var(--azul)', 'var(--azul-suave)'];
}

// "12,5" | "12" → céntimos (entrada del usuario).
export function leerEuros(texto) {
  const s = String(texto ?? '').trim().replace(/\s|€/g, '').replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// Vuelve a pintar la pantalla actual (las pantallas se pintan fuera del documento y luego se colocan).
export function refrescar() {
  window.dispatchEvent(new Event('hashchange'));
}

// 320469 → "3.205 €" (sin céntimos, para cifras de resumen).
export function eurosRedondo(cent) {
  if (ocultos) return '•••• €';
  return euros(Math.round(cent / 100) * 100).replace(',00 €', ' €');
}

// v0.7 · Tema: 'auto' | 'claro' | 'oscuro'. La clase .oscuro permite ajustar colores puestos desde JS.
const consulta = window.matchMedia?.('(prefers-color-scheme: dark)');
let temaActual = 'auto';
export function aplicarTema(pref = temaActual) {
  temaActual = pref || 'auto';
  const raiz = document.documentElement;
  if (temaActual === 'auto') raiz.removeAttribute('data-tema'); else raiz.dataset.tema = temaActual;
  const oscuro = temaActual === 'oscuro' || (temaActual === 'auto' && !!consulta?.matches);
  raiz.classList.toggle('oscuro', oscuro);
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.setAttribute('content', oscuro ? '#0B0D10' : '#F3F5F9');
}
consulta?.addEventListener?.('change', () => aplicarTema());

// Aviso flotante con acción opcional (p. ej. Deshacer). Devuelve una función para cerrarlo.
let toastActual = null;
export function avisar(texto, { accion, alPulsar, duracion = 4500 } = {}) {
  toastActual?.cerrar();
  // Motion 3: con Deshacer, una línea que se vacía muestra el tiempo que queda.
  const linea = accion && duracion < 60000 ? h('i', { class: 'tiempo-toast', 'aria-hidden': 'true' }) : null;
  if (linea) linea.style.animationDuration = duracion + 'ms';
  const nodo = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }, h('span', {}, texto),
    accion ? h('button', { type: 'button', onclick: async () => { cerrar(); await alPulsar?.(); } }, accion) : null, linea);
  document.body.append(nodo);
  requestAnimationFrame(() => nodo.classList.add('visible'));
  const t = setTimeout(cerrar, duracion);
  function cerrar() {
    clearTimeout(t);
    nodo.classList.remove('visible');
    setTimeout(() => nodo.remove(), 250);
    if (toastActual?.nodo === nodo) toastActual = null;
  }
  toastActual = { nodo, cerrar };
  return cerrar;
}

// Hoja inferior para elegir categoría: rejilla con iconos, agrupada y con búsqueda. Resuelve con el id o null.
export function elegirCategoria(cats, actual = null, { titulo = 'Categoría', permitirTodas = false, recientes = [], probables = [], alCrear = null } = {}) {
  return new Promise((resolver) => {
    const visibles = cats.filter((c) => !c.oculta);
    const buscar = h('input', { type: 'search', class: 'campo', placeholder: 'Buscar categoría', 'aria-label': 'Buscar categoría' });
    const cuerpo = h('div', { class: 'cuerpo' });
    const fondo = h('div', { class: 'fondo-hoja', onclick: (e) => { if (e.target === fondo) cerrar(undefined); } });
    const hoja = h('div', { class: 'hoja', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
      h('div', { class: 'asa' }),
      h('div', { class: 'cab' }, h('h2', { tabindex: '-1' }, titulo), h('button', { type: 'button', class: 'enlace', onclick: () => cerrar(undefined) }, 'Cancelar')),
      h('div', { class: 'busca' }, buscar), cuerpo);
    fondo.append(hoja);
    const pctDe = new Map(probables);
    function opcion(c, conPct = false) {
      const ic = h('span', { class: 'icono' }, icono(c.icono));
      ic.style.background = c.fondo; ic.style.color = c.tinta;
      return h('button', { type: 'button', class: 'op-cat', 'aria-pressed': String(c.id === actual), onclick: () => cerrar(c.id) }, ic, h('span', {}, c.nombre),
        conPct && pctDe.has(c.id) ? h('span', { class: 'pct' }, `${pctDe.get(c.id)} %`) : null);
    }
    function pintarOpciones() {
      const q = sinAcentosUI(buscar.value.trim());
      const lista = visibles.filter((c) => !q || sinAcentosUI(c.nombre + ' ' + (c.grupoNombre || c.grupo)).includes(q));
      const grupos = [...new Set(lista.map((c) => c.grupo))];
      const prob = q ? [] : [...pctDe.keys()].map((id) => visibles.find((c) => c.id === id)).filter(Boolean).slice(0, 4);
      const rec = q ? [] : recientes.filter((id) => !pctDe.has(id)).map((id) => visibles.find((c) => c.id === id)).filter(Boolean);
      poner(cuerpo,
        permitirTodas && !q ? h('button', { type: 'button', class: 'chip', onclick: () => cerrar(null) }, 'Todas las categorías') : null,
        prob.length ? [h('div', { class: 'dia' }, 'Más probables'), h('div', { class: 'rejilla probables' }, prob.map((c) => opcion(c, true)))] : null,
        rec.length ? [h('div', { class: 'dia' }, 'Recientes'), h('div', { class: 'rejilla recientes' }, rec.map(opcion))] : null,
        grupos.map((g) => [h('div', { class: 'dia' }, lista.find((c) => c.grupo === g).grupoNombre || g), h('div', { class: 'rejilla' }, lista.filter((c) => c.grupo === g).map(opcion))]),
        lista.length || alCrear ? null : h('p', { class: 'vacio' }, 'Sin resultados'),
        // B-134: crear una subcategoría nueva con lo escrito y usarla.
        alCrear && buscar.value.trim() && !visibles.some((c) => sinAcentosUI(c.nombre) === q)
          ? h('button', { type: 'button', class: 'crear-cat', onclick: async () => { const id = await alCrear(buscar.value.trim()); if (id) cerrar(id); } },
            icono('M12 5v14M5 12h14'), `Crear «${buscar.value.trim()}»`) : null);
    }
    buscar.addEventListener('input', pintarOpciones);
    const previo = document.activeElement;
    const teclas = (e) => { if (e.key === 'Escape') cerrar(undefined); };
    document.addEventListener('keydown', teclas);
    function cerrar(valor) {
      document.removeEventListener('keydown', teclas);
      fondo.classList.remove('visible');
      setTimeout(() => fondo.remove(), 200);
      previo?.focus?.(); // el foco vuelve a donde estaba
      resolver(valor);
    }
    pintarOpciones();
    document.body.append(fondo);
    requestAnimationFrame(() => { fondo.classList.add('visible'); hoja.querySelector('.cab h2').focus?.(); });
  });
}

// B-075: plurales correctos. plural(1, 'movimiento') → "1 movimiento"; plural(3, 'vez', 'veces').
export function plural(n, uno, varios = uno + 's') {
  return `${n} ${n === 1 ? uno : varios}`;
}

// B-075: explicación tras un botón ⓘ en lugar de texto fijo.
export function info(texto) {
  const caja = h('p', { class: 'info-texto', hidden: true }, texto);
  const boton = h('button', { type: 'button', class: 'info', 'aria-label': 'Más información', 'aria-expanded': 'false',
    onclick: () => { caja.hidden = !caja.hidden; boton.setAttribute('aria-expanded', String(!caja.hidden)); } }, 'i');
  return h('span', { class: 'info-caja' }, boton, caja);
}

// Solo se pone el foco en un campo si hay ratón/teclado (en el móvil abriría el teclado sin pedirlo).
export function enfocarSiTeclado(el) {
  if (matchMedia('(pointer: fine)').matches) el?.focus?.();
}

// Gráfica de barras (meses o etiquetas propias); destaca la última.
const MES_CORTO = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function svgEl(tag, attrs) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) {
    // Los colores con variables CSS van en style: los atributos SVG no entienden var().
    if ((k === 'fill' || k === 'stroke') && String(v).startsWith('var(')) e.style[k] = v; else e.setAttribute(k, v);
  }
  return e;
}

// Barras por mes. valores: [{mes, valor, conDatos}]; destaca el último.
export function barras(puntos, { formato = eurosRedondo, color = 'var(--azul)', etiqueta, etiquetas } = {}) {
  const W = 320, H = 130, base = 110;
  const max = Math.max(1, ...puntos.map((p) => Math.abs(p.valor ?? 0)));
  const ancho = W / puntos.length;
  const s = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'barras', role: 'img', 'aria-label': etiqueta || puntos.map((p) => `${p.mes}: ${p.conDatos ? formato(p.valor) : 'sin datos'}`).join(', ') });
  puntos.forEach((p, i) => {
    const alto = p.conDatos ? Math.max(2, (Math.abs(p.valor) / max) * 90) : 0;
    const x = i * ancho + ancho * 0.2;
    if (p.conDatos) {
      const r = svgEl('rect', { x: x.toFixed(1), y: (base - alto).toFixed(1), width: (ancho * 0.6).toFixed(1), height: alto.toFixed(1), rx: 3,
        fill: i === puntos.length - 1 ? color : 'var(--barra-suave)', 'fill-opacity': p.valor < 0 ? 0.5 : 1 });
      const t = svgEl('title', {}); t.textContent = `${etiquetas ? etiquetas[i] : MESES_LARGOS[Number(p.mes.slice(5)) - 1]}: ${formato(p.valor)}`; r.append(t);
      s.append(r);
    } else s.append(svgEl('rect', { x: x.toFixed(1), y: base - 2, width: (ancho * 0.6).toFixed(1), height: 2, fill: 'var(--relleno)' }));
    const lab = svgEl('text', { x: (x + ancho * 0.3).toFixed(1), y: H - 4, 'text-anchor': 'middle', class: 'eje' });
    lab.textContent = etiquetas ? etiquetas[i] : MES_CORTO[Number(p.mes.slice(5)) - 1];
    s.append(lab);
  });
  return s;
}


// ===== v2.4 (B-132): piezas comunes del estilo pulido =====
// Icono cuadrado con el color de una categoría o grupo ({fondo, tinta}). tam: '' | 'p' | 'pp'.
export function chipCat(c, d = c?.icono, tam = '') {
  const s = h('span', { class: 'chip-cat' + (tam ? ' ' + tam : '') }, icono(d || ICONOS.revisar));
  s.style.background = c?.fondo || 'var(--relleno)';
  s.style.color = c?.tinta || 'var(--sec)';
  return s;
}

// Control segmentado con marcador que se desliza (motion 5). Devuelve el nodo.
export function segmentado(opciones, actual, alCambiar, { etiqueta = 'Vista', claro = false } = {}) {
  const marcador = h('span', { class: 'marcador', 'aria-hidden': 'true' });
  const caja = h('div', { class: 'seg' + (claro ? ' claro' : ''), role: 'group', 'aria-label': etiqueta }, marcador);
  const botones = opciones.map(([id, texto]) => h('button', { type: 'button', 'aria-pressed': String(id === actual), 'data-id': id,
    onclick: () => { botones.forEach((b) => b.setAttribute('aria-pressed', String(b === botones.find((x) => x.dataset.id === id)))); mover(); alCambiar?.(id); } }, texto));
  caja.append(...botones);
  const n = opciones.length;
  marcador.style.width = `calc((100% - 6px - ${(n - 1) * 2}px) / ${n})`;
  function mover() {
    const i = Math.max(0, botones.findIndex((b) => b.getAttribute('aria-pressed') === 'true'));
    marcador.style.transform = `translateX(calc(${i * 100}% + ${i * 2}px))`;
  }
  mover();
  return caja;
}

// Cabecera de pestaña: título grande y acciones a la derecha.
export function cabGrande(titulo, ...derecha) {
  return h('div', { class: 'cab-grande' }, typeof titulo === 'string' ? h('h1', {}, titulo) : titulo, derecha.length ? h('div', { class: 'acciones' }, derecha) : null);
}

// Etiqueta de sección (MAYÚSCULAS a la izquierda, dato a la derecha).
export function etq(texto, dcha = '') {
  return h('div', { class: 'etq' }, h('span', {}, texto), h('span', {}, dcha));
}

// Barra fina con relleno (fraccion 0..1).
export function barraFina(fraccion, color) {
  const r = h('span');
  r.style.width = Math.round(Math.max(0, Math.min(1, fraccion)) * 100) + '%';
  r.style.background = color;
  return h('span', { class: 'barra-fina' }, r);
}

// Gráfica del ritmo del mes: gasto acumulado hasta hoy frente a la línea del presupuesto repartido (motion 10: se dibuja).
export function graficaRitmo(serie, totalPres, dias) {
  const W = 326, H = 100, base = H - 18;
  const max = Math.max(totalPres || 0, ...serie, 1);
  const x = (i) => 6 + (i * (W - 12)) / Math.max(1, dias - 1);
  const y = (v) => base - (v / max) * (H - 30);
  const s = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'graf', role: 'img',
    'aria-label': `Gastado ${eurosRedondo(serie[serie.length - 1] || 0)} hasta hoy${totalPres ? ` de ${eurosRedondo(totalPres)}` : ''}` });
  if (totalPres) s.append(svgEl('line', { x1: 6, y1: base, x2: W - 6, y2: y(totalPres), stroke: 'var(--sec)', 'stroke-opacity': 0.45, 'stroke-width': 1.5, 'stroke-dasharray': '3 4' }));
  if (serie.length) {
    const pts = serie.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const area = svgEl('path', { d: `M${x(0)},${base} L${pts.replace(/ /g, ' L')} L${x(serie.length - 1).toFixed(1)},${base} Z`, fill: 'var(--azul)', 'fill-opacity': 0.12, stroke: 'none' });
    const linea = svgEl('polyline', { points: pts, fill: 'none', stroke: 'var(--azul)', 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: 'trazo' });
    const ult = serie.length - 1;
    const punto = svgEl('circle', { cx: x(ult).toFixed(1), cy: y(serie[ult]).toFixed(1), r: 4.5, fill: 'var(--tarjeta)', stroke: 'var(--azul)', 'stroke-width': 2.5, 'data-resorte': '' });
    s.append(area, linea, punto);
  }
  const txt = (tx, xx, anchor, bold) => { const t = svgEl('text', { x: xx, y: H - 2, 'text-anchor': anchor, class: 'eje' + (bold ? ' fuerte' : '') }); t.textContent = tx; return t; };
  s.append(txt('1', 6, 'start'), txt('hoy', x(Math.max(0, serie.length - 1)), 'middle', true), txt(String(dias), W - 6, 'end'));
  return s;
}

// Hoja inferior genérica (motion 8: sube con resorte y se cierra tirando hacia abajo desde el asa o la cabecera).
// construir(cerrar) devuelve el contenido. Devuelve una promesa que se resuelve con el valor de cerrar(valor).
export function abrirHoja(construir, { etiqueta = 'Hoja' } = {}) {
  return new Promise((resolver) => {
    const fondo = h('div', { class: 'fondo-hoja', onclick: (e) => { if (e.target === fondo) cerrar(undefined); } });
    const asa = h('div', { class: 'asa' });
    const hoja = h('div', { class: 'hoja hoja2', role: 'dialog', 'aria-modal': 'true', 'aria-label': etiqueta }, asa);
    const cuerpo = h('div', { class: 'cuerpo' });
    hoja.append(cuerpo);
    fondo.append(hoja);
    const previo = document.activeElement;
    const teclas = (e) => { if (e.key === 'Escape') cerrar(undefined); };
    document.addEventListener('keydown', teclas);
    let hecho = false;
    function cerrar(valor) {
      if (hecho) return;
      hecho = true;
      document.removeEventListener('keydown', teclas);
      fondo.classList.remove('visible');
      setTimeout(() => fondo.remove(), 220);
      previo?.focus?.();
      resolver(valor);
    }
    poner(cuerpo, construir(cerrar));
    // Tirar hacia abajo para cerrar (solo desde el asa y la cabecera, para no pelear con el scroll).
    let y0 = null;
    const zona = [asa, cuerpo.querySelector('.cab')].filter(Boolean);
    for (const z of zona) {
      z.addEventListener('pointerdown', (e) => { if (e.target.closest('button, input, a, select')) return; y0 = e.clientY; hoja.classList.add('arrastrando'); try { z.setPointerCapture(e.pointerId); } catch { /* sin captura */ } });
      z.addEventListener('pointermove', (e) => { if (y0 === null) return; const dy = Math.max(0, e.clientY - y0); hoja.style.transform = `translateY(${dy}px)`; });
      const fin = (e) => { if (y0 === null) return; const dy = e.clientY - y0; y0 = null; hoja.classList.remove('arrastrando'); hoja.style.transform = ''; if (dy > 90) cerrar(undefined); };
      z.addEventListener('pointerup', fin); z.addEventListener('pointercancel', fin);
    }
    document.body.append(fondo);
    requestAnimationFrame(() => { fondo.classList.add('visible'); hoja.querySelector('h2, .cab b, button')?.focus?.({ preventScroll: true }); });
  });
}
