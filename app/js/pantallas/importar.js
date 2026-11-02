// B-007: elegir fichero, vista previa, confirmar y deshacer lotes.
import * as db from '../db.js';
import { leerFichero, clasificar, recalcularSaldos, NOMBRES_BANCO } from '../importar.js';
import { categorizarNuevos, cargarBiblioteca, categorias } from '../clasificador.js';
import { h, plural, poner, icono, ICONOS, filaMovimiento, hoyISO, nombreDia, mapaCategorias, avisar, euros } from '../ui.js';

export async function pintar(raiz) {
  const zona = h('div', { class: 'zona' });
  const entrada = h('input', { type: 'file', accept: '.xlsx,.xlsm,.csv', class: 'oculto', id: 'fichero',
    onchange: (e) => e.target.files[0] && previsualizar(e.target.files[0]) });

  async function inicio() {
    const lotes = (await db.todos('lotes')).sort((a, b) => (b.creado > a.creado ? 1 : -1));
    poner(zona,
      h('label', { for: 'fichero', class: 'boton' }, 'Elegir extracto'),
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
    poner(zona, h('p', { class: 'vacio' }, 'Leyendo…'));
    let lectura;
    try {
      lectura = await leerFichero(fichero.name, await fichero.arrayBuffer());
    } catch (err) {
      poner(zona, h('p', { class: 'aviso', role: 'alert' }, icono(ICONOS.aviso), err.message),
        h('label', { for: 'fichero', class: 'boton sec' }, 'Elegir otro fichero'));
      entrada.value = '';
      return;
    }
    if (lectura.tipo === 'biblioteca') return previsualizarBiblioteca(fichero, lectura);
    const clas = await clasificar(lectura, async (id) => !!(await db.obtener('movimientos', id)));
    const repetidos = clas.repetidos;
    const nuevos = await categorizarNuevos(clas.nuevos);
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
          fichero: fichero.name, n: nuevos.length, desde: fechas[0], hasta: fechas[fechas.length - 1] }, nuevos, clas.operaciones);
        if (lectura.sinSaldo) await recalcularSaldos(lectura.banco);
        await db.guardar('ajustes', { clave: 'ultimaImportacion', valor: hoyISO() });
        avisar(`${plural(nuevos.length, 'movimiento importado', 'movimientos importados')}`, { accion: 'Deshacer', duracion: 7000, alPulsar: async () => { await db.deshacerLote(idLote); if (lectura.sinSaldo) await recalcularSaldos(lectura.banco); location.hash = '#/importar'; } });
        location.hash = porRevisar ? '#/revisar' : '#/movimientos';
      } }, nuevos.length ? `Importar ${plural(nuevos.length, 'movimiento')}` : 'Nada nuevo que importar');
    poner(zona,
      h('section', { class: 'tarjeta' }, h('h2', {}, lectura.nombrePerfil), h('p', { class: 'sec' }, fichero.name), estadoSaldo,
        clas.operaciones.length ? h('p', { class: 'sec', id: 'n-operaciones' }, `${plural(clas.operaciones.length, 'operación de inversión', 'operaciones de inversión')} en ${new Set(clas.operaciones.map((o) => o.isin)).size} activos`) : null,
        lectura.errores.length ? h('p', { class: 'aviso' }, icono(ICONOS.aviso), `${lectura.errores.length} filas sin leer`) : null),
      h('div', { class: 'cifras' },
        h('div', {}, h('b', { class: 'n-nuevos' }, nuevos.length), h('span', {}, 'nuevos')),
        h('div', {}, h('b', { class: 'n-repetidos' }, repetidos.length), h('span', {}, 'repetidos')),
        h('div', {}, h('b', { class: 'n-revisar' }, porRevisar), h('span', {}, 'por revisar'))),
      confirmar,
      nuevos.length ? h('div', { class: 'lista' }, nuevos.slice(-8).reverse().map((m) => filaMovimiento(m, cats, { enlace: false }))) : null,
      h('button', { type: 'button', class: 'enlace', onclick: () => { entrada.value = ''; inicio(); } }, 'Cancelar'),
    );
  }

  async function previsualizarBiblioteca(fichero, lectura) {
    const boton = h('button', { type: 'button', class: 'boton', onclick: async () => {
      boton.disabled = true;
      const r = await cargarBiblioteca(lectura.entradas);
      poner(zona, h('p', { class: 'ok' }, icono(ICONOS.ok), `${r.reglas} comercios en tu biblioteca`),
        h('p', { class: 'sec' }, plural(r.recategorizados, 'movimiento actualizado', 'movimientos actualizados')),
        h('a', { class: 'boton', href: '#/revisar' }, 'Revisar pendientes'));
    } }, `Añadir ${lectura.entradas.length} comercios`);
    poner(zona,
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Biblioteca de categorías'), h('p', { class: 'sec' }, fichero.name),
        h('p', { class: 'sec' }, `${lectura.omitidas} filas omitidas (Bizum, transferencias, nóminas)`)),
      h('div', { class: 'cifras' }, h('div', {}, h('b', { class: 'n-biblioteca' }, lectura.entradas.length), h('span', {}, 'comercios'))),
      boton,
      h('button', { type: 'button', class: 'enlace', onclick: () => { entrada.value = ''; inicio(); } }, 'Cancelar'));
  }

  poner(raiz, h('h1', {}, 'Importar'), entrada, zona);
  inicio();
}
