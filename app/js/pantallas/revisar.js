// B-013 / B-014 / v0.8: revisar por grupos de movimientos iguales; propuesta, alternativas y "Recordar para".
import * as db from '../db.js';
import { categorias, confirmarGrupo, preguntarSiempre, categoriasRecientes, enlazarDevolucion, guardarSeparacion } from '../clasificador.js';
import { sugerirDevolucion } from '../compartidos.js';
import { h, poner, refrescar, icono, euros, nombreDia, mapaCategorias, avisar, elegirCategoria, leerEuros, segmentado } from '../ui.js';
import { NOMBRES_BANCO } from '../bancos.js';
import { crearSubcategoria } from '../editorCategorias.js';
import { animar, despedir, TIEMPOS } from '../motion.js';
import { hito } from '../vida.js';

const MOTIVO = {
  regla: 'Tienes una regla para este comercio', concepto: 'Por el tipo de movimiento del banco', traspaso: 'Transferencia entre tus cuentas',
  biblioteca: 'Está en tu biblioteca del Excel', historial: 'Así lo categorizaste otras veces', comun: 'Comercio conocido',
  parecido: 'Se parece a un comercio que ya categorizaste', pista: 'Por palabras del concepto o del nombre', preguntar: 'Pediste que te preguntara siempre',
};

// Detalles del movimiento: datos del banco, motivo de la propuesta y movimientos parecidos.
function detalles(m, todos, mapa, grupo = [m]) {
  const otros = todos.filter((x) => x.id !== m.id && x.comercio === m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio || ''))
    .sort((a, b) => (b.fecha > a.fecha ? 1 : -1));
  const media = otros.length ? Math.round(otros.reduce((s, x) => s + Math.abs(x.importe), 0) / otros.length) : null;
  const dato = (k, v) => (v ? h('div', { class: 'dato' }, h('span', { class: 'sec' }, k), h('span', {}, v)) : null);
  return h('details', { class: 'tarjeta detalles' }, h('summary', {}, 'Mostrar detalles'),
    grupo.length > 1 ? h('div', { class: 'otros' }, h('span', { class: 'sec' }, 'En este grupo'), grupo.map((x) => h('div', { class: 'linea' },
      h('span', {}, nombreDia(x.fecha)), h('span', {}, euros(Math.abs(x.importe)))))) : null,
    dato('Tipo en el banco', m.concepto),
    dato('Texto completo', m.descripcion),
    dato('Fecha valor', m.fechaValor && m.fechaValor !== m.fecha ? nombreDia(m.fechaValor) : null),
    dato('Referencia', m.referencia && m.referencia !== '0' ? m.referencia : null),
    dato('Saldo después', Number.isInteger(m.saldo) ? euros(m.saldo) : null),
    dato('Propuesta', m.sugerencia || m.categoria ? `${MOTIVO[m.motivo] || 'Sin motivo'}${m.confianza ? ' · ' + CONFIANZA[m.confianza][0].toLowerCase() : ''}` : 'Sin pistas: es la primera vez'),
    otros.length ? dato('Otras veces', `${otros.length} · media ${euros(media)}`) : null,
    otros.length ? h('div', { class: 'otros' }, otros.slice(0, 4).map((x) => h('div', { class: 'linea' },
      h('span', {}, `${nombreDia(x.fecha)} · ${euros(Math.abs(x.importe))}`), h('span', { class: 'sec' }, mapa.get(x.categoria)?.nombre || (x.sugerencia ? `¿${mapa.get(x.sugerencia)?.nombre}?` : 'Por revisar'))))) : null);
}

const CONFIANZA = { alta: ['Casi seguro', 'verde'], media: ['Probable', 'azul'], baja: ['Dudoso', 'naranja'] };


// B-064: deslizar la tarjeta. Derecha confirma, izquierda salta. Se ignora el borde izquierdo (gestos del sistema).
function deslizable(el, { derecha, izquierda, puedeDerecha }) {
  if (!el) return;
  el.classList.add('deslizable');
  const pista = h('span', { class: 'pista-desliz', 'aria-hidden': 'true' });
  el.append(pista);
  let x0 = null, y0 = 0, dx = 0, id = null, horizontal = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || e.clientX < 24) return;
    x0 = e.clientX; y0 = e.clientY; dx = 0; id = e.pointerId; horizontal = null;
  });
  el.addEventListener('pointermove', (e) => {
    if (x0 === null || e.pointerId !== id) return;
    dx = e.clientX - x0;
    if (horizontal === null && Math.abs(dx) + Math.abs(e.clientY - y0) > 8) {
      horizontal = Math.abs(dx) > Math.abs(e.clientY - y0);
      if (horizontal) { try { el.setPointerCapture(id); } catch { /* eventos sintéticos */ } } else { x0 = null; return; }
    }
    if (!horizontal) return;
    el.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`;
    const dcha = dx > 0;
    pista.textContent = dcha ? (puedeDerecha() ? 'Confirmar' : 'Elige categoría') : 'Saltar';
    pista.dataset.lado = dcha ? 'dcha' : 'izq';
    pista.style.opacity = String(Math.min(1, Math.abs(dx) / (el.offsetWidth * 0.3)));
  });
  const soltar = () => {
    if (x0 === null) return;
    const umbral = el.offsetWidth * 0.3;
    x0 = null;
    if (horizontal && dx > umbral && puedeDerecha()) { el.style.transform = 'translateX(120%)'; setTimeout(derecha, 120); }
    else if (horizontal && dx < -umbral) { el.style.transform = 'translateX(-120%)'; setTimeout(izquierda, 120); }
    else { el.style.transform = ''; pista.style.opacity = '0'; }
  };
  el.addEventListener('pointerup', soltar);
  el.addEventListener('pointercancel', soltar);
}

// Movimientos iguales: mismo comercio; Bizum y transferencias, mismo texto exacto.
export function claveGrupo(m) {
  if (m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio)) return 'c:' + m.comercio;
  return 't:' + String(m.descripcion || m.concepto || m.id).toUpperCase().replace(/\s+/g, ' ').trim() + '|' + Math.sign(m.importe);
}

export function agrupar(pendientes) {
  const grupos = new Map();
  for (const m of pendientes) {
    const k = claveGrupo(m);
    if (!grupos.has(k)) grupos.set(k, { clave: k, movs: [] });
    grupos.get(k).movs.push(m);
  }
  for (const g of grupos.values()) {
    g.movs.sort((a, b) => (b.fecha > a.fecha ? 1 : -1));
    const sug = new Map();
    for (const m of g.movs) if (m.sugerencia) sug.set(m.sugerencia, (sug.get(m.sugerencia) || 0) + 1);
    g.sugerencia = [...sug.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    g.confianza = g.movs.find((m) => m.sugerencia === g.sugerencia)?.confianza || null;
    g.total = g.movs.reduce((s, m) => s + m.importe, 0);
    // B-088: probabilidad media de cada categoría en el grupo.
    const pr = new Map();
    for (const m of g.movs) for (const [c, p] of m.probs || []) pr.set(c, (pr.get(c) || 0) + p / g.movs.length);
    g.probs = [...pr.entries()].sort((a, b) => b[1] - a[1]);
  }
  // Los grupos más grandes primero: una respuesta categoriza más movimientos.
  return [...grupos.values()].sort((a, b) => b.movs.length - a.movs.length || (b.movs[0].fecha > a.movs[0].fecha ? 1 : -1));
}

export async function pintar(raiz, [idUnico] = []) {
  const cats = await categorias();
  const mapa = mapaCategorias(cats);
  const visibles = cats.filter((c) => !c.oculta);
  let todosMovs = await db.todos('movimientos');
  const recientes = await categoriasRecientes();

  async function cargarCola() {
    if (idUnico) {
      const m = await db.obtener('movimientos', decodeURIComponent(idUnico));
      return m ? [{ clave: 'u', movs: [m], sugerencia: m.categoria || m.sugerencia, confianza: m.confianza, total: m.importe, probs: m.probs || [] }] : [];
    }
    return agrupar(todosMovs.filter((m) => !m.categoria));
  }

  const usos = new Map();
  for (const m of todosMovs) if (m.categoria) usos.set(m.categoria, (usos.get(m.categoria) || 0) + 1);

  let cola = await cargarCola();
  let hechos = 0;
  const zona = h('div', { class: 'zona' });
  const progreso = h('span', { class: 'sec cuenta' });
  const barra = h('div', { class: 'progreso' }, h('div'));
  let teclas = null;

  // Tras guardar en segundo plano: quita lo que ya no está pendiente y añade lo nuevo, respetando el orden actual.
  async function sincronizar() {
    todosMovs = await db.todos('movimientos');
    const nuevos = await cargarCola();
    const porClave = new Map(nuevos.map((g) => [g.clave, g]));
    const orden = cola.map((g) => porClave.get(g.clave)).filter(Boolean);
    const vistos = new Set(orden.map((g) => g.clave));
    cola = orden.concat(nuevos.filter((g) => !vistos.has(g.clave)));
  }

  function siguiente() {
    if (teclas) document.removeEventListener('keydown', teclas);
    // B-154: la tarjeta que se va (si no se ha ido ya deslizando) sale; la de detrás sube con resorte.
    const vieja = zona.querySelector('.pila .movimiento:not(.detras)');
    const salir = vieja && !vieja.style.transform ? vieja.cloneNode(true) : null;
    const habiaPila = !!vieja;
    if (!cola.length) {
      const ok = h('div', { class: 'icono grande-ok' }, icono('m5 12.5 4.5 4.5L19 7.5'));
      poner(zona, h('div', { class: 'vacio' }, ok, h('p', {}, idUnico ? 'Guardado' : 'Todo revisado')),
        h('a', { class: 'boton', href: idUnico ? '#/movimientos' : '#/inicio' }, 'Hecho'));
      // B-161: la primera vez del mes que queda todo revisado, el ✓ se dibuja con su halo.
      if (!idUnico && hechos > 0) requestAnimationFrame(() => hito('todo-revisado:' + new Date().toISOString().slice(0, 7), 'Todo revisado', ok));
      progreso.textContent = '';
      barra.hidden = true;
      return;
    }
    const g = cola[0];
    const m = g.movs[0];
    if (!idUnico) {
      progreso.textContent = `${hechos + 1} de ${hechos + cola.length}`;
      barra.firstChild.style.width = Math.round((hechos / Math.max(hechos + cola.length, 1)) * 100) + '%';
    } else barra.hidden = true;
    let elegida = idUnico ? (m.categoria || m.sugerencia || null) : g.sugerencia;
    const puedeRecordar = m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio);

    const nivel = h('span', { class: 'nivel' });
    let pintada = false;
    let previa = null;
    const etiquetaCat = h('span', { class: 'cat-puesta', hidden: true });
    function pintarElegida() {
      // B-156: al cambiar de categoría, el icono de la tarjeta se llena de su color (resorte) y aparece la etiqueta.
      if (pintada && elegida && elegida !== previa) {
        const c = mapa.get(elegida);
        if (c) {
          icTarjeta.style.background = c.fondo; icTarjeta.style.color = c.tinta;
          poner(icTarjeta, icono(c.icono));
          animar(icTarjeta.firstChild, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { d: TIEMPOS.normal, e: 'resorte' });
          etiquetaCat.textContent = c.nombre; etiquetaCat.style.background = c.fondo; etiquetaCat.style.color = c.tinta; etiquetaCat.hidden = false;
          animar(etiquetaCat, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], { d: TIEMPOS.normal, e: 'resorte' });
        }
      }
      previa = elegida;
      const conf = elegida && elegida === g.sugerencia ? CONFIANZA[g.confianza] : null;
      nivel.textContent = conf ? conf[0] : '';
      nivel.dataset.tono = conf ? conf[1] : '';
      chips.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === elegida)));
      if (elegida && !chips.some((b) => b.dataset.id === elegida)) extra.replaceChildren(barraCat(elegida, -1)); else extra.replaceChildren();
      ok.textContent = (g.movs.length > 1 ? `Confirmar ${g.movs.length}` : 'Confirmar');
      ok.disabled = !elegida;
    }
    // B-088 / B-094: categorías por probabilidad, como barras con icono y %; luego las más usadas.
    const pct = new Map((g.probs || []).filter(([, p]) => p >= 0.03).map(([c, p]) => [c, Math.round(p * 100)]));
    const alternativas = [...new Set([g.sugerencia, ...pct.keys(), ...[...usos.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]), 'supermercado', 'restaurante', 'bar', 'otros'])]
      .filter((id) => id && mapa.has(id) && (id === g.sugerencia || pct.has(id) || mapa.get(id).tipo !== 'traspaso'))
      .sort((a, b) => (pct.get(b) ?? -1) - (pct.get(a) ?? -1)).slice(0, 5);
    function barraCat(id, i) {
      const c = mapa.get(id);
      const ic = h('span', { class: 'icono pequeno-m' }, icono(c.icono));
      ic.style.background = c.fondo; ic.style.color = c.tinta;
      const relleno = h('span', { class: 'relleno-barra' });
      relleno.style.width = (pct.get(id) ?? 0) + '%';
      return h('button', { type: 'button', class: 'op-barra', 'data-id': id, title: i >= 0 ? `Tecla ${i + 1}` : null, 'aria-pressed': String(id === elegida),
        onclick: () => { elegida = id; pintarElegida(); } },
        relleno, ic, h('span', { class: 'nom' }, c.nombre), pct.has(id) ? h('span', { class: 'pct' }, `${pct.get(id)} %`) : null);
    }
    const chips = alternativas.map(barraCat);
    const extra = h('div', { class: 'opciones-extra' });
    const otra = async () => {
      const id = await elegirCategoria(visibles, elegida, { titulo: 'Otra categoría', recientes, probables: [...pct.entries()],
        alCrear: async (nombre) => { const nuevo = await crearSubcategoria(nombre); if (nuevo) { const c = (await categorias()).find((x) => x.id === nuevo); mapa.set(nuevo, c); visibles.push(c); } return nuevo; } });
      if (id) { elegida = id; pintarElegida(); }
    };
    // B-134: «Otra categoría» como una opción más (busca o crea una nueva).
    const selector = h('button', { type: 'button', class: 'op-otra', 'aria-label': 'Otra categoría', onclick: otra },
      icono('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4'), h('span', {}, 'Otra categoría'), icono('M9.5 6 15.5 12l-6 6'));
    // B-125: dieta de empresa (solo gastos). Sale marcada si con esta cuenta y comercio sueles marcarla.
    const esGasto = g.movs.every((x) => x.importe < 0);
    let dieta = g.movs.some((x) => x.dieta) || g.movs.some((x) => x.dietaSugerida);
    const interruptorDieta = h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: dieta, 'aria-label': 'Dietas empresa', onchange: (e) => { dieta = e.target.checked; } });
    // B-127: recordar siempre, solo con esta tarjeta o no.
    let recordarComo = puedeRecordar ? 'siempre' : 'no';
    const botonSeparar = h('button', { type: 'button', class: 'pildora con-icono', onclick: () => separar(g, elegida) }, icono('M6 4v5a3 3 0 0 0 3 3h6a3 3 0 0 1 3 3v5M6 20v-4M18 4v4'), 'Separar');
    const segRecordar = puedeRecordar ? segmentado([['siempre', 'Siempre'], ...(m.banco ? [['cuenta', 'Esta tarjeta']] : []), ['no', 'No']], recordarComo, (v) => { recordarComo = v; }, { etiqueta: 'Recordar', claro: true }) : null;

    // Aceptar: pasa al siguiente al momento y guarda en segundo plano.
    async function aceptar() {
      if (!elegida) return;
      const cat = elegida;
      usos.set(cat, (usos.get(cat) || 0) + g.movs.length);
      cola.shift();
      hechos++;
      siguiente();
      const r = await confirmarGrupo(g.movs, cat, puedeRecordar && recordarComo !== 'no' ? recordarComo : false, { dieta: esGasto ? dieta : undefined });
      const n = g.movs.length;
      avisar(`${n > 1 ? n + ' movimientos' : 'Guardado'} en ${mapa.get(cat)?.nombre}${r.n ? ` · ${r.n} más` : ''}`, { accion: 'Deshacer', alPulsar: async () => { await r.deshacer(); refrescar(); } });
      if (!idUnico) { await sincronizar(); if (cola[0] !== undefined && zona.dataset.clave !== cola[0].clave) siguiente(); else actualizarProgreso(); }
    }
    // Saltar: al final de la cola.
    function saltar() {
      cola.push(cola.shift());
      siguiente();
    }
    // B-086: un Bizum o transferencia recibida que encaja con un gasto reciente.
    const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
    const dev = g.movs.length === 1 ? sugerirDevolucion(m, todosMovs, tipos) : null;
    const tarjetaDev = dev ? h('section', { class: 'tarjeta sugerencia-dev', id: 'sugerencia-dev' },
      h('span', {}, `¿Te devuelven parte de ${dev.gasto.nombre}?`),
      h('span', { class: 'sec' }, `${euros(-dev.gasto.importe)} · ${nombreDia(dev.gasto.fecha)}${dev.personas > 1 ? ` · entre ${dev.personas}` : ''}`),
      h('div', { class: 'acciones' },
        h('button', { type: 'button', class: 'boton', onclick: async () => {
          cola.shift(); hechos++; siguiente();
          await enlazarDevolucion(m, dev);
          avisar(`Enlazado con ${dev.gasto.nombre}`);
          if (!idUnico) await sincronizar();
        } }, dev.personas > 1 ? `Sí, entre ${dev.personas}` : 'Sí'),
        h('button', { type: 'button', class: 'boton secundario', onclick: (e) => e.target.closest('section').remove() }, 'No'))) : null;
    const ok = h('button', { type: 'button', class: 'boton', onclick: aceptar }, g.movs.length > 1 ? `Confirmar ${g.movs.length}` : 'Confirmar');

    teclas = (e) => {
      if (e.target.closest('input, textarea, select') || document.querySelector('.fondo-hoja')) return;
      if (/^[1-5]$/.test(e.key) && chips[Number(e.key) - 1]) { chips[Number(e.key) - 1].click(); e.preventDefault(); }
      else if (e.key === 'Enter') { aceptar(); e.preventDefault(); }
      else if ((e.key === 's' || e.key === 'ArrowRight') && !idUnico) { saltar(); e.preventDefault(); }
      else if (e.key === 'o') { otra(); e.preventDefault(); }
      else if (e.key === 'd' && esGasto) { interruptorDieta.click(); e.preventDefault(); }
    };
    document.addEventListener('keydown', teclas);

    zona.dataset.clave = g.clave;
    const sug = mapa.get(g.sugerencia);
    const icTarjeta = h('span', { class: 'icono grande-cat' }, icono(sug ? sug.icono : 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01'));
    if (sug) { icTarjeta.style.background = sug.fondo; icTarjeta.style.color = sug.tinta; }
    // B-154: la siguiente tarjeta asoma detrás (con su comercio).
    const prox = cola[1]?.movs[0];
    const detras = prox ? h('section', { class: 'tarjeta movimiento detras', 'aria-hidden': 'true' },
      h('div', { class: 'cab-mov' }, h('span', { class: 'icono grande-cat' }), h('div', { class: 'txt' }, h('b', { class: 'comercio-detras' }, prox.nombre)))) : null;
    poner(zona,
      h('div', { class: 'pila' + (prox ? ' con-detras' : '') },
        h('section', { class: 'tarjeta movimiento' },
          h('div', { class: 'cab-mov' }, icTarjeta,
            h('div', { class: 'txt' },
              h('span', { class: 'sec' }, g.movs.length > 1 ? `${g.movs.length} cargos · ${g.movs[g.movs.length - 1].fecha === m.fecha ? nombreDia(m.fecha) : `del ${nombreDia(g.movs[g.movs.length - 1].fecha)} al ${nombreDia(m.fecha)}`}` : nombreDia(m.fecha)),
              h('h1', { class: 'comercio' }, m.nombre),
              m.banco ? h('span', { class: 'cuenta-chip' }, NOMBRES_BANCO[m.banco] || m.banco) : null, etiquetaCat)),
          h('span', { class: 'bruto' }, m.descripcion || m.concepto),
          // Un movimiento: su importe en grande. Varios: cada cargo con su fecha, sin sumar (problema reportado en la v2.0.0).
          g.movs.length === 1
            ? h('span', { class: 'importe' + (m.importe > 0 ? ' ingreso' : '') }, m.importe < 0 ? euros(-m.importe) : euros(m.importe, { signo: true }))
            : h('div', { class: 'cargos' }, g.movs.slice(0, 6).map((x) => h('div', { class: 'linea' },
                h('span', { class: 'sec' }, nombreDia(x.fecha)),
                h('span', { class: 'cargo' + (x.importe > 0 ? ' ingreso' : '') }, x.importe < 0 ? euros(-x.importe) : euros(x.importe, { signo: true })))),
              g.movs.length > 6 ? h('span', { class: 'sec' }, `y ${g.movs.length - 6} más`) : null)), detras),
      tarjetaDev,
      h('div', { class: 'cabecera-cat' }, h('span', { class: 'pregunta' }, '¿Qué categoría es?', nivel), h('div', { class: 'pildoras' }, botonSeparar)),
      h('div', { class: 'opciones-cat' }, chips, extra, selector),
      esGasto ? h('label', { class: 'dieta-fila' }, icono('M4 8h16v11H4zM9 8V5h6v3'), h('span', {}, 'Dietas empresa'), interruptorDieta) : null,
      segRecordar ? h('div', { class: 'linea-txt recordar-seg' }, h('span', { class: 'rot' }, 'Recordar'), segRecordar) : null,
      h('div', { class: 'botones-revisar' },
        idUnico ? null : h('button', { type: 'button', class: 'boton secundario', onclick: saltar }, 'Saltar'),
        ok),
      detalles(m, todosMovs, mapa, g.movs),
      puedeRecordar ? h('button', { type: 'button', class: 'enlace', onclick: async () => {
        if (!elegida) return;
        const cat = elegida;
        cola.shift(); hechos++; siguiente();
        for (const x of g.movs) await preguntarSiempre(x, cat);
        if (!idUnico) await sincronizar();
      } }, 'Preguntar siempre por este comercio') : null,
      matchMedia('(min-width: 1024px)').matches ? h('p', { class: 'pie' }, 'Teclas: 1–5 categoría · O otra · Intro confirmar · S saltar') : null,
    );
    pintarElegida();
    pintada = true;
    const arriba = zona.querySelector('.pila .movimiento:not(.detras)');
    if (!idUnico) deslizable(arriba, { derecha: aceptar, izquierda: saltar, puedeDerecha: () => !!elegida });
    if (habiaPila) {
      animar(arriba, [{ transform: 'translateY(12px) scale(.93)', opacity: 0.75 }, { transform: 'none', opacity: 1 }], { d: TIEMPOS.normal, e: 'resorte', relleno: 'none' });
      if (detras) animar(detras, [{ opacity: 0 }, { opacity: 0.75 }], { d: TIEMPOS.normal, w: 80, relleno: 'none' });
      if (salir) {
        salir.classList.add('saliente');
        salir.setAttribute('aria-hidden', 'true');
        for (const e of salir.querySelectorAll('[id]')) e.removeAttribute('id');
        for (const e of salir.querySelectorAll('.comercio')) e.className = 'comercio-detras';
        zona.querySelector('.pila').append(salir);
        despedir(salir, { dx: 90, dy: 0 })?.finished.then(() => salir.remove(), () => salir.remove());
      }
    }
  }

  // B-095: separar. En un grupo, cada cargo con su categoría; en un cargo, partes con importe.
  function separar(g, base) {
    if (teclas) document.removeEventListener('keydown', teclas);
    let modo = g.movs.length > 1 ? 'cargo' : 'partes';
    const porCargo = new Map(g.movs.map((x) => [x.id, base || null]));
    let cargoPartes = g.movs[0];
    let partes = [{ categoria: base || null, importe: Math.abs(cargoPartes.importe) }, { categoria: null, importe: 0 }];
    const botonCat = (id, alElegir, etiqueta) => {
      const c = mapa.get(id);
      const ic = h('span', { class: 'icono pequeno-m' }, icono(c ? c.icono : 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01'));
      if (c) { ic.style.background = c.fondo; ic.style.color = c.tinta; }
      return h('button', { type: 'button', class: 'pildora-cat', 'aria-label': etiqueta, onclick: async () => {
        const nueva = await elegirCategoria(visibles, id, { titulo: 'Elige categoría', recientes, probables: [...((g.probs || []).filter(([, p]) => p >= 0.03).map(([k, p]) => [k, Math.round(p * 100)]))] });
        if (nueva) { alElegir(nueva); pintarSep(); }
      } }, ic, h('span', {}, c ? c.nombre : 'Elegir'));
    };
    function pintarSep() {
      const tabs = g.movs.length > 1 ? h('div', { class: 'segmentos', role: 'tablist', 'aria-label': 'Cómo separar' },
        [['cargo', 'Cada cargo'], ['partes', 'Un cargo en partes']].map(([k, t]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(modo === k), 'aria-pressed': String(modo === k), onclick: () => { modo = k; pintarSep(); } }, t))) : null;
      let cuerpo, valido, guardar;
      if (modo === 'cargo') {
        cuerpo = h('div', { class: 'lista' }, g.movs.map((x, i) => h('div', { class: 'fila' },
          h('span', { class: 'txt' }, h('span', { class: 'nom' }, euros(Math.abs(x.importe))), h('span', { class: 'sub' }, nombreDia(x.fecha))),
          botonCat(porCargo.get(x.id), (c) => porCargo.set(x.id, c), `Categoría del cargo ${i + 1}`))));
        valido = [...porCargo.values()].every(Boolean);
        guardar = () => g.movs.map((x) => ({ m: x, categoria: porCargo.get(x.id) }));
      } else {
        const total = Math.abs(cargoPartes.importe);
        const suma = partes.reduce((s, p) => s + p.importe, 0);
        const resto = total - suma;
        cuerpo = h('div', { class: 'tarjeta partes-sep' },
          g.movs.length > 1 ? h('div', { class: 'pildoras' }, g.movs.map((x) => h('button', { type: 'button', class: 'pildora', 'aria-pressed': String(x.id === cargoPartes.id),
            onclick: () => { cargoPartes = x; partes = [{ categoria: base || null, importe: Math.abs(x.importe) }, { categoria: null, importe: 0 }]; pintarSep(); } }, `${nombreDia(x.fecha)} · ${euros(Math.abs(x.importe))}`))) : h('span', { class: 'sec' }, `${nombreDia(cargoPartes.fecha)} · ${euros(total)}`),
          partes.map((p, i) => h('div', { class: 'parte-sep' },
            botonCat(p.categoria, (c) => { p.categoria = c; }, `Categoría de la parte ${i + 1}`),
            h('label', { class: 'campo-euros' }, h('input', { type: 'text', inputmode: 'decimal', value: p.importe ? (p.importe / 100).toFixed(2).replace('.', ',') : '', 'aria-label': `Importe de la parte ${i + 1}`,
              onchange: (e) => { p.importe = leerEuros(e.target.value) || 0; pintarSep(); } }), h('span', {}, '€')),
            partes.length > 2 ? h('button', { type: 'button', class: 'boton-icono', 'aria-label': `Quitar parte ${i + 1}`, onclick: () => { partes.splice(i, 1); pintarSep(); } }, icono('M6 6l12 12M18 6 6 18')) : null)),
          h('button', { type: 'button', class: 'boton secundario', onclick: () => { partes.push({ categoria: null, importe: Math.max(0, resto) }); pintarSep(); } }, '+ Añadir parte'),
          h('div', { class: 'linea' }, h('span', { class: 'sec' }, 'Queda por repartir'), h('b', { id: 'queda', class: resto === 0 ? 'ingreso' : 'naranja' }, euros(resto))));
        valido = resto === 0 && partes.every((p) => p.categoria && p.importe > 0) && partes.length >= 2;
        const signo = Math.sign(cargoPartes.importe) || -1;
        guardar = () => {
          const resto2 = g.movs.filter((x) => x.id !== cargoPartes.id);
          const cambios = [{ m: cargoPartes, partes: partes.map((p) => ({ categoria: p.categoria, importe: signo * p.importe })) }];
          // El resto de cargos del grupo se quedan con la categoría elegida antes de separar (si la había).
          if (base) for (const x of resto2) cambios.push({ m: x, categoria: base });
          return cambios;
        };
      }
      poner(zona,
        h('div', { class: 'cabecera' }, h('button', { type: 'button', class: 'enlace', onclick: () => siguiente() }, '‹ Volver'), h('b', {}, 'Separar'), h('span')),
        h('section', { class: 'tarjeta fila resumen-sep' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, g.movs[0].nombre),
          h('span', { class: 'sub' }, g.movs.length > 1 ? `${g.movs.length} cargos` : nombreDia(g.movs[0].fecha))),
          h('b', {}, euros(Math.abs(g.movs.reduce((s, x) => s + x.importe, 0))))),
        tabs, cuerpo,
        h('button', { type: 'button', class: 'boton', disabled: !valido, onclick: async () => {
          const cambios = guardar();
          cola.shift(); hechos++; siguiente();
          const r = await guardarSeparacion(cambios);
          avisar('Separado', { accion: 'Deshacer', alPulsar: async () => { await r.deshacer(); refrescar(); } });
          if (!idUnico) await sincronizar();
        } }, 'Guardar y seguir'));
    }
    pintarSep();
  }

  function actualizarProgreso() {
    if (idUnico || !cola.length) return;
    progreso.textContent = `${hechos + 1} de ${hechos + cola.length}`;
  }

  // Al salir de la pantalla se quitan los atajos de teclado.
  window.addEventListener('hashchange', () => { if (teclas) document.removeEventListener('keydown', teclas); }, { once: true });

  poner(raiz,
    h('div', { class: 'cabecera' }, h('a', { class: 'enlace', href: idUnico ? '#/movimientos' : '#/inicio' }, '‹ Volver'), progreso),
    barra, zona);
  siguiente();
}
