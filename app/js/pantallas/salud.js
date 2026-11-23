// B-148 / B-149: Salud financiera (#/salud/<origen>). Diseño elegido: docs/diseno/salud_*.
// Cifra, nivel, evolución y barra; componentes; alerta «Resiliencia baja»; «Qué pasaría si» (lista + simulador);
// hoja «Tus deudas» con Deshacer; y el caso sin datos. El cálculo está en salud.js (aquí solo se pinta).
import { salud, ajustesSalud, guardarAjustesSalud, TIPOS_DEUDA } from '../saludDatos.js';
import { puntuar, nivelDe } from '../salud.js';
import { mensual } from '../perspectivas.js';
import { h, poner, icono, eurosRedondo, anillo, abrirHoja, segmentado, avisar, refrescar, chipCat, MESES_LARGOS, hoyISO } from '../ui.js';
import { contar } from '../motion.js';

const COLOR = { bien: 'var(--verde)', atencion: 'var(--c-ocre-t)', mal: 'var(--rojo)' };
const NOMBRE_NIVEL = { bien: 'Bien', atencion: 'Atención', mal: 'Mal' };
const CHEVRON = 'M9.5 6 15.5 12l-6 6';
const ATRAS = 'M14.5 6 8.5 12l6 6';
// La CSP no deja atributos style: el color se pone por el CSSOM.
const teñir = (el, color) => { el.style.color = color; return el; };
const pct = (x) => `${Math.round(x * 100)} %`;
const meses1 = (x) => (Math.round(x * 10) / 10).toLocaleString('es-ES');
// Pestaña del simulador para cada componente.
const SIM_DE = { gastar: 'gasto', colchon: 'colchon', largo: 'ahorro', fijos: 'fijos' };
// Nombres cortos de la lista (como en el diseño).
const CORTO = { gastar: 'Gastos' };
const COMP_DE = { gasto: 'gastar', colchon: 'colchon', ahorro: 'largo', fijos: 'fijos' };

export async function pintar(raiz, [origen = 'inicio'] = []) {
  const s = await salud();
  const { r, e } = s;
  const volver = origen === 'analisis' ? ['#/analisis', 'Análisis'] : ['#/inicio', 'Inicio'];
  const cab = [
    h('div', { class: 'sal-cab' },
      h('a', { class: 'sal-volver', href: volver[0] }, icono(ATRAS), volver[1]),
      h('button', { type: 'button', class: 'sal-info', 'aria-label': 'Cómo se calcula', onclick: explicar }, icono('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 7.5h.01'))),
    h('h1', { class: 'sal-titulo' }, 'Salud financiera'),
  ];

  if (r.sinDatos) {
    const n = r.meses || 0;
    return poner(raiz, ...cab,
      h('section', { class: 'sal-vacio', id: 'salud-sin-datos' },
        anillo({ tam: 128, grosor: 12, fraccion: 0, pista: 'var(--pista)', contenido: h('span', { class: 'sal-guion' }) }),
        h('div', {}, h('b', {}, r.sinDatos), h('p', { class: 'sec' }, n ? `Tienes ${n === 1 ? '1 mes cerrado importado' : `${n} meses cerrados importados`}` : 'Aún no tienes meses cerrados importados'))),
      h('a', { class: 'boton', href: '#/importar' }, 'Importar meses anteriores'));
  }

  // Evolución: la línea de los últimos meses y la diferencia con hace un mes.
  const serie = s.evolucion.map((x) => x.total);
  serie[serie.length - 1] = r.total;
  const previo = serie.length >= 2 ? serie[serie.length - 2] : null;
  const dif = previo == null ? null : r.total - previo;
  const nivel = r.nivel;
  const cifra = h('span', { class: 'sal-cifra num', id: 'salud-total' }, String(r.total));

  const barra = h('div', { class: 'sal-escala', role: 'img', 'aria-label': `${r.total} de 100` }, h('span', { class: 'sal-marca' }));
  barra.firstChild.style.left = `calc(${r.total}% - 7px)`;

  const alerta = r.resiliencia.baja ? h('section', { class: 'sal-alerta', id: 'resiliencia', role: 'status' },
    icono('M12 9v4M12 16.5h.01M10.3 4.2 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z'),
    h('span', {}, h('b', {}, 'Resiliencia baja'), h('span', {}, r.resiliencia.motivos.join(' · ')))) : null;

  const filas = r.componentes.map((c) => {
    const punto = h('span', { class: 'sal-punto' + (c.estado === 'falta' ? ' falta' : '') });
    if (c.estado !== 'falta') punto.style.background = COLOR[c.estado];
    const marcar = c.id === 'deuda' && c.estado === 'falta';
    const accion = c.id === 'deuda' ? () => deudas() : c.id === 'planificar' ? null : () => simular(SIM_DE[c.id]);
    const atrib = { class: 'sal-fila', 'data-comp': c.id, 'data-estado': c.estado };
    const hijos = [punto, h('span', { class: 'sal-nom' }, CORTO[c.id] || c.nombre), h('span', { class: 'sal-valor num' + (marcar ? ' marcar' : '') }, valorDe(c)), h('span', { class: 'sal-chev' }, icono(CHEVRON))];
    return accion ? h('button', { type: 'button', ...atrib, onclick: accion }, ...hijos) : h('a', { ...atrib, href: '#/presupuesto' }, ...hijos);
  });

  const pal = s.palancas.slice(0, 3);
  const hasta = pal.length ? pal[0].puntos : 0;
  const lista = h('div', { class: 'sal-palancas', hidden: true }, pal.map((p) => h('button', { type: 'button', class: 'sal-palanca', 'data-palanca': p.id, onclick: () => simular(p.sim, p.valor) },
    h('span', { class: 'txt' }, h('span', { class: 'nom' }, p.texto), p.cifra == null ? null : h('span', { class: 'sub num' }, p.id === 'colchon' ? `faltan ${eurosRedondo(p.cifra)}` : `${eurosRedondo(p.cifra)} al mes`)),
    h('span', { class: 'sal-mas num' }, `+${p.puntos}`), h('span', { class: 'sal-chev' }, icono(CHEVRON)))),
  h('p', { class: 'sal-pie' }, 'Simulación con tus datos; no es asesoramiento financiero'));
  const flecha = h('span', { class: 'sal-chev gira' }, icono('M6 9.5 12 15.5l6-6'));
  const cabPal = h('button', { type: 'button', class: 'sal-qps', 'aria-expanded': 'false', onclick: () => {
    const abierto = lista.hidden;
    lista.hidden = !abierto;
    cabPal.setAttribute('aria-expanded', String(abierto));
    flecha.classList.toggle('abierto', abierto);
  } }, h('span', { class: 'nom' }, 'Qué pasaría si'), pal.length ? h('span', { class: 'sal-hasta num' }, `hasta +${hasta}`) : h('span', { class: 'sec' }, 'Nada que mejorar'), flecha);

  poner(raiz, ...cab,
    h('section', { class: 'sal-cabeza' },
      h('div', { class: 'sal-fila-cifra' },
        h('span', { class: 'sal-bloque' }, cifra, teñir(h('b', { class: 'sal-nivel', id: 'salud-nivel' }, NOMBRE_NIVEL[nivel]), COLOR[nivel])),
        h('span', { class: 'sal-evol' }, linea(serie), dif == null ? null : h('span', { class: 'sec num' }, dif === 0 ? 'igual que hace un mes' : `${dif > 0 ? '▲' : '▼'} ${Math.abs(dif)} en un mes`))),
      barra),
    alerta,
    h('section', { class: 't sal-lista', id: 'salud-componentes', 'data-cascada': '' }, filas),
    h('section', { class: 't sal-qps-caja', id: 'que-pasaria' }, cabPal, lista),
    h('p', { class: 'sal-calculado' }, `Calculado con ${r.usados} de ${r.de}`));
  requestAnimationFrame(() => contar(cifra, 0, r.total, { formato: (n) => String(Math.round(n)) }));

  function valorDe(c) {
    const v = c.valor;
    if (c.id === 'gastar') return v.mesesRojo >= 3 ? `${v.mesesRojo} meses en rojo` : v.tasa >= 0 ? `ahorras el ${pct(v.tasa)}` : `gastas el ${pct(-v.tasa)} de más`;
    if (c.id === 'colchon') return `${meses1(v.meses)} de ${v.objetivo} meses`;
    if (c.id === 'largo' || c.id === 'fijos') return pct(v.pct);
    if (c.id === 'deuda') return c.estado === 'falta' ? 'Marcar' : v.sinDeudas ? 'Sin deudas' : pct(v.pct);
    return v.presupuesto ? `${v.mesesDentro} de 3 meses` : 'Sin presupuesto';
  }

  // Simulador: una cifra con un deslizador; el indicador se recalcula al momento.
  function simular(pestana = 'colchon', valorInicial = null) {
    const conf = {
      colchon: { campo: 'efectivo', min: 0, max: Math.max(1000, e.objetivoColchon * 2 * e.gastoColchon), etiqueta: 'Si tu colchón fuera de',
        extra: (v) => (e.gastoColchon > 0 ? ` · ${meses1(v / e.gastoColchon)} meses` : ''), fin: (m) => `${eurosRedondo(m)} · ${e.objetivoColchon * 2} meses` },
      gasto: { campo: 'gasto', min: Math.round(e.gasto * 0.5), max: Math.round(Math.max(e.gasto, e.ingreso) * 1.2), etiqueta: 'Si gastaras al mes', extra: () => '', fin: eurosRedondo },
      ahorro: { campo: 'aportacion', min: 0, max: Math.max(Math.round(e.ingreso * 0.3), e.aportacion), etiqueta: 'Si apartaras al mes para el largo plazo', extra: () => '', fin: eurosRedondo },
      fijos: { campo: 'fijos', min: 0, max: Math.max(e.ingreso, e.fijos), etiqueta: 'Si tus fijos fueran al mes', extra: () => '', fin: eurosRedondo },
    };
    let tab = pestana;
    let valor = valorInicial;
    abrirHoja((cerrar) => {
      const cuerpo = h('div', { class: 'sal-sim' });
      const pintarSim = () => {
        const c = conf[tab];
        const hoy = e[c.campo];
        if (valor == null) valor = hoy;
        const rango = h('input', { type: 'range', min: String(c.min), max: String(c.max), step: '1000', value: String(valor), 'aria-label': c.etiqueta, id: 'sim-rango' });
        const cifraSim = h('span', { class: 'sal-sim-cifra num' });
        const anillos = h('div', { class: 'sal-anillos' });
        const comp = h('div', { class: 'sal-comp' });
        const marca = h('span', { class: 'sal-hoy' });
        marca.style.left = `${((hoy - c.min) / Math.max(1, c.max - c.min)) * 100}%`;
        const actualizar = () => {
          valor = Number(rango.value);
          rango.style.setProperty('--lleno', `${((valor - c.min) / Math.max(1, c.max - c.min)) * 100}%`);
          poner(cifraSim, eurosRedondo(valor), h('small', {}, c.extra(valor)));
          const n = puntuar({ ...e, [c.campo]: valor });
          const d = n.total - r.total;
          poner(anillos,
            h('span', { class: 'sal-anillo-hoy' }, anillo({ tam: 64, grosor: 7, fraccion: r.total / 100, color: COLOR[r.nivel], pista: 'var(--pista)', contenido: h('b', { class: 'num' }, String(r.total)) }), h('span', { class: 'sec' }, 'Hoy')),
            h('span', { class: 'sal-chev' }, icono(CHEVRON)),
            h('span', { class: 'sal-anillo-nuevo' }, anillo({ tam: 96, grosor: 10, fraccion: n.total / 100, color: COLOR[n.nivel], pista: 'var(--pista)', contenido: h('b', { class: 'num', id: 'sim-total' }, String(n.total)) }),
              teñir(h('b', { class: 'sal-dif', id: 'sim-dif' }, `${d > 0 ? '+' : d < 0 ? '−' : ''}${d ? Math.abs(d) : 'Igual'} · ${NOMBRE_NIVEL[n.nivel]}`), COLOR[n.nivel])));
          const antes = r.componentes.find((x) => x.id === COMP_DE[tab]);
          const despues = n.componentes.find((x) => x.id === COMP_DE[tab]);
          const tira = h('span', { class: 'sal-tira' });
          const t1 = h('span'); t1.style.width = Math.min(antes.puntos, despues.puntos) + '%'; t1.style.background = COLOR[antes.estado] || 'var(--sec)';
          const t2 = h('span'); t2.style.width = Math.abs(despues.puntos - antes.puntos) + '%'; t2.style.background = despues.puntos >= antes.puntos ? 'var(--verde)' : 'var(--rojo)';
          tira.append(t1, t2);
          poner(comp, h('span', { class: 'sal-comp-fila' }, h('span', {}, CORTO[antes.id] || antes.nombre), h('b', { class: 'num' }, `${antes.puntos} → ${despues.puntos}`)), tira);
        };
        rango.addEventListener('input', actualizar);
        poner(cuerpo,
          segmentado([['colchon', 'Colchón'], ['gasto', 'Gasto'], ['ahorro', 'Ahorro'], ['fijos', 'Fijos']], tab, (k) => { tab = k; valor = null; pintarSim(); }, { etiqueta: 'Qué cifra cambiar' }),
          h('div', { class: 'sal-sim-txt' }, h('span', { class: 'rot' }, c.etiqueta), cifraSim),
          h('div', { class: 'sal-rango' }, rango, marca),
          h('div', { class: 'sal-escala-txt num' }, h('span', {}, eurosRedondo(c.min)), h('span', {}, `hoy ${eurosRedondo(hoy)}`), h('span', {}, c.fin(c.max))),
          anillos, comp);
        actualizar();
      };
      pintarSim();
      return [
        h('div', { class: 'cab' }, h('button', { type: 'button', onclick: () => { valor = null; pintarSim(); } }, 'Restablecer'), h('b', {}, 'Qué pasaría si'),
          h('button', { type: 'button', class: 'ok', onclick: () => cerrar() }, 'Cerrar')),
        cuerpo,
        h('p', { class: 'sal-pie' }, 'Simulación con tus datos; no es asesoramiento financiero'),
      ];
    }, { etiqueta: 'Qué pasaría si' });
  }

  async function deudas() { if (await abrirDeudas(s)) refrescar(); }
}

// Hoja «Tus deudas» (también desde Análisis › Fijos). Devuelve true si se guardó.
export async function abrirDeudas(s) {
  const previo = await ajustesSalud();
  const marcadas = { ...previo.deudas };
  let sinDeudas = previo.sinDeudas;
  const cargos = s.datos.recurrentes.filter((r) => r.importe < 0);
  const ingreso = s.e?.ingreso || 0;
  const pie = h('p', { class: 'sal-cuotas num', id: 'cuotas-deuda' });
  const pintarPie = () => {
    const cuotas = cargos.filter((r) => marcadas[r.id]).reduce((x, r) => x - mensual(r), 0);
    pie.textContent = sinDeudas ? 'Sin deudas' : `Cuotas de deuda: ${eurosRedondo(cuotas)}${ingreso ? ` · ${pct(cuotas / ingreso)} de lo que ingresas` : ''}`;
  };
  const selects = [];
  const ok = await abrirHoja((cerrar) => {
    const filas = cargos.map((r) => {
      const c = s.datos.mapa?.get(r.categoria);
      const sel = h('select', { class: 'sal-tipo-deuda', 'aria-label': `${r.nombre}: tipo de deuda`, 'data-id': r.id,
        onchange: () => { if (sel.value) marcadas[r.id] = sel.value; else delete marcadas[r.id]; sel.dataset.tipo = sel.value; if (sel.value) { sinDeudas = false; interruptor.checked = false; } pintarPie(); } },
      h('option', { value: '' }, 'No es deuda'), Object.entries(TIPOS_DEUDA).map(([k, v]) => h('option', { value: k, selected: marcadas[r.id] === k }, v)));
      sel.dataset.tipo = marcadas[r.id] || '';
      selects.push(sel);
      const dia = r.proxima ? Number(r.proxima.slice(8)) : null;
      return h('div', { class: 'sal-deuda' }, chipCat(c || null, c?.icono, 'p'),
        h('span', { class: 'txt' }, h('span', { class: 'nom' }, r.nombre), h('span', { class: 'sub num' }, `${eurosRedondo(-mensual(r))}${dia ? ` · día ${dia}` : ''}`)), sel);
    });
    const interruptor = h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: sinDeudas, 'aria-label': 'No tengo deudas',
      onchange: () => { sinDeudas = interruptor.checked; if (sinDeudas) { for (const k of Object.keys(marcadas)) delete marcadas[k]; for (const x of selects) { x.value = ''; x.dataset.tipo = ''; } } pintarPie(); } });
    pintarPie();
    return [
      h('div', { class: 'cab' }, h('button', { type: 'button', onclick: () => cerrar(false) }, 'Cancelar'), h('b', {}, 'Tus deudas'),
        h('button', { type: 'button', class: 'ok', id: 'guardar-deudas', onclick: () => cerrar(true) }, 'Guardar')),
      h('p', { class: 'sec sal-pregunta' }, 'De tus cargos fijos, ¿cuáles son deuda?'),
      cargos.length ? h('div', { class: 'sal-deudas' }, filas) : h('p', { class: 'sec' }, 'Aún no hay cargos fijos confirmados.'),
      h('label', { class: 'sal-sin-deudas' }, h('span', {}, 'No tengo deudas'), interruptor),
      pie,
    ];
  }, { etiqueta: 'Tus deudas' });
  if (!ok) return false;
  await guardarAjustesSalud({ sinDeudas, deudas: marcadas });
  avisar('Deudas guardadas', { accion: 'Deshacer', alPulsar: async () => { await guardarAjustesSalud(previo); refrescar(); } });
  return true;
}

// Línea de evolución (solo los meses con dato) con un punto al final.
function linea(serie) {
  const W = 84;
  const H = 26;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('aria-hidden', 'true');
  serie = serie.filter((v) => v != null); // los meses sin datos no ocupan sitio
  const vals = serie;
  if (vals.length < 2) return svg;
  const min = Math.min(...vals) - 5;
  const max = Math.max(...vals) + 5;
  const x = (i) => 3 + (i * (W - 6)) / (serie.length - 1);
  const y = (v) => H - 3 - ((v - min) / Math.max(1, max - min)) * (H - 6);
  let d = '';
  serie.forEach((v, i) => { d += `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; });
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'var(--azul)'); p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  const c = document.createElementNS(NS, 'circle');
  c.setAttribute('cx', x(serie.length - 1)); c.setAttribute('cy', y(serie[serie.length - 1])); c.setAttribute('r', '3'); c.setAttribute('fill', 'var(--azul)');
  svg.append(p, c);
  return svg;
}

// ⓘ: cómo se calcula (componentes, pesos, umbrales y de dónde salen).
function explicar() {
  abrirHoja((cerrar) => [
    h('div', { class: 'cab' }, h('span'), h('b', {}, 'Cómo se calcula'), h('button', { type: 'button', class: 'ok', onclick: () => cerrar() }, 'Cerrar')),
    h('div', { class: 'sal-explica' },
      h('p', {}, 'Con tus 3 últimos meses cerrados. Cada parte puntúa de 0 a 100 y el total es la media con estos pesos:'),
      h('ul', {},
        h('li', {}, h('b', {}, 'Gastos (30). '), 'Lo que ahorras de lo que ingresas, los meses en rojo de los últimos 6 y los días en descubierto. 3 o más meses en rojo es mal (criterio de la FCA británica).'),
        h('li', {}, h('b', {}, 'Colchón (30). '), 'Meses de gasto que cubre tu efectivo. Bien desde 3 meses (6 si tus ingresos varían mucho); menos de una semana es grave (FCA, Reserva Federal, Finanzas para todos).'),
        h('li', {}, h('b', {}, 'Ahorro a largo plazo (15). '), 'Lo que apartas a Ahorro e inversión, sin el fondo de emergencia. Bien desde el 10 % de lo que ingresas.'),
        h('li', {}, h('b', {}, 'Peso de los fijos (10). '), 'Cargos fijos sobre lo que ingresas. Bien hasta el 50 %.'),
        h('li', {}, h('b', {}, 'Deuda (10). '), 'Cuotas sobre lo que ingresas. Mal por encima del 40 % (Finanzas para todos). Si no las marcas, no cuenta.'),
        h('li', {}, h('b', {}, 'Planificar (5). '), 'Tener presupuesto y cumplirlo.')),
      h('p', {}, 'Bien desde 80, atención de 40 a 79 y mal por debajo de 40. La alerta «Resiliencia baja» sale aparte si se cumple algún criterio de la FCA.'),
      h('p', { class: 'sec' }, 'Se calcula en este dispositivo. No es asesoramiento financiero.')),
  ], { etiqueta: 'Cómo se calcula' });
}

// Para los accesos (Inicio y Análisis): el mes anterior por su nombre.
export const mesAnterior = (hoy = hoyISO()) => { const m = Number(hoy.slice(5, 7)); return MESES_LARGOS[(m + 10) % 12].toLowerCase(); };
export { nivelDe };
