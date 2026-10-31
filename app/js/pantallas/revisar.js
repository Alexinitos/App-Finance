// B-013 / B-014: una tarjeta por movimiento; propuesta, alternativas y "Recordar para".
import * as db from '../db.js';
import { categorias, confirmar, preguntarSiempre } from '../clasificador.js';
import { h, poner, refrescar, icono, euros, nombreDia, mapaCategorias, avisar, elegirCategoria } from '../ui.js';

const MOTIVO = {
  regla: 'Tienes una regla para este comercio', concepto: 'Por el tipo de movimiento del banco', traspaso: 'Transferencia entre tus cuentas',
  biblioteca: 'Está en tu biblioteca del Excel', historial: 'Así lo categorizaste otras veces', comun: 'Comercio conocido',
  parecido: 'Se parece a un comercio que ya categorizaste', pista: 'Por palabras del concepto o del nombre', preguntar: 'Pediste que te preguntara siempre',
};

// Detalles del movimiento: datos del banco, motivo de la propuesta y movimientos parecidos.
function detalles(m, todos, mapa) {
  const otros = todos.filter((x) => x.id !== m.id && x.comercio === m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio || ''))
    .sort((a, b) => (b.fecha > a.fecha ? 1 : -1));
  const media = otros.length ? Math.round(otros.reduce((s, x) => s + Math.abs(x.importe), 0) / otros.length) : null;
  const dato = (k, v) => (v ? h('div', { class: 'dato' }, h('span', { class: 'sec' }, k), h('span', {}, v)) : null);
  return h('details', { class: 'tarjeta detalles' }, h('summary', {}, 'Mostrar detalles'),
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

export async function pintar(raiz, [idUnico] = []) {
  const cats = await categorias();
  const mapa = mapaCategorias(cats);
  const visibles = cats.filter((c) => !c.oculta);

  // Cola: comercios más repetidos primero (enseñar uno categoriza muchos), luego los más recientes.
  async function cola() {
    if (idUnico) return [await db.obtener('movimientos', decodeURIComponent(idUnico))].filter(Boolean);
    const pend = (await db.todos('movimientos')).filter((m) => !m.categoria);
    const freq = new Map();
    // Bizum y transferencias no se agrupan: cada uno es distinto.
    const grupo = (m) => (/^(BIZUM|TRANSFERENCIA)/.test(m.comercio) ? m.id : m.comercio);
    for (const m of pend) freq.set(grupo(m), (freq.get(grupo(m)) || 0) + 1);
    return pend.sort((a, b) => (freq.get(grupo(b)) - freq.get(grupo(a))) || (b.fecha > a.fecha ? 1 : -1));
  }

  // Categorías más usadas, para las alternativas rápidas.
  const usos = new Map();
  for (const m of await db.todos('movimientos')) if (m.categoria) usos.set(m.categoria, (usos.get(m.categoria) || 0) + 1);

  const todosMovs = await db.todos('movimientos');
  let lista = await cola();
  const total = lista.length;
  let hechos = 0;
  const zona = h('div', { class: 'zona' });
  const progreso = h('span', { class: 'sec cuenta' });
  const barra = h('div', { class: 'progreso' }, h('div'));

  function siguiente() {
    if (!lista.length) {
      poner(zona, h('div', { class: 'vacio' }, h('div', { class: 'icono grande-ok' }, icono('m5 12.5 4.5 4.5L19 7.5')), h('p', {}, idUnico ? 'Guardado' : 'Todo revisado')),
        h('a', { class: 'boton', href: idUnico ? '#/movimientos' : '#/inicio' }, 'Hecho'));
      progreso.textContent = '';
      barra.hidden = true;
      return;
    }
    const m = lista[0];
    if (!idUnico) {
      progreso.textContent = `${hechos + 1} de ${total}`;
      barra.firstChild.style.width = Math.round((hechos / Math.max(total, 1)) * 100) + '%';
    } else barra.hidden = true;
    let elegida = m.categoria || m.sugerencia || null;
    const puedeRecordar = m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio);
    const repetidos = puedeRecordar ? lista.filter((x) => x.comercio === m.comercio).length : 0;

    const titulo = h('h2', { class: 'cat-elegida' });
    const nivel = h('span', { class: 'nivel' });
    function pintarElegida() {
      const c = mapa.get(elegida);
      const ic = h('span', { class: 'icono' }, icono(c ? c.icono : 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01'));
      if (c) { ic.style.background = c.fondo; ic.style.color = c.tinta; }
      poner(titulo, ic, h('span', {}, c ? c.nombre : 'Elige categoría'));
      const conf = elegida && elegida === m.sugerencia ? CONFIANZA[m.confianza] : null;
      nivel.textContent = conf ? conf[0] : '';
      nivel.dataset.tono = conf ? conf[1] : '';
      chips.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === elegida)));
      ok.disabled = !elegida;
    }
    const alternativas = [...new Set([m.sugerencia, ...[...usos.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]), 'supermercado', 'restaurante', 'bar', 'otros'])]
      .filter((id) => id && mapa.has(id) && (id === m.sugerencia || mapa.get(id).tipo !== 'traspaso')).slice(0, 6);
    const chips = alternativas.map((id) => h('button', { type: 'button', class: 'chip', 'data-id': id,
      onclick: () => { elegida = id; pintarElegida(); } }, mapa.get(id).nombre));
    const selector = h('button', { type: 'button', class: 'chip otra', 'aria-label': 'Otra categoría', onclick: async () => {
      const id = await elegirCategoria(visibles, elegida, { titulo: 'Elige categoría' });
      if (id) { elegida = id; pintarElegida(); }
    } }, 'Otra…');
    const recordar = h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: puedeRecordar, 'aria-label': `Recordar para ${m.nombre}` });
    const ok = h('button', { type: 'button', class: 'boton', onclick: async () => {
      ok.disabled = true;
      const r = await confirmar(m, elegida, puedeRecordar && recordar.checked);
      const nombreCat = mapa.get(elegida)?.nombre;
      avisar(r.n ? `Guardado en ${nombreCat} · ${r.n} más actualizados` : `Guardado en ${nombreCat}`, { accion: 'Deshacer', alPulsar: async () => { await r.deshacer(); refrescar(); } });
      hechos++;
      lista = idUnico ? [] : await cola();
      siguiente();
    } }, 'Confirmar');

    poner(zona,
      h('section', { class: 'tarjeta movimiento' },
        h('span', { class: 'sec' }, nombreDia(m.fecha)),
        h('h1', { class: 'comercio' }, m.nombre),
        h('span', { class: 'bruto' }, m.descripcion || m.concepto),
        h('span', { class: 'importe' + (m.importe > 0 ? ' ingreso' : '') }, m.importe < 0 ? euros(-m.importe) : euros(m.importe, { signo: true })),
        repetidos > 1 ? h('span', { class: 'sec' }, `${repetidos} pendientes de este comercio`) : null),
      detalles(m, todosMovs, mapa),
      h('div', { class: 'cabecera-cat' }, titulo, nivel),
      h('div', { class: 'chips' }, chips, selector),
      puedeRecordar ? h('label', { class: 'tarjeta fila interruptor-fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, `Recordar para ${m.nombre}`)), recordar) : null,
      ok,
      puedeRecordar ? h('button', { type: 'button', class: 'enlace', onclick: async () => {
        if (!elegida) return;
        await preguntarSiempre(m, elegida);
        hechos++;
        lista = idUnico ? [] : await cola();
        siguiente();
      } }, 'Preguntar siempre por este comercio') : null,
      idUnico ? null : h('button', { type: 'button', class: 'enlace', onclick: () => { lista.push(lista.shift()); hechos++; if (hechos >= total) lista = []; siguiente(); } }, 'Saltar'),
    );
    pintarElegida();
  }

  poner(raiz,
    h('div', { class: 'cabecera' }, h('a', { class: 'enlace', href: idUnico ? '#/movimientos' : '#/inicio' }, '‹ Volver'), progreso),
    barra, zona);
  siguiente();
}
