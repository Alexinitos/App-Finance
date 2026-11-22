// B-017 / v2.4 (B-123, B-130): presupuesto por grupo. Arriba lo que queda y el flujo del mes (ingresos · gastos · ahorro);
// debajo los grupos de gasto (se abren para ver sus subcategorías), los ingresos, el ahorro y los fijos.
// Tocar «Cambiar presupuesto» abre una hoja con lo gastado en los últimos meses y la media.
import * as db from '../db.js';
import { categorias, grupos as leerGrupos } from '../clasificador.js';
import { totales, rangoMes, mesRelativo, presupuestoGrupos, porGrupo, dietasPendientes } from '../calculos.js';
import { estado as estadoRecurrentes } from './recurrentes.js';
import { mensual } from '../perspectivas.js';
import { tonosDe } from '../categorias.js';
import { h, refrescar, poner, icono, euros, eurosRedondo, avisar, hoyISO, MESES_LARGOS, leerEuros, chipCat, barraFina, etq, abrirHoja, plural } from '../ui.js';

const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

export async function pintar(raiz, [mesParam] = []) {
  const hoy = hoyISO();
  const mes = /^\d{4}-\d{2}$/.test(mesParam || '') ? mesParam : hoy.slice(0, 7);
  const cats = await categorias();
  const gs = await leerGrupos();
  const movs = await db.todos('movimientos');
  const base = new Map((await db.todos('presupuestos')).map((p) => [p.id, p.importe]));
  const arrastre = (await db.obtener('ajustes', 'arrastre'))?.valor || false;
  const pg = presupuestoGrupos(base, movs, cats, mes, arrastre, gs);
  const tipos = pg.tipos;
  const t = totales(movs, tipos, ...rangoMes(mes));
  const gastoG = porGrupo(t.gasto, cats);
  const ahorroG = porGrupo(t.ahorro, cats);
  const ingresoG = porGrupo(t.ingreso, cats);
  const conTonos = (g) => { const [fondo, tinta] = tonosDe(g.color); return { ...g, fondo, tinta }; };
  const pres = (g) => pg.efectivo.get('g:' + g.id) || 0;
  const [a, m] = mes.split('-').map(Number);
  const porGastar = pg.gasto - t.gastos;

  // Una fila de grupo: icono, nombre, lo que queda (o lo que te pasas) y su barra; al tocar se abre con sus subcategorías.
  function filaGrupo(g, valor, mapaCat, { tipo = 'gasto', abierto = false } = {}) {
    const p = pres(g);
    const pasado = tipo === 'gasto' && p && valor > p;
    const cifra = tipo === 'gasto'
      ? (p ? (pasado ? [`${eurosRedondo(valor - p)} de más`] : [eurosRedondo(p - valor), h('small', {}, p === valor ? ' al límite' : ' quedan')]) : [eurosRedondo(valor), h('small', {}, ' sin límite')])
      : [eurosRedondo(valor), p ? h('small', {}, ` de ${eurosRedondo(p).replace(' €', '')}`) : null];
    const subs = cats.filter((c) => c.grupo === g.id && !c.oculta).map((c) => [c, mapaCat.get(c.id) || 0]).filter(([c, v]) => v || tipo !== 'gasto')
      .sort((x, y) => y[1] - x[1]);
    const caja = h('div', { class: 'grupo-pres' + (pasado ? ' pasado' : ''), 'data-grupo': g.id, 'data-abierto': abierto ? '' : null });
    const boton = h('button', { type: 'button', 'aria-expanded': String(abierto), onclick: () => {
      const ab = caja.hasAttribute('data-abierto');
      caja.toggleAttribute('data-abierto', !ab);
      boton.setAttribute('aria-expanded', String(!ab));
    } }, chipCat(conTonos(g), g.icono),
      h('span', { class: 'cuerpo' }, h('span', { class: 'linea1' }, h('span', {}, g.nombre), h('b', { class: 'num' }, cifra)),
        barraFina(p ? valor / p : valor ? 1 : 0, pasado ? 'var(--rojo)' : conTonos(g).tinta)),
      icono('M9.5 6 15.5 12l-6 6'));
    caja.append(boton, h('div', { class: 'subs' }, h('div', {},
      subs.length ? subs.map(([c, v]) => h('a', { href: `#/categoria/${c.id}/${mes}` }, h('span', {}, c.nombre), h('b', {}, eurosRedondo(v)))) : h('a', {}, h('span', {}, 'Sin movimientos este mes')),
      h('a', { href: '#', class: 'editar-g', onclick: (e) => { e.preventDefault(); editar(g); } }, icono('M4 20h4L19 9l-4-4L4 16v4Z'), p ? 'Cambiar presupuesto' : 'Poner presupuesto'))));
    return caja;
  }

  // B-130: hoja para poner el presupuesto de un grupo viendo lo que gastas.
  async function editar(g) {
    const actual = base.get('g:' + g.id) || 0;
    const tipoG = g.tipo;
    const meses = [5, 4, 3, 2, 1, 0].map((i) => mesRelativo(mes, -i));
    const valorMes = (mm) => { const tt = totales(movs, tipos, ...rangoMes(mm)); return (porGrupo(tipoG === 'ahorro' ? tt.ahorro : tipoG === 'ingreso' ? tt.ingreso : tt.gasto, cats).get(g.id)) || 0; };
    const conDatos = (mm) => movs.some((x) => x.fecha.startsWith(mm));
    const valores = meses.map((mm) => ({ mes: mm, v: valorMes(mm), datos: conDatos(mm) }));
    const cerrados = valores.slice(2, 5).filter((x) => x.datos);
    const media = cerrados.length ? Math.round(cerrados.reduce((s, x) => s + x.v, 0) / cerrados.length / 500) * 500 : null;
    const max = Math.max(1, ...valores.map((x) => x.v), media || 0, actual);
    const gt = conTonos(g);
    const entrada = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': `Presupuesto al mes de ${g.nombre}`, value: actual ? (actual / 100).toFixed(2).replace('.', ',').replace(',00', '') : '', placeholder: '0' });
    const resultado = await abrirHoja((cerrar) => {
      const barras = valores.map((x, i) => {
        const b = h('i');
        b.style.height = Math.max(4, Math.round((x.v / max) * 96)) + 'px';
        if (i === 5) { b.style.border = `1.5px dashed ${gt.tinta}`; b.style.boxSizing = 'border-box'; }
        else b.style.background = i >= 2 ? gt.tinta : gt.fondo;
        return h('div', {}, b);
      });
      const linea = media !== null ? h('span', { class: 'linea-media' }) : null;
      if (linea) linea.style.bottom = Math.round((media / max) * 96) + 'px';
      const porSub = cats.filter((c) => c.grupo === g.id).map((c) => {
        const vs = cerrados.map((x) => { const tt = totales(movs, tipos, ...rangoMes(x.mes)); return ((tipoG === 'ahorro' ? tt.ahorro : tipoG === 'ingreso' ? tt.ingreso : tt.gasto).get(c.id)) || 0; });
        return [c, vs.length ? Math.round(vs.reduce((s, v) => s + v, 0) / vs.length) : 0];
      }).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
      return [
        h('div', { class: 'cab' }, h('button', { type: 'button', onclick: () => cerrar(undefined) }, 'Cancelar'),
          h('b', {}, chipCat(gt, g.icono, 'pp'), g.nombre),
          h('button', { type: 'button', class: 'ok', onclick: () => cerrar(entrada.value) }, 'Guardar')),
        h('div', { class: 'linea-txt' }, h('span', { class: 'rot' }, tipoG === 'ingreso' ? 'Lo que recibes' : tipoG === 'ahorro' ? 'Lo que guardas' : 'Lo que gastas'),
          h('p', { class: 'sin-margen' }, media !== null ? ['Media de los 3 últimos meses cerrados: ', h('b', { class: 'num' }, eurosRedondo(media))] : 'Aún no hay meses anteriores para comparar.')),
        h('div', { class: 'medias' },
          h('div', { class: 'vals' }, valores.map((x) => h('span', { class: 'num' }, x.datos ? eurosRedondo(x.v).replace(' €', '') : '—'))),
          h('div', { class: 'barras6', role: 'img', 'aria-label': valores.map((x) => `${MESES_C[Number(x.mes.slice(5)) - 1]}: ${x.datos ? eurosRedondo(x.v) : 'sin datos'}`).join(', ') }, barras, linea),
          h('div', { class: 'labs' }, valores.map((x, i) => h('span', { class: i === 5 ? 'act' : '' }, MESES_C[Number(x.mes.slice(5)) - 1])))),
        h('label', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Al mes'),
          h('span', { class: 'campo-caja' }, entrada, h('span', { class: 'sec' }, '€'),
            media ? h('button', { type: 'button', class: 'boton-mini', onclick: (e) => { e.preventDefault(); entrada.value = String(media / 100); } }, `Usar la media · ${eurosRedondo(media)}`) : null)),
        porSub.length ? h('div', { class: 'linea-txt' }, h('span', { class: 'rot' }, 'Media por subcategoría'),
          h('div', { class: 'lista-sub' }, porSub.map(([c, v]) => h('div', { class: 'linea' }, h('span', {}, c.nombre), h('b', { class: 'num' }, eurosRedondo(v)))))) : null,
      ];
    }, { etiqueta: `Presupuesto de ${g.nombre}` });
    if (resultado === undefined) return;
    const v = String(resultado).trim() === '' ? 0 : leerEuros(resultado);
    if (v === null) { avisar('Importe no válido'); return; }
    if (v === actual) return;
    if (v) await db.guardar('presupuestos', { id: 'g:' + g.id, importe: v }); else await db.borrar('presupuestos', 'g:' + g.id);
    avisar(v ? `${g.nombre}: ${eurosRedondo(v)} al mes` : `${g.nombre}: sin presupuesto`, { accion: 'Deshacer', alPulsar: async () => {
      if (actual) await db.guardar('presupuestos', { id: 'g:' + g.id, importe: actual }); else await db.borrar('presupuestos', 'g:' + g.id);
      refrescar();
    } });
    refrescar();
  }

  // Sin presupuesto: empezar con la media de los 3 meses anteriores de cada grupo de gasto (redondeada a 10 €).
  async function sugerir() {
    const meses = [1, 2, 3].map((d) => mesRelativo(mes, -d)).filter((mm) => movs.some((x) => x.fecha.startsWith(mm)));
    if (!meses.length) { avisar('Aún no hay meses anteriores para calcular la media'); return; }
    const suma = new Map();
    for (const mm of meses) for (const [g, v] of porGrupo(totales(movs, tipos, ...rangoMes(mm)).gasto, cats)) suma.set(g, (suma.get(g) || 0) + v);
    const nuevos = [...suma].map(([g, v]) => ({ id: 'g:' + g, importe: Math.ceil(v / meses.length / 1000) * 1000 })).filter((p) => p.importe > 0 && !base.has(p.id));
    if (nuevos.length) await db.guardar('presupuestos', ...nuevos);
    avisar(plural(nuevos.length, 'grupo') + ' con la media', { accion: 'Deshacer', alPulsar: async () => { for (const p of nuevos) await db.borrar('presupuestos', p.id); refrescar(); } });
    refrescar();
  }

  const gGasto = gs.filter((g) => g.tipo === 'gasto');
  const gIngreso = gs.filter((g) => g.tipo === 'ingreso');
  const gAhorro = gs.filter((g) => g.tipo === 'ahorro');
  const visiblesGasto = gGasto.filter((g) => pres(g) || gastoG.get(g.id));
  const sinUsar = gGasto.filter((g) => !visiblesGasto.includes(g));
  const pasados = visiblesGasto.filter((g) => pres(g) && (gastoG.get(g.id) || 0) > pres(g)).length;
  const dietas = dietasPendientes(movs);
  const rec = await estadoRecurrentes();
  const fijos = rec.aprobados.filter((r) => r.importe < 0).reduce((s, r) => s - mensual(r), 0);
  const flujo = (nombre, valor, de, color) => h('div', {}, h('span', {}, nombre), h('b', {}, eurosRedondo(valor)), h('small', { class: 'num' }, de ? `de ${eurosRedondo(de).replace(' €', '')}` : ' '), barraFina(de ? valor / de : 0, color));

  poner(raiz,
    h('div', { class: 'cab-grande' }, h('h1', {}, 'Presupuesto'),
      h('div', { class: 'acciones flechas-mes' },
        h('a', { class: 'boton-redondo', href: `#/presupuesto/${mesRelativo(mes, -1)}`, 'aria-label': 'Mes anterior' }, icono('M14.5 6 8.5 12l6 6')),
        h('a', { class: 'boton-redondo', href: `#/presupuesto/${mesRelativo(mes, 1)}`, 'aria-label': 'Mes siguiente' }, icono('M9.5 6l6 6-6 6')))),
    pg.gasto
      ? h('section', { class: 'destacado medio' },
        h('span', { class: 'rotulo' }, `${porGastar >= 0 ? 'Por gastar' : 'Te has pasado'} en ${MESES_LARGOS[m - 1].toLowerCase()}${a !== Number(hoy.slice(0, 4)) ? ' ' + a : ''}`),
        h('span', { class: 'cifra num' + (porGastar < 0 ? ' rojo' : ''), id: 'por-gastar' }, eurosRedondo(Math.abs(porGastar)).replace(/\s?€$/, ''), h('small', {}, ' €')),
        pasados ? h('span', { class: 'detalle' }, h('b', { class: 'rojo' }, plural(pasados, 'grupo pasado', 'grupos pasados'))) : null)
      : h('section', { class: 't t-pad' }, h('h2', {}, 'Crea tu presupuesto'), h('p', { class: 'sec' }, 'Toca un grupo para fijar un importe, o empieza con la media de tus últimos meses.'),
        h('button', { type: 'button', class: 'boton sec-boton', onclick: sugerir }, 'Usar mis medias')),
    h('section', { class: 't flujo', id: 'flujo' },
      flujo('Ingresos', t.ingresos, pg.ingreso, 'var(--c-verde-t)'),
      flujo('Gastos', t.gastos, pg.gasto, 'var(--azul)'),
      flujo('Ahorro', t.ahorrado, pg.ahorro, 'var(--c-ocre-t)')),
    t.pendienteGasto ? h('a', { class: 'franja', href: '#/revisar' }, h('span', {}, `${euros(t.pendienteGasto)} sin categoría`), h('span', { class: 'accion' }, 'Revisar')) : null,
    etq('Gastos', pg.gasto ? `${eurosRedondo(t.gastos)} de ${eurosRedondo(pg.gasto)}` : eurosRedondo(t.gastos)),
    visiblesGasto.length ? h('section', { class: 't', id: 'grupos-gasto' }, visiblesGasto.map((g) => filaGrupo(g, gastoG.get(g.id) || 0, t.gasto)))
      : h('p', { class: 'vacio' }, 'Sin gastos este mes'),
    sinUsar.length ? h('details', { class: 'mas-cats' }, h('summary', {}, 'Otros grupos'), h('section', { class: 't' }, sinUsar.map((g) => filaGrupo(g, 0, t.gasto)))) : null,
    gIngreso.length ? [etq('Ingresos', eurosRedondo(t.ingresos)), h('section', { class: 't', id: 'grupos-ingreso' }, gIngreso.map((g) => filaGrupo(g, ingresoG.get(g.id) || 0, t.ingreso, { tipo: 'ingreso', abierto: true })))] : null,
    dietas.total ? h('a', { class: 't fila2', href: '#/analisis/dietas' }, chipCat({ fondo: 'var(--c-ocre-f)', tinta: 'var(--c-ocre-t)' }, 'M4 8h16v11H4zM9 8V5h6v3', 'p'),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Dietas en camino'), h('span', { class: 'sub' }, plural(dietas.lista.length, 'gasto'))), h('span', { class: 'der' }, eurosRedondo(dietas.total)), icono('M9.5 6 15.5 12l-6 6')) : null,
    gAhorro.length ? [etq('Ahorro e inversión', eurosRedondo(t.ahorrado)), h('section', { class: 't', id: 'grupos-ahorro' }, gAhorro.map((g) => filaGrupo(g, ahorroG.get(g.id) || 0, t.ahorro, { tipo: 'ahorro', abierto: true })))] : null,
    fijos ? h('a', { class: 't fila2', href: '#/analisis/fijos' }, chipCat({ fondo: 'var(--c-gris-f)', tinta: 'var(--c-gris-t)' }, 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4', 'p'),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Fijos y suscripciones'), h('span', { class: 'sub' }, plural(rec.aprobados.filter((r) => r.importe < 0).length, 'cargo'))), h('span', { class: 'der' }, eurosRedondo(fijos)), icono('M9.5 6 15.5 12l-6 6')) : null,
    h('label', { class: 't fila2' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Arrastrar lo que sobra'), h('span', { class: 'sub' }, 'Lo que sobra o falta pasa al mes siguiente')),
      h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: arrastre, 'aria-label': 'Arrastrar lo que sobra',
        onchange: async (e) => { await db.guardar('ajustes', { clave: 'arrastre', valor: e.target.checked }); refrescar(); } })),
  );
}
