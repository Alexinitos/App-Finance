// Detalle de un movimiento: categoría, etiquetas (B-020), reembolso (B-021) y división (B-022).
import * as db from '../db.js';
import { categorias, enlazarDevolucion } from '../clasificador.js';
import { miParte, teDeben, sugerirDevolucion } from '../compartidos.js';
import { h, refrescar, poner, icono, euros, nombreDia, mapaCategorias, leerEuros, avisar, segmentado, MESES_LARGOS, abrirHoja } from '../ui.js';
import { dietasPendientes, mesRelativo } from '../calculos.js';
import { NOMBRES_BANCO } from '../bancos.js';
import * as adj from '../adjuntos.js';
import { entregar } from '../copia.js';

export async function pintar(raiz, [idParam] = []) {
  const id = decodeURIComponent(idParam || '');
  const m = await db.obtener('movimientos', id);
  if (!m) return poner(raiz, h('a', { class: 'enlace', href: '#/movimientos' }, '‹ Movimientos'), h('p', { class: 'vacio' }, 'No encontrado'));
  const cats = await categorias();
  const mapa = mapaCategorias(cats);
  const visibles = cats.filter((c) => !c.oculta);
  const guardar = async (cambios) => { await db.guardar('movimientos', { ...m, ...cambios }); refrescar(); };

  const cat = mapa.get(m.categoria);
  const ic = h('span', { class: 'icono' }, icono(cat ? cat.icono : 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01'));
  if (cat) { ic.style.background = cat.fondo; ic.style.color = cat.tinta; }

  // Etiquetas
  const etiquetas = m.etiquetas || [];
  const nuevaEtq = h('input', { type: 'text', class: 'campo', placeholder: 'Añadir etiqueta (viaje, obra…)', 'aria-label': 'Nueva etiqueta',
    onkeydown: (e) => { if (e.key === 'Enter') añadirEtq(); } });
  const añadirEtq = () => {
    const v = nuevaEtq.value.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-');
    if (v && !etiquetas.includes(v)) guardar({ etiquetas: [...etiquetas, v] });
  };

  // Reembolso: solo para ingresos; enlaza con un gasto y toma su categoría.
  let reembolso = null;
  if (m.importe > 0) {
    const desde = new Date(Date.parse(m.fecha) - 90 * 86400000).toISOString().slice(0, 10);
    const gastos = (await db.todos('movimientos')).filter((g) => g.importe < 0 && g.fecha >= desde && g.fecha <= m.fecha && g.categoria && mapa.get(g.categoria)?.tipo === 'gasto')
      .sort((a, b) => (b.fecha > a.fecha ? 1 : -1)).slice(0, 40);
    const vinculado = m.reembolsa ? await db.obtener('movimientos', m.reembolsa) : null;
    const sug = vinculado ? null : sugerirDevolucion(m, await db.todos('movimientos'), new Map(cats.map((c) => [c.id, c.tipo])));
    reembolso = [h('div', { class: 'dia' }, 'Reembolso'),
      h('div', { class: 'tarjeta' },
        vinculado ? h('p', { class: 'ok' }, `Devuelve parte de ${vinculado.nombre} (${euros(-vinculado.importe)}, ${nombreDia(vinculado.fecha)})`) : null,
        sug ? h('div', { class: 'sugerencia-dev' }, h('span', {}, `¿Es la devolución de ${sug.gasto.nombre} (${euros(-sug.gasto.importe)}, ${nombreDia(sug.gasto.fecha)})?`),
          h('button', { type: 'button', class: 'boton', onclick: async () => { await enlazarDevolucion(m, sug); refrescar(); } }, sug.personas > 1 ? `Sí, entre ${sug.personas}` : 'Sí')) : null,
        h('select', { class: 'campo', 'aria-label': 'Reembolso de un gasto', onchange: async (e) => {
          const g = gastos.find((x) => x.id === e.target.value);
          if (!g) return guardar({ reembolsa: null });
          guardar({ reembolsa: g.id, categoria: g.categoria, sugerencia: null, revisado: true, confianza: 'alta', motivo: 'reembolso' });
        } }, h('option', { value: '' }, vinculado ? 'Quitar enlace' : 'Es la devolución de un gasto…'),
          gastos.map((g) => h('option', { value: g.id, selected: g.id === m.reembolsa }, `${nombreDia(g.fecha)} · ${g.nombre} · ${euros(-g.importe)}`))))];
  }

  // B-125: dieta de empresa (gastos) o reembolso de dietas (ingresos).
  let dieta = null;
  if (m.importe < 0) {
    const todosMovs = await db.todos('movimientos');
    const cobrada = todosMovs.find((x) => x.importe > 0 && x.dietas?.includes(m.id));
    dieta = h('section', { class: 't' },
      h('label', { class: 'fila2' }, h('span', { class: 'chip-cat p dieta-ic' }, icono('M4 8h16v11H4zM9 8V5h6v3')),
        h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Dietas empresa')),
        h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: !!m.dieta, 'aria-label': 'Dietas empresa', id: 'interruptor-dieta',
          onchange: (e) => guardar({ dieta: e.target.checked }) })),
      m.dieta ? h('div', { class: 'fila2' }, h('span', { class: 'chip-cat p dieta-ic' }, icono('M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4')),
        h('span', { class: 'txt' }, h('span', { class: 'nom', id: 'estado-dieta' }, cobrada ? 'Cobrada' : 'En camino'),
          h('span', { class: 'sub' }, cobrada ? `Con ${cobrada.nombre} del ${nombreDia(cobrada.fecha)}` : 'Se une al reembolso de la empresa cuando llegue'))) : null);
  } else if (m.importe > 0) {
    const pend = dietasPendientes(await db.todos('movimientos'));
    const lista = pend.lista.filter((d) => d.fecha <= m.fecha);
    if (m.dietas?.length || lista.length) {
      const total = lista.reduce((s, d) => s - d.importe, 0);
      dieta = h('section', { class: 't t-pad' }, m.dietas?.length
        ? [h('p', { class: 'ok sin-margen' }, `Reembolso de ${m.dietas.length === 1 ? '1 dieta' : m.dietas.length + ' dietas'}`),
          h('button', { type: 'button', class: 'enlace', onclick: () => guardar({ dietas: null }) }, 'Quitar enlace')]
        : [h('p', { class: 'sin-margen' }, `Tienes ${euros(total)} en dietas por cobrar.`),
          h('button', { type: 'button', class: 'boton sec-boton', id: 'unir-dietas', onclick: async () => {
            await guardar({ dietas: lista.map((d) => d.id), categoria: m.categoria || 'reembolsos', revisado: true, sugerencia: null });
            avisar('Unido a las dietas', { accion: 'Deshacer', alPulsar: async () => { await db.guardar('movimientos', m); refrescar(); } });
          } }, 'Es el reembolso de las dietas')]);
    }
  }

  // B-128: mes en que cuenta. Para un comercio, «hacerlo siempre» si llega a partir de ese día.
  const mesReal = m.fecha.slice(0, 7);
  const anterior = mesRelativo(mesReal, -1), siguiente = mesRelativo(mesReal, 1);
  const actualMes = m.mesCuenta || mesReal;
  const nombreMes = (x) => MESES_LARGOS[Number(x.slice(5)) - 1];
  const reglasMes = (await db.obtener('ajustes', 'mesSiguiente'))?.valor || [];
  const reglaMes = m.comercio ? reglasMes.find((r) => r.comercio === m.comercio) : null;
  const cuentaEn = h('section', { class: 't' },
    h('div', { class: 'fila2' }, h('span', { class: 'chip-cat p' }, icono('M7 3v3M17 3v3M4 8h16M5 5h14v15H5z')),
      h('span', { class: 'txt' }, h('span', { class: 'nom', id: 'cuenta-en' }, `Cuenta en ${nombreMes(actualMes).toLowerCase()}`),
        actualMes !== mesReal ? h('span', { class: 'sub' }, `Llegó el ${Number(m.fecha.slice(8))} de ${nombreMes(mesReal).toLowerCase()}`) : null)),
    h('div', { class: 't-pad sin-arriba' }, segmentado([[anterior, nombreMes(anterior)], [mesReal, nombreMes(mesReal)], [siguiente, nombreMes(siguiente)]], actualMes,
      (v) => guardar({ mesCuenta: v === mesReal ? null : v, mesCuentaManual: v !== mesReal }), { etiqueta: 'Mes en que cuenta', claro: true })),
    m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio) && actualMes === siguiente ? h('label', { class: 'fila2' },
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, `Hacerlo siempre con ${m.nombre}`), h('span', { class: 'sub' }, `Si llega a partir del día ${Number(m.fecha.slice(8))}, cuenta en el mes siguiente`)),
      h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: !!reglaMes, 'aria-label': 'Hacerlo siempre', onchange: async (e) => {
        const otras = reglasMes.filter((r) => r.comercio !== m.comercio);
        await db.guardar('ajustes', { clave: 'mesSiguiente', valor: e.target.checked ? [...otras, { comercio: m.comercio, desdeDia: Number(m.fecha.slice(8)) }] : otras });
        avisar(e.target.checked ? 'Se hará siempre' : 'Ya no se hará solo');
      } })) : null);

  // B-085: gasto compartido.
  let compartido = null;
  if (m.importe < 0) {
    const todosMovs = await db.todos('movimientos');
    const activo = !!m.compartido;
    const personas = m.compartido?.personas || 2;
    const devoluciones = todosMovs.filter((x) => x.reembolsa === m.id);
    const cambiar = (cambio) => guardar({ compartido: cambio, partes: null });
    compartido = [h('div', { class: 'dia' }, 'Compartido'),
      h('div', { class: 'tarjeta compartido' },
        h('label', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Gasto compartido'), h('span', { class: 'sub' }, 'Solo cuenta tu parte')),
          h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: activo, 'aria-label': 'Gasto compartido',
            onchange: (e) => cambiar(e.target.checked ? { personas } : null) })),
        activo ? h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Entre')),
          h('div', { class: 'paso-num' },
            h('button', { type: 'button', class: 'boton-icono', 'aria-label': 'Una persona menos', disabled: personas <= 2, onclick: () => cambiar({ personas: personas - 1 }) }, '−'),
            h('b', { id: 'personas' }, `${personas} personas`),
            h('button', { type: 'button', class: 'boton-icono', 'aria-label': 'Una persona más', disabled: personas >= 20, onclick: () => cambiar({ personas: personas + 1 }) }, '+'))) : null,
        activo ? h('div', { class: 'linea' }, h('span', { class: 'sec' }, 'Tu parte'), h('b', { id: 'mi-parte' }, euros(miParte(m)))) : null,
        activo ? h('div', { class: 'linea' }, h('span', { class: 'sec' }, 'Te deben'), h('b', { id: 'te-deben', class: teDeben(m, todosMovs) ? 'naranja' : 'ingreso' }, teDeben(m, todosMovs) ? euros(teDeben(m, todosMovs)) : 'Nada')) : null,
        devoluciones.length ? h('div', { class: 'lista-compacta' }, devoluciones.map((d) => h('a', { class: 'linea', href: `#/movimiento/${d.id}` }, h('span', {}, d.nombre), h('span', { class: 'ingreso' }, euros(d.importe, { signo: true }))))) : null)];
  }

  // B-041: tickets y facturas (fotos y PDF).
  const adjuntos = await adj.de(m);
  const entrada = h('input', { type: 'file', accept: 'image/*,application/pdf', multiple: true, hidden: true, 'aria-label': 'Elegir foto o PDF',
    onchange: async (e) => {
      const files = [...e.target.files].slice(0, adj.MAX_POR_MOVIMIENTO - adjuntos.length);
      e.target.value = '';
      let ok = 0;
      for (const f of files) {
        try { await db.guardar('adjuntos', await adj.preparar(f, m.id)); ok++; } catch (err) { avisar(err.message || 'No se pudo añadir'); }
      }
      if (ok) { avisar(ok === 1 ? 'Añadido' : `${ok} añadidos`); refrescar(); }
    } });
  const verAdjunto = (a) => abrirHoja((cerrar) => [
    h('div', { class: 'cab' }, h('b', {}, a.tipo === 'pdf' ? a.nombre : 'Ticket'), h('button', { type: 'button', class: 'enlace', onclick: () => cerrar() }, 'Cerrar')),
    a.tipo === 'imagen' ? h('img', { class: 'adjunto-grande', src: a.datos, alt: `Ticket de ${m.nombre || m.descripcion}` })
      : h('div', { class: 'adjunto-pdf-grande' }, icono('M7 3h7l5 5v13H7zM14 3v5h5M9.5 13h5M9.5 17h5'), h('span', {}, a.nombre)),
    h('div', { class: 'botones' },
      h('button', { type: 'button', class: 'boton', onclick: () => entregar(adj.aFichero(a)) }, a.tipo === 'pdf' ? 'Abrir o compartir' : 'Compartir'),
      h('button', { type: 'button', class: 'boton sec-boton peligro-txt', id: 'borrar-adjunto', onclick: async () => {
        await db.borrar('adjuntos', a.id);
        cerrar();
        refrescar();
        avisar('Borrado', { accion: 'Deshacer', alPulsar: async () => { await db.guardar('adjuntos', a); refrescar(); } });
      } }, 'Borrar')),
  ], { etiqueta: 'Ticket o factura' });
  const tickets = [h('div', { class: 'dia' }, 'Tickets y facturas'),
    h('div', { class: 'tarjeta adjuntos', id: 'adjuntos' },
      adjuntos.map((a) => h('button', { type: 'button', class: 'miniatura' + (a.tipo === 'pdf' ? ' pdf' : ''), 'aria-label': a.tipo === 'pdf' ? `Ver ${a.nombre}` : 'Ver ticket', onclick: () => verAdjunto(a) },
        a.tipo === 'imagen' ? h('img', { src: a.datos, alt: '' }) : [icono('M7 3h7l5 5v13H7zM14 3v5h5'), h('span', {}, 'PDF')])),
      adjuntos.length < adj.MAX_POR_MOVIMIENTO ? h('button', { type: 'button', class: 'miniatura anadir', id: 'anadir-adjunto', 'aria-label': 'Añadir foto o PDF', onclick: () => entrada.click() },
        icono('M12 5v14M5 12h14')) : null,
      entrada)];

  // División en partes
  const partes = m.partes?.length ? m.partes.map((p) => ({ ...p })) : null;
  const zonaPartes = h('div', { class: 'zona' });
  function pintarPartes(lista) {
    const signo = m.importe < 0 ? -1 : 1;
    const suma = lista.reduce((s, p) => s + Math.abs(p.importe || 0), 0);
    const resto = Math.abs(m.importe) - suma;
    const filas = lista.map((p, i) => h('div', { class: 'parte' },
      h('select', { class: 'campo', 'aria-label': `Categoría de la parte ${i + 1}`, onchange: (e) => { p.categoria = e.target.value; } },
        visibles.map((c) => h('option', { value: c.id, selected: c.id === p.categoria }, c.nombre))),
      h('input', { type: 'text', inputmode: 'decimal', class: 'campo importe-parte', 'aria-label': `Importe de la parte ${i + 1}`,
        value: p.importe ? (Math.abs(p.importe) / 100).toFixed(2).replace('.', ',') : '',
        onchange: (e) => { const v = leerEuros(e.target.value); p.importe = v === null ? 0 : signo * v; pintarPartes(lista); } })));
    poner(zonaPartes, filas,
      h('p', { class: resto === 0 ? 'ok' : 'aviso', id: 'resto' }, resto === 0 ? 'Cuadra con el importe' : `Faltan ${euros(resto)}`),
      h('div', { class: 'botones' },
        h('button', { type: 'button', class: 'boton sec-boton', onclick: () => { lista.push({ categoria: lista[0]?.categoria || 'otros', importe: 0 }); pintarPartes(lista); } }, 'Añadir parte'),
        h('button', { type: 'button', class: 'boton', disabled: resto !== 0 || lista.length < 2, onclick: () => guardar({ partes: lista, categoria: lista[0].categoria, revisado: true, sugerencia: null }) }, 'Guardar división')),
      m.partes?.length ? h('button', { type: 'button', class: 'enlace', onclick: () => guardar({ partes: null }) }, 'Quitar división') : null);
  }
  const abrirDividir = h('button', { type: 'button', class: 'boton sec-boton', onclick: () => {
    abrirDividir.remove();
    const base = m.categoria || 'otros';
    pintarPartes(partes || [{ categoria: base, importe: m.importe }, { categoria: base, importe: 0 }]);
  } }, 'Dividir entre categorías');

  poner(raiz,
    h('a', { class: 'enlace', href: '#/movimientos' }, '‹ Movimientos'),
    h('section', { class: 'tarjeta movimiento' },
      h('span', { class: 'sec' }, nombreDia(m.fecha)),
      h('h1', { class: 'comercio' }, m.nombre || m.descripcion),
      h('span', { class: 'bruto' }, m.descripcion || m.concepto),
      h('span', { class: 'importe' + (m.importe > 0 ? ' ingreso' : '') }, m.importe < 0 ? euros(-m.importe) : euros(m.importe, { signo: true })),
      m.provisional ? h('span', { class: 'marca momento' }, icono('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2'), 'Pagado con Apple Pay · esperando al banco')
        : m.provisionalDe ? h('span', { class: 'marca momento' }, icono('m5 12.5 4.5 4.5L19 7.5'), `Pagado con Apple Pay · confirmado por ${NOMBRES_BANCO[m.banco] || m.banco}`)
        : m.banco ? h('span', { class: 'cuenta-chip' }, NOMBRES_BANCO[m.banco] || m.banco) : null),
    h('a', { class: 'tarjeta fila', href: `#/revisar/${encodeURIComponent(m.id)}` }, ic,
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, m.partes?.length ? 'Dividido' : cat ? cat.nombre : 'Por revisar'),
        h('span', { class: 'sub' }, m.partes?.length ? m.partes.map((p) => `${mapa.get(p.categoria)?.nombre} ${euros(Math.abs(p.importe))}`).join(' · ') : 'Cambiar categoría')),
      icono('M9 5.5 15.5 12 9 18.5')),
    dieta,
    cuentaEn,
    h('div', { class: 'dia' }, 'Nota'),
    h('div', { class: 'tarjeta' }, h('textarea', { class: 'campo area', rows: '2', placeholder: 'Ej.: cena de cumpleaños de Ana', 'aria-label': 'Nota del movimiento',
      onchange: async (e) => { await db.guardar('movimientos', { ...(await db.obtener('movimientos', m.id)), nota: e.target.value.trim() || null }); avisar('Nota guardada'); } }, m.nota || '')),
    tickets,
    h('div', { class: 'dia' }, 'Etiquetas'),
    h('div', { class: 'tarjeta' },
      h('div', { class: 'chips' }, etiquetas.map((t) => h('button', { type: 'button', class: 'chip etiqueta', 'aria-label': `Quitar etiqueta ${t}`,
        onclick: () => guardar({ etiquetas: etiquetas.filter((x) => x !== t) }) }, '#' + t + ' ×'))),
      nuevaEtq),
    reembolso,
    compartido,
    h('div', { class: 'dia' }, 'Dividir'),
    m.partes?.length ? null : abrirDividir,
    zonaPartes,
  );
  if (m.partes?.length) pintarPartes(partes);
}

