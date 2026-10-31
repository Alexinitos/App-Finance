// B-007: elegir fichero, vista previa, confirmar y deshacer lotes.
import * as db from '../db.js';
import { leerFichero, clasificar } from '../importar.js';
import { h, poner, icono, ICONOS, euros, filaMovimiento, hoyISO, nombreDia } from '../ui.js';

export async function pintar(raiz) {
  const zona = h('div', { class: 'zona' });
  const entrada = h('input', { type: 'file', accept: '.xlsx', class: 'oculto', id: 'fichero',
    onchange: (e) => e.target.files[0] && previsualizar(e.target.files[0]) });

  async function inicio() {
    const lotes = (await db.todos('lotes')).sort((a, b) => (b.creado > a.creado ? 1 : -1));
    poner(zona, 
      h('label', { for: 'fichero', class: 'boton' }, 'Elegir extracto'),
      h('p', { class: 'pie' }, 'Ibercaja: Detalle de movimientos de cuenta (.xlsx)'),
      lotes.length ? h('div', { class: 'dia' }, 'Importaciones') : null,
      lotes.length ? h('div', { class: 'lista' }, lotes.map((l) => h('div', { class: 'fila' },
        h('span', { class: 'icono', style: null }, icono(ICONOS.bajar)),
        h('div', { class: 'txt' }, h('span', { class: 'nom' }, `${l.banco === 'ibercaja' ? 'Ibercaja' : l.banco} · ${l.n} nuevos`),
          h('span', { class: 'sub' }, `${nombreDia(l.creado.slice(0, 10))} · ${l.desde ? nombreDia(l.desde) + ' – ' + nombreDia(l.hasta) : ''}`)),
        h('button', { type: 'button', class: 'enlace', onclick: async () => { await db.deshacerLote(l.id); inicio(); } }, 'Deshacer')))) : null,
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
    const { nuevos, repetidos } = await clasificar(lectura, async (id) => !!(await db.obtener('movimientos', id)));
    const estadoSaldo = lectura.cuadra === false
      ? h('p', { class: 'aviso' }, icono(ICONOS.aviso), `El saldo no cuadra (${lectura.diasSinCuadrar.length} días)`)
      : h('p', { class: 'ok' }, icono(ICONOS.ok), 'El saldo cuadra');
    const confirmar = h('button', { type: 'button', class: 'boton', disabled: nuevos.length === 0,
      onclick: async () => {
        confirmar.disabled = true;
        const fechas = nuevos.map((m) => m.fecha).sort();
        await db.guardarLote({ id: 'L' + Date.now(), creado: new Date().toISOString(), banco: lectura.banco,
          fichero: fichero.name, n: nuevos.length, desde: fechas[0], hasta: fechas[fechas.length - 1] }, nuevos);
        await db.guardar('ajustes', { clave: 'ultimaImportacion', valor: hoyISO() });
        location.hash = '#/movimientos';
      } }, nuevos.length ? `Importar ${nuevos.length} movimientos` : 'Nada nuevo que importar');
    poner(zona, 
      h('section', { class: 'tarjeta' }, h('h2', {}, lectura.nombrePerfil), h('p', { class: 'sec' }, fichero.name), estadoSaldo,
        lectura.errores.length ? h('p', { class: 'aviso' }, icono(ICONOS.aviso), `${lectura.errores.length} filas sin leer`) : null),
      h('div', { class: 'cifras' },
        h('div', {}, h('b', { class: 'n-nuevos' }, nuevos.length), h('span', {}, 'nuevos')),
        h('div', {}, h('b', { class: 'n-repetidos' }, repetidos.length), h('span', {}, 'repetidos'))),
      confirmar,
      nuevos.length ? h('div', { class: 'lista' }, nuevos.slice(-8).reverse().map(filaMovimiento)) : null,
      h('button', { type: 'button', class: 'enlace', onclick: () => { entrada.value = ''; inicio(); } }, 'Cancelar'),
    );
  }

  poner(raiz, h('h1', {}, 'Importar'), entrada, zona);
  inicio();
}
