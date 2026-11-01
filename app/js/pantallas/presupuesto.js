// B-017 / B-023: presupuesto mensual por categoría con avisos y resumen del mes.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { totales, rangoMes, mesRelativo, aviso, presupuestoEfectivo } from '../calculos.js';
import { h, refrescar, poner, icono, euros, eurosRedondo, avisar, hoyISO, MESES_LARGOS, tonoAviso, leerEuros, anillo, plural } from '../ui.js';

export async function pintar(raiz, [mesParam] = []) {
  const mes = /^\d{4}-\d{2}$/.test(mesParam || '') ? mesParam : hoyISO().slice(0, 7);
  const cats = await categorias();
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  const movs = await db.todos('movimientos');
  const base = new Map((await db.todos('presupuestos')).map((p) => [p.id, p.importe]));
  const arrastre = (await db.obtener('ajustes', 'arrastre'))?.valor || false;
  const { efectivo: pres, arrastrado } = presupuestoEfectivo(base, movs, tipos, mes, arrastre);
  const t = totales(movs, tipos, ...rangoMes(mes));

  const delGrupo = (tipo) => cats.filter((c) => c.tipo === tipo && !c.oculta);
  const totalPres = delGrupo('gasto').reduce((s, c) => s + (pres.get(c.id) || 0), 0);
  const porGastar = totalPres - t.gastos;

  // B-096: cada categoría es una baldosa con su anillo, el % y «gastado / presupuesto» (toca la cifra para cambiarla).
  function fila(c, gastado, presupuesto) {
    const nivel = aviso(gastado, presupuesto);
    const pasado = c.tipo === 'gasto' && presupuesto && gastado > presupuesto;
    const ic = icono(c.icono);
    ic.style.color = c.tinta;
    const anil = anillo({ tam: 46, grosor: 5, fraccion: presupuesto ? gastado / presupuesto : 0, color: pasado ? 'var(--rojo)' : c.tipo === 'ahorro' ? 'var(--verde)' : c.tinta, pista: c.fondo, contenido: ic });
    const cifra = h('button', { type: 'button', class: 'cifra-pres', 'aria-label': `Presupuesto de ${c.nombre}`,
      onclick: () => editar(c, base.get(c.id) || 0, cifra) }, `${eurosRedondo(gastado).replace(' €', '')} / ${presupuesto ? eurosRedondo(presupuesto) : '—'}`);
    const extra = arrastrado.get(c.id);
    const pct = presupuesto ? Math.round((gastado / presupuesto) * 100) : null;
    return h('div', { class: 'fila pres baldosa' + (pasado ? ' pasada' : ''), 'data-cat': c.id },
      h('div', { class: 'linea' }, h('a', { href: `#/categoria/${c.id}/${mes}`, 'aria-label': `Ver ${c.nombre}`, class: 'enlace-icono' }, anil),
        pct !== null ? h('span', { class: 'aviso-pct', 'data-nivel': c.tipo === 'gasto' ? nivel : 0 }, pasado ? 'Pasado' : `${pct} %`) : null),
      h('a', { class: 'nom', href: `#/categoria/${c.id}/${mes}` }, c.nombre),
      cifra,
      extra ? h('span', { class: 'arrastre', title: 'Del mes anterior' }, eurosRedondo(extra).replace(/^(?!-)/, '+')) : null);
  }

  function editar(c, actual, nodo) {
    const entrada = h('input', { type: 'text', inputmode: 'decimal', class: 'campo-pres', 'aria-label': `Importe mensual de ${c.nombre}`,
      value: actual ? (actual / 100).toFixed(2).replace('.', ',').replace(',00', '') : '' });
    let hecho = false;
    const guardar = async () => {
      if (hecho) return;
      const v = entrada.value.trim() === '' ? 0 : leerEuros(entrada.value);
      if (v === null) { entrada.setAttribute('aria-invalid', 'true'); return; }
      hecho = true;
      if (v) await db.guardar('presupuestos', { id: c.id, importe: v }); else await db.borrar('presupuestos', c.id);
      avisar(v ? `${c.nombre}: ${eurosRedondo(v)} al mes` : `${c.nombre}: sin presupuesto`, { accion: 'Deshacer', alPulsar: async () => {
        if (actual) await db.guardar('presupuestos', { id: c.id, importe: actual }); else await db.borrar('presupuestos', c.id);
        refrescar();
      } });
      refrescar();
    };
    entrada.addEventListener('keydown', (e) => { if (e.key === 'Enter') guardar(); });
    entrada.addEventListener('blur', guardar);
    nodo.replaceWith(entrada);
    entrada.focus();
    entrada.select();
  }

  async function sugerir() {
    // Media de los 3 meses anteriores, redondeada a 10 €.
    const meses = [1, 2, 3].map((d) => mesRelativo(mes, -d));
    const sumas = new Map();
    for (const m of meses) for (const [id, v] of totales(movs, tipos, ...rangoMes(m)).gasto) sumas.set(id, (sumas.get(id) || 0) + v);
    const nuevos = [];
    for (const [id, v] of sumas) {
      const media = Math.ceil(v / 3 / 1000) * 1000;
      if (media > 0 && !base.has(id)) nuevos.push({ id, importe: media });
    }
    if (nuevos.length) await db.guardar('presupuestos', ...nuevos);
    refrescar();
  }

  const gastos = delGrupo('gasto').filter((c) => pres.has(c.id) || t.gasto.get(c.id));
  gastos.sort((a, b) => (pres.has(b.id) - pres.has(a.id)) || ((t.gasto.get(b.id) || 0) - (t.gasto.get(a.id) || 0)));
  const ahorros = delGrupo('ahorro').filter((c) => pres.has(c.id) || t.ahorro.get(c.id));
  const sinUsar = delGrupo('gasto').filter((c) => !gastos.includes(c));
  const [a, m] = mes.split('-').map(Number);

  const pasadas = gastos.filter((c) => pres.get(c.id) && (t.gasto.get(c.id) || 0) > pres.get(c.id)).length;
  poner(raiz,
    h('div', { class: 'cabecera' },
      h('h1', { class: 'titulo-pequeno' }, 'Presupuesto · ' + MESES_LARGOS[m - 1].toLowerCase() + (a !== Number(hoyISO().slice(0, 4)) ? ' ' + a : '')),
      h('div', { class: 'flechas-mes' },
        h('a', { href: `#/presupuesto/${mesRelativo(mes, -1)}`, 'aria-label': 'Mes anterior' }, icono('M14.5 6 8.5 12l6 6')),
        h('a', { href: `#/presupuesto/${mesRelativo(mes, 1)}`, 'aria-label': 'Mes siguiente' }, icono('M9.5 6l6 6-6 6')))),
    totalPres
      ? h('section', { class: 'mes-cifra resumen-pres' }, h('span', { class: 'sec fuerte' }, porGastar >= 0 ? 'Por gastar' : 'Te has pasado'),
        h('span', { class: 'cifra-mes' + (porGastar < 0 ? ' rojo' : ' acento'), id: 'por-gastar' }, eurosRedondo(Math.abs(porGastar))),
        h('span', { class: 'sec' }, `Gastado ${eurosRedondo(t.gastos)} de ${eurosRedondo(totalPres)}`, pasadas ? h('b', { class: 'naranja' }, ` · ${plural(pasadas, 'categoría pasada', 'categorías pasadas')}`) : null),
        h('span', { class: 'sec pequeno-txt' }, `Ingresos ${eurosRedondo(t.ingresos)} · balance ${t.saldo >= 0 ? '+' : '−'}${eurosRedondo(Math.abs(t.saldo))}`))
      : h('section', { class: 'tarjeta' }, h('h2', {}, 'Crea tu presupuesto'), h('p', { class: 'sec' }, 'Toca una cifra para fijar un importe, o empieza con la media de tus últimos 3 meses.'),
        h('button', { type: 'button', class: 'boton sec-boton', onclick: sugerir }, 'Sugerir según mis gastos')),
    t.pendienteGasto ? h('a', { class: 'franja', href: '#/revisar' }, h('span', {}, `${euros(t.pendienteGasto)} sin categoría`), h('span', { class: 'accion' }, 'Revisar')) : null,
    h('div', { class: 'dia' }, 'Gastos'),
    gastos.length ? h('div', { class: 'rejilla-pres' }, gastos.map((c) => fila(c, t.gasto.get(c.id) || 0, pres.get(c.id) || 0))) : h('p', { class: 'vacio' }, 'Sin gastos este mes'),
    ahorros.length ? [h('div', { class: 'dia' }, 'Ahorro e inversión'), h('div', { class: 'rejilla-pres' }, ahorros.map((c) => fila(c, t.ahorro.get(c.id) || 0, pres.get(c.id) || 0)))] : null,
    h('label', { class: 'tarjeta fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Arrastrar lo que sobra'), h('span', { class: 'sub' }, 'Lo que sobra o falta en cada categoría pasa al mes siguiente')),
      h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: arrastre, 'aria-label': 'Arrastrar lo que sobra',
        onchange: async (e) => { await db.guardar('ajustes', { clave: 'arrastre', valor: e.target.checked }); refrescar(); } })),
    sinUsar.length ? h('details', { class: 'mas-cats' }, h('summary', {}, 'Otras categorías'),
      h('div', { class: 'rejilla-pres' }, sinUsar.map((c) => fila(c, 0, 0)))) : null,
  );
}
