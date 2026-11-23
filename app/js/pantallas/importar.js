// B-007: elegir fichero, vista previa, confirmar y deshacer lotes.
import * as db from '../db.js';
import { leerFichero, clasificar, recalcularSaldos, NOMBRES_BANCO } from '../importar.js';
import { estadoBancos, FICHERO_BANCO } from '../bancos.js';
import { casar } from '../apuntes.js';
import { animar, dibujar, TIEMPOS } from '../motion.js';
import { categorizarNuevos, cargarBiblioteca, categorias } from '../clasificador.js';
import { h, plural, poner, icono, ICONOS, filaMovimiento, hoyISO, nombreDia, mapaCategorias, avisar, euros, etq } from '../ui.js';

export async function pintar(raiz) {
  const zona = h('div', { class: 'zona' });
  // B-116: varios ficheros a la vez (elegidos o arrastrados): se previsualizan e importan uno tras otro.
  let cola = [];
  let total = 0;
  let algoPorRevisar = false;
  // B-160: una línea por fichero que se llena al importarlo y acaba en ✓ (o ✗ si se salta o no se reconoce).
  const prog = h('div', { class: 'prog-ficheros', id: 'prog-ficheros', hidden: true });
  const lineas = new Map();
  const marcar = (fichero, estado) => {
    const l = lineas.get(fichero);
    if (!l || l.dataset.estado === estado) return;
    l.dataset.estado = estado;
    if (estado === 'hecho') {
      animar(l.querySelector('.prog-barra span'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { d: TIEMPOS.lento, e: 'luz' });
      dibujar(l.querySelector('.prog-ok path'), { w: 380 });
    }
  };
  const empezar = (ficheros) => {
    cola = [...ficheros].filter((f) => /\.(xlsx|xlsm|csv)$/i.test(f.name));
    total = cola.length;
    algoPorRevisar = false;
    lineas.clear();
    poner(prog, cola.map((f) => {
      const l = h('div', { class: 'prog-linea', 'data-estado': 'pendiente' }, h('span', { class: 'nom' }, f.name), h('span', { class: 'prog-barra' }, h('span')),
        h('span', { class: 'prog-ok', 'aria-hidden': 'true' }, icono('m5 12.5 4.5 4.5L19 7.5')));
      lineas.set(f, l);
      return l;
    }));
    prog.hidden = total < 2;
    if (cola.length) previsualizar(cola.shift());
  };
  const posicion = () => (total > 1 ? ` · ${total - cola.length} de ${total}` : '');
  // Siguiente fichero de la cola, o fin: a Revisar si algo quedó pendiente.
  const seguir = (fin) => {
    entrada.value = '';
    if (cola.length) previsualizar(cola.shift());
    else fin();
  };
  const entrada = h('input', { type: 'file', accept: '.xlsx,.xlsm,.csv', multiple: true, class: 'oculto', id: 'fichero',
    onchange: (e) => empezar(e.target.files) });
  raiz.addEventListener('dragover', (e) => e.preventDefault());
  raiz.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer?.files?.length) empezar(e.dataTransfer.files); });

  // B-117: un selector por banco, con el tipo de fichero que exporta ese banco.
  const porBanco = Object.entries(FICHERO_BANCO).map(([banco, accept]) => h('input', { type: 'file', accept, multiple: true, class: 'oculto', id: 'fichero-' + banco,
    'aria-label': `Extracto de ${NOMBRES_BANCO[banco]}`, onchange: (e) => empezar(e.target.files) }));
  const hace = (d) => (d === 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`);

  async function inicio() {
    const lotes = (await db.todos('lotes')).sort((a, b) => (b.creado > a.creado ? 1 : -1));
    const hoy = hoyISO();
    const bancos = estadoBancos(await db.todos('movimientos'), lotes, hoy);
    poner(zona,
      bancos.length ? [etq('Tus bancos'), h('section', { class: 't', id: 'estado-bancos' }, bancos.map((b) => h('label', { class: 'fila2', for: 'fichero-' + b.banco, 'data-banco': b.banco },
        h('span', { class: 'txt' }, h('span', { class: 'nom' }, b.nombre),
          h('span', { class: 'sub' + (b.dias > 7 ? ' aviso-dias' : '') }, b.dias <= 1 ? `Último movimiento: ${hace(b.dias)}` : `Último movimiento: ${nombreDia(b.ultimo, hoy)} · ${hace(b.dias)}`)),
        h('span', { class: 'accion-fila' }, 'Importar'))))] : null,
      h('label', { for: 'fichero', class: 'boton' }, 'Elegir extractos'),
      h('p', { class: 'pie' }, 'Extracto de Ibercaja (.xlsx), exportación de Trade Republic (.csv) o tu Excel con la hoja Base de Mapeo'),
      lotes.length ? h('div', { class: 'dia' }, 'Importaciones') : null,
      lotes.length ? h('div', { class: 'lista' }, lotes.map((l) => h('div', { class: 'fila' },
        h('span', { class: 'icono', style: null }, icono(ICONOS.bajar)),
        h('div', { class: 'txt' }, h('span', { class: 'nom' }, `${NOMBRES_BANCO[l.banco] || l.banco} · ${plural(l.n, 'nuevo')}`),
          h('span', { class: 'sub' }, `${nombreDia(l.creado.slice(0, 10))} · ${l.desde ? nombreDia(l.desde) + ' – ' + nombreDia(l.hasta) : ''}`)),
        h('button', { type: 'button', class: 'enlace', onclick: async () => { await db.deshacerLote(l.id); if (l.banco === 'traderepublic') await recalcularSaldos(l.banco); inicio(); } }, 'Deshacer')))) : null,
    );
  }

  async function previsualizar(fichero) {
    marcar(fichero, 'actual');
    poner(zona, h('p', { class: 'vacio' }, 'Leyendo…'));
    let lectura;
    try {
      lectura = await leerFichero(fichero.name, await fichero.arrayBuffer());
    } catch (err) {
      marcar(fichero, 'error');
      poner(zona, h('p', { class: 'aviso', role: 'alert' }, icono(ICONOS.aviso), total > 1 ? `${fichero.name}: ${err.message}` : err.message),
        cola.length ? h('button', { type: 'button', class: 'boton', onclick: () => seguir(inicio) }, 'Siguiente fichero')
          : h('label', { for: 'fichero', class: 'boton sec' }, 'Elegir otro fichero'));
      entrada.value = '';
      return;
    }
    if (lectura.tipo === 'biblioteca') return previsualizarBiblioteca(fichero, lectura);
    const fin = () => (total > 1 && algoPorRevisar ? (location.hash = '#/revisar') : inicio());
    const clas = await clasificar(lectura, async (id) => !!(await db.obtener('movimientos', id)));
    const repetidos = clas.repetidos;
    // B-119: los pagos apuntados al momento (Apple Pay) se casan con su movimiento real.
    const { nuevos, casados } = casar(await categorizarNuevos(clas.nuevos), (await db.todos('movimientos')).filter((m) => m.provisional));
    const porRevisar = nuevos.filter((m) => !m.categoria).length;
    const cats = mapaCategorias(await categorias());
    const yaGuardado = (await db.todos('movimientos')).filter((m) => m.banco === lectura.banco).reduce((s, m) => s + m.importe, 0);
    const saldoCalculado = lectura.sinSaldo ? yaGuardado + nuevos.reduce((s, m) => s + m.importe, 0) : null;
    const estadoSaldo = lectura.sinSaldo
      ? h('p', { class: 'ok' }, icono(ICONOS.ok), `Saldo calculado: ${euros(saldoCalculado)}`)
      : lectura.cuadra === false
      ? h('p', { class: 'aviso' }, icono(ICONOS.aviso), `El saldo no cuadra (${lectura.diasSinCuadrar.length} días)`)
      : h('p', { class: 'ok' }, icono(ICONOS.ok), 'El saldo cuadra');
    const confirmar = h('button', { type: 'button', class: 'boton', disabled: nuevos.length === 0,
      onclick: async () => {
        confirmar.disabled = true;
        const fechas = nuevos.map((m) => m.fecha).sort();
        const idLote = 'L' + Date.now();
        await db.guardarLote({ id: idLote, creado: new Date().toISOString(), banco: lectura.banco,
          fichero: fichero.name, n: nuevos.length, desde: fechas[0], hasta: fechas[fechas.length - 1] }, nuevos, clas.operaciones, casados);
        if (lectura.sinSaldo) await recalcularSaldos(lectura.banco);
        await db.guardar('ajustes', { clave: 'ultimaImportacion', valor: hoyISO() });
        avisar(`${plural(nuevos.length, 'movimiento importado', 'movimientos importados')}`, { accion: 'Deshacer', duracion: 7000, alPulsar: async () => { await db.deshacerLote(idLote); if (lectura.sinSaldo) await recalcularSaldos(lectura.banco); location.hash = '#/importar'; } });
        algoPorRevisar ||= porRevisar > 0;
        marcar(fichero, 'hecho');
        seguir(() => { location.hash = algoPorRevisar ? '#/revisar' : '#/movimientos'; });
      } }, nuevos.length ? `Importar ${plural(nuevos.length, 'movimiento')}` : 'Nada nuevo que importar');
    poner(zona,
      h('section', { class: 'tarjeta' }, h('h2', {}, lectura.nombrePerfil), h('p', { class: 'sec' }, fichero.name + posicion()), estadoSaldo,
        clas.operaciones.length ? h('p', { class: 'sec', id: 'n-operaciones' }, `${plural(clas.operaciones.length, 'operación de inversión', 'operaciones de inversión')} en ${new Set(clas.operaciones.map((o) => o.isin)).size} activos`) : null,
        lectura.errores.length ? h('p', { class: 'aviso' }, icono(ICONOS.aviso), `${lectura.errores.length} filas sin leer`) : null),
      h('div', { class: 'cifras' },
        h('div', {}, h('b', { class: 'n-nuevos' }, nuevos.length), h('span', {}, 'nuevos')),
        h('div', {}, h('b', { class: 'n-repetidos' }, repetidos.length), h('span', {}, 'repetidos')),
        h('div', {}, h('b', { class: 'n-revisar' }, porRevisar), h('span', {}, 'por revisar'))),
      confirmar,
      nuevos.length ? h('div', { class: 'lista' }, nuevos.slice(-8).reverse().map((m) => filaMovimiento(m, cats, { enlace: false }))) : null,
      h('button', { type: 'button', class: 'enlace', onclick: () => { marcar(fichero, 'saltado'); seguir(fin); } }, cola.length ? 'Saltar este fichero' : 'Cancelar'),
    );
  }

  async function previsualizarBiblioteca(fichero, lectura) {
    const boton = h('button', { type: 'button', class: 'boton', onclick: async () => {
      boton.disabled = true;
      const r = await cargarBiblioteca(lectura.entradas);
      marcar(fichero, 'hecho');
      if (cola.length) { avisar(`${r.reglas} comercios en tu biblioteca`); return seguir(inicio); }
      poner(zona, h('p', { class: 'ok' }, icono(ICONOS.ok), `${r.reglas} comercios en tu biblioteca`),
        h('p', { class: 'sec' }, plural(r.recategorizados, 'movimiento actualizado', 'movimientos actualizados')),
        h('a', { class: 'boton', href: '#/revisar' }, 'Revisar pendientes'));
    } }, `Añadir ${lectura.entradas.length} comercios`);
    poner(zona,
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Biblioteca de categorías'), h('p', { class: 'sec' }, fichero.name + posicion()),
        h('p', { class: 'sec' }, `${lectura.omitidas} filas omitidas (Bizum, transferencias, nóminas)`)),
      h('div', { class: 'cifras' }, h('div', {}, h('b', { class: 'n-biblioteca' }, lectura.entradas.length), h('span', {}, 'comercios'))),
      boton,
      h('button', { type: 'button', class: 'enlace', onclick: () => seguir(inicio) }, cola.length ? 'Saltar este fichero' : 'Cancelar'));
  }

  poner(raiz, h('h1', {}, 'Importar'), entrada, ...porBanco, prog, zona);
  inicio();
}
