// B-030 / B-034 / B-101 (v2.2): patrimonio. Dos vistas: Cuentas (saldos, evolución, objetivos) e Inversiones
// (cartera con precios de mercado, valor frente a aportado, reparto, posiciones, rentabilidad y proyección).
import * as db from '../db.js';
import { cuentas, serieMensual, progresoObjetivo, TIPOS_CUENTA } from '../patrimonio.js';
import { cartera, evolucion, tir, flujosDe, aportacionMensual, proyeccion, mesesHasta, ESCENARIOS } from '../inversiones.js';
import * as precios from '../precios.js';
import { numero } from '../vida.js';
import { h, poner, refrescar, icono, euros, eurosRedondo, nombreDia, hoyISO, leerEuros, MESES_LARGOS, enfocarSiTeclado, plural, info } from '../ui.js';

const ICONO = {
  cuenta: ['M3.5 9.5 12 4l8.5 5.5M5.5 10v7M10 10v7M14 10v7M18.5 10v7M4 19.5h16', 'azul'],
  ahorro: ['M12 3.5c3 3.8 5.5 6.6 5.5 9.5a5.5 5.5 0 0 1-11 0c0-2.9 2.5-5.7 5.5-9.5Z', 'verde'],
  inversion: ['M3.5 17 9.5 11l4 4 7-7.5M15 7.5h5.5V13', 'morado'],
};
const RANGOS = [['6m', '6 m', 6], ['1a', '1 a', 12], ['5a', '5 a', 60]];
const COLORES = ['var(--azul)', 'var(--c-ocre-t)', 'var(--c-naranja-t)', 'var(--c-rosa-t)', 'var(--c-verde-t)', 'var(--c-turquesa-t)', 'var(--c-gris-t)'];
const CLASE = { fondo: 'ETF', cripto: 'Cripto', accion: 'Acción', otro: 'Activo' };
const SVGNS = 'http://www.w3.org/2000/svg';
let escenario = 'media';
let pidiendo = false;

const svg = (tag, attrs = {}) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
const pct = (x, dec = 1) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(dec).replace('.', ',')} %`;
const participaciones = (n) => (n >= 1 ? n.toFixed(1) : n.toFixed(4)).replace('.', ',');

// Gráfica de una o dos series: [{ fecha, a, b? }]; a = línea con área, b = línea discontinua.
function grafica(puntos, etiqueta) {
  const W = 320, H = 120, P = 6;
  const vals = puntos.flatMap((p) => [p.a, p.b ?? p.a]);
  const min = Math.min(...vals), max = Math.max(...vals);
  const rango = max - min || 1;
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, puntos.length - 1);
  const y = (v) => H - P - ((v - min) / rango) * (H - 2 * P - 10);
  const linea = (k) => puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join(' ');
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafica', role: 'img', 'aria-label': etiqueta });
  const la = linea('a');
  s.append(svg('path', { d: `${la} L${x(puntos.length - 1)} ${H} L${x(0)} ${H}Z`, class: 'area' }));
  if (puntos.some((p) => p.b != null)) s.append(svg('path', { d: linea('b'), class: 'trazo-b' }));
  s.append(svg('path', { d: la, class: 'trazo' }));
  return s;
}

// Anillo de reparto.
function reparto(posiciones) {
  const r = 38, C = 2 * Math.PI * r;
  const s = svg('svg', { viewBox: '0 0 100 100', width: 92, height: 92, role: 'img', 'aria-label': 'Reparto: ' + posiciones.map((p) => `${p.nombre} ${Math.round(p.peso * 100)} %`).join(', ') });
  let acc = 0;
  posiciones.forEach((p, i) => {
    const len = p.peso * C;
    const c = svg('circle', { cx: 50, cy: 50, r, fill: 'none', 'stroke-width': 14, 'stroke-dasharray': `${Math.max(0.5, len - 1.5).toFixed(1)} ${C.toFixed(1)}`, 'stroke-dashoffset': (-acc).toFixed(1), transform: 'rotate(-90 50 50)' });
    c.style.stroke = COLORES[i % COLORES.length];
    s.append(c);
    acc += len;
  });
  return s;
}

export async function pintar(raiz, params = []) {
  const hoy = hoyISO();
  const ops = await db.todos('operaciones');
  const vista = params[0] === 'cuentas' || params[0] === 'inversiones' ? params[0] : ops.length ? 'inversiones' : 'cuentas';
  const rangoParam = vista === params[0] ? params[1] : params[0];
  const lista = await cuentas();
  const total = lista.reduce((s, c) => s + c.actual, 0);
  const pestañas = h('div', { class: 'segmentos pestañas-pat', role: 'tablist', 'aria-label': 'Vista' },
    [['cuentas', 'Cuentas'], ['inversiones', 'Inversiones']].map(([id, t]) => h('a', { href: `#/patrimonio/${id}`, role: 'tab', class: 'segmento', 'aria-selected': String(vista === id), 'aria-current': vista === id ? 'true' : null }, t)));
  const cabecera = h('div', { class: 'cabecera' }, h('h1', { class: 'titulo-pequeno' }, 'Patrimonio total'), pestañas);
  if (vista === 'inversiones') return pintarInversiones(raiz, { hoy, ops, lista, total, cabecera });
  return pintarCuentas(raiz, { hoy, lista, total, cabecera, rangoParam });
}

async function pintarInversiones(raiz, { hoy, ops, lista, total, cabecera }) {
  if (!ops.length) {
    return poner(raiz, cabecera, h('span', { class: 'cifra-mes', id: 'total-patrimonio' }, numero('patrimonio', Math.round(total / 100), (x) => eurosRedondo(Math.round(x) * 100))),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Aún no hay inversiones'), h('p', { class: 'sec' }, 'Importa la exportación de transacciones de Trade Republic (.csv) para ver tu cartera.'),
        h('a', { class: 'boton', href: '#/importar' }, 'Importar')));
  }
  const guardados = await precios.guardados();
  const { actuales, historicos } = precios.mapas(guardados);
  const c = cartera(ops, actuales);
  const ev = evolucion(ops, historicos, hoy, 7);
  if (ev.length) ev[ev.length - 1].valor = c.valor;
  const t = tir(flujosDe(ops), c.valor, hoy);
  const aporte = aportacionMensual(ops, hoy);
  const fechasPrecio = [...new Set(c.posiciones.filter((p) => p.fuente === 'mercado').map((p) => p.fechaPrecio))].sort();
  const estadoPrecio = h('p', { class: 'pie izq', id: 'estado-precios' },
    c.todosConMercado ? `Precios de mercado del ${nombreDia(fechasPrecio[0])}` : fechasPrecio.length ? 'Algunos activos con el precio de tu última compra' : 'Valor con el precio de tu última compra');

  // Precios: se piden al entrar (como mucho una vez por hora); si llegan nuevos, se repinta.
  const ids = c.posiciones.map((p) => p.isin);
  const primera = ops.map((o) => o.fecha).sort()[0];
  if (!pidiendo) {
    pidiendo = true;
    // B-162: si los precios tardan más de 300 ms, las cifras que dependen de ellos laten despacio.
    const respirar = setTimeout(() => document.querySelectorAll('#pantalla .posicion .imp, #valor-cartera, #ganancia').forEach((e) => e.classList.add('respira')), 300);
    precios.actualizar(ids, primera).then((r) => {
      clearTimeout(respirar);
      document.querySelectorAll('.respira').forEach((e) => e.classList.remove('respira'));
      pidiendo = false;
      if (r.actualizado && /^#\/patrimonio/.test(location.hash)) refrescar();
      else if (r.errores.general && document.body.contains(estadoPrecio)) estadoPrecio.textContent += ' · sin conexión con la fuente de precios';
    });
  }

  const [rn, rnombre, rv] = ESCENARIOS.find((e) => e[0] === escenario) || ESCENARIOS[1];
  const proy = aporte !== null ? proyeccion(c.valor, Math.max(0, aporte), rv, 10) : null;
  const objetivos = await db.todos('objetivos');

  poner(raiz,
    cabecera,
    h('section', { class: 'mes-cifra' },
      h('span', { class: 'cifra-mes', id: 'total-patrimonio' }, numero('patrimonio', Math.round(total / 100), (x) => eurosRedondo(Math.round(x) * 100))),
      h('span', { class: 'sec' }, 'Cartera ', h('b', { class: 'texto', id: 'valor-cartera' }, eurosRedondo(c.valor)), ' · ',
        h('b', { class: c.ganancia >= 0 ? 'ingreso' : 'rojo', id: 'ganancia' }, `${c.ganancia >= 0 ? '+' : '−'}${eurosRedondo(Math.abs(c.ganancia))} (${pct(c.rentabilidad)})`))),
    ev.length > 1 ? h('section', { class: 'tarjeta' },
      grafica(ev.map((p) => ({ a: p.valor, b: p.aportado })), `Cartera: valor ${eurosRedondo(c.valor)} frente a ${eurosRedondo(c.aportado)} aportados desde ${nombreDia(ev[0].fecha)}`),
      h('div', { class: 'leyenda' }, h('span', {}, h('i', { class: 'muestra-a' }), 'Valor'), h('span', {}, h('i', { class: 'muestra-b' }), `Aportado ${eurosRedondo(c.aportado)}`), h('span', { class: 'sec' }, `desde ${nombreDia(ev[0].fecha)}`))) : null,
    h('section', { class: 'tarjeta reparto' },
      h('span', { class: 'anillo-reparto' }, reparto(c.posiciones), h('b', {}, plural(c.posiciones.length, 'activo'))),
      h('div', { class: 'leyenda-reparto' }, c.posiciones.map((p, i) => {
        const punto = h('i');
        punto.style.background = COLORES[i % COLORES.length];
        return h('div', { class: 'linea' }, h('span', {}, punto, p.nombre), h('span', { class: 'sec' }, `${Math.round(p.peso * 100)} %`));
      }))),
    h('div', { class: 'lista posiciones' }, c.posiciones.map((p) => h('div', { class: 'fila posicion', 'data-isin': p.isin },
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, p.nombre), h('span', { class: 'sub' }, `${CLASE[p.clase] || 'Activo'} · ${participaciones(p.participaciones)} · coste ${eurosRedondo(p.coste)}`)),
      h('span', { class: 'imp' }, eurosRedondo(p.valor ?? 0)),
      p.rentabilidad != null ? h('span', { class: 'insignia ' + (p.rentabilidad >= 0 ? 'sube' : 'baja') }, pct(p.rentabilidad)) : null))),
    estadoPrecio,
    h('section', { class: 'tarjeta cifras-inv' },
      h('div', {}, h('span', { class: 'sec' }, 'Rentab. anual', info('Tasa interna de rentabilidad (TIR): tiene en cuenta cuándo aportaste cada euro.')), h('b', { id: 'tir' }, t == null ? '—' : pct(t))),
      h('div', {}, h('span', { class: 'sec' }, 'Aportas al mes'), h('b', {}, aporte == null ? '—' : eurosRedondo(aporte))),
      h('div', {}, h('span', { class: 'sec' }, 'Comisiones'), h('b', {}, eurosRedondo(c.posiciones.reduce((s, p) => s + p.comisiones, 0))))),
    // B-038: proyección y objetivos.
    h('section', { class: 'tarjeta proyeccion' },
      h('div', { class: 'linea' }, h('h2', {}, '¿Y si sigo así?'), info('Supone que aportas lo mismo cada mes y una rentabilidad anual fija. No es una predicción.')),
      h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Escenario' }, ESCENARIOS.map(([id, nombre, r]) => h('button', { type: 'button', 'aria-pressed': String(id === rn),
        onclick: () => { escenario = id; refrescar(); } }, `${nombre} ${Math.round(r * 100)} %`))),
      proy ? [
        h('div', { class: 'linea' }, h('span', { class: 'sec' }, 'En 5 años'), h('b', { id: 'proy-5' }, eurosRedondo(proy[4].valor))),
        h('div', { class: 'linea' }, h('span', { class: 'sec' }, 'En 10 años'), h('b', { id: 'proy-10' }, eurosRedondo(proy[9].valor))),
        h('p', { class: 'pie izq' }, `Con ${eurosRedondo(aporte)} al mes y un ${Math.round(rv * 100)} % anual (${rnombre.toLowerCase()}). Aportarías ${eurosRedondo(proy[9].aportado)} más.`),
        objetivos.map((o) => {
          const p = progresoObjetivo(o, lista, hoy);
          const meses = mesesHasta(o.meta, p.actual, Math.max(0, aporte), rv);
          const llega = meses === null ? null : new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 1 + meses, 1));
          return h('div', { class: 'linea objetivo-proy' }, h('span', {}, o.nombre),
            h('b', {}, meses === 0 ? '¡Conseguido!' : llega ? `${MESES_LARGOS[llega.getUTCMonth()].toLowerCase()} ${llega.getUTCFullYear()}` : 'más de 50 años'));
        }),
      ] : h('p', { class: 'sec' }, 'Hacen falta al menos 3 meses de aportaciones para proyectar.')),
  );
}

async function pintarCuentas(raiz, { hoy, lista, total, cabecera, rangoParam }) {
  const objetivos = await db.todos('objetivos');
  const rango = RANGOS.find((r) => r[0] === rangoParam) || RANGOS[1];
  const puntos = serieMensual(lista, hoy, rango[2]);
  const mesAnterior = puntos.length > 1 ? puntos[puntos.length - 2].total : total;
  const cambio = total - mesAnterior;

  // Formularios
  const zonaForm = h('div', { class: 'zona' });
  function formSaldo(c) {
    const imp = h('input', { type: 'text', inputmode: 'decimal', class: 'campo', placeholder: 'Saldo actual', 'aria-label': `Saldo de ${c.nombre}` });
    const fecha = h('input', { type: 'date', class: 'campo', value: hoy, 'aria-label': 'Fecha del saldo' });
    const msg = h('p', { class: 'mensaje', role: 'alert' });
    poner(zonaForm, h('div', { class: 'tarjeta nueva' }, h('h2', {}, c.nombre), imp, fecha, msg,
      h('button', { type: 'button', class: 'boton', onclick: async () => {
        const v = leerEuros(imp.value.replace(/^-/, ''));
        if (v === null) { msg.textContent = 'Importe no válido'; return; }
        const signo = imp.value.trim().startsWith('-') ? -1 : 1;
        await db.guardar('saldos', { id: `${c.id}|${fecha.value}`, cuenta: c.id, fecha: fecha.value, saldo: signo * v });
        refrescar();
      } }, 'Guardar saldo')));
    enfocarSiTeclado(imp);
  }
  function formCuenta() {
    const nombre = h('input', { type: 'text', class: 'campo', placeholder: 'Nombre (Natixis, otra cuenta…)', 'aria-label': 'Nombre de la cuenta' });
    const tipo = h('select', { class: 'campo', 'aria-label': 'Tipo de cuenta' }, Object.entries(TIPOS_CUENTA).map(([k, v]) => h('option', { value: k, selected: k === 'ahorro' }, v)));
    poner(zonaForm, h('div', { class: 'tarjeta nueva' }, h('h2', {}, 'Nueva cuenta'), nombre, tipo,
      h('div', { class: 'chips' }, ['Trade Republic · ahorro', 'Trade Republic · inversión', 'Natixis'].map((n) => h('button', { type: 'button', class: 'chip', onclick: () => {
        nombre.value = n; tipo.value = /inversi/i.test(n) ? 'inversion' : 'ahorro';
      } }, n))),
      h('button', { type: 'button', class: 'boton', onclick: async () => {
        const n = nombre.value.trim();
        if (!n) return;
        await db.guardar('cuentas', { id: 'c' + Date.now(), nombre: n, tipo: tipo.value, orden: lista.length });
        refrescar();
      } }, 'Añadir cuenta')));
  }
  function formObjetivo() {
    const nombre = h('input', { type: 'text', class: 'campo', placeholder: 'Entrada de vivienda', 'aria-label': 'Nombre del objetivo' });
    const meta = h('input', { type: 'text', inputmode: 'decimal', class: 'campo', placeholder: 'Importe objetivo', 'aria-label': 'Importe objetivo' });
    const fecha = h('input', { type: 'month', class: 'campo', 'aria-label': 'Fecha objetivo (opcional)' });
    const marcas = lista.map((c) => h('label', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, c.nombre)),
      h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', value: c.id, checked: c.tipo !== 'cuenta', 'aria-label': `Cuenta ${c.nombre} para el objetivo` })));
    const msg = h('p', { class: 'mensaje', role: 'alert' });
    poner(zonaForm, h('div', { class: 'tarjeta nueva' }, h('h2', {}, 'Nuevo objetivo'), nombre, meta, fecha,
      h('span', { class: 'sec' }, 'Cuentas que cuentan para el objetivo'), h('div', { class: 'lista' }, marcas), msg,
      h('button', { type: 'button', class: 'boton', onclick: async () => {
        const v = leerEuros(meta.value);
        if (!nombre.value.trim() || !v) { msg.textContent = 'Pon nombre e importe'; return; }
        const elegidas = marcas.map((m) => m.querySelector('input')).filter((i) => i.checked).map((i) => i.value);
        await db.guardar('objetivos', { id: 'o' + Date.now(), nombre: nombre.value.trim(), meta: v, fecha: fecha.value || null, cuentas: elegidas });
        refrescar();
      } }, 'Crear objetivo')));
  }

  const filaCuenta = (c) => {
    const [d, tono] = ICONO[c.tipo] || ICONO.cuenta;
    const ic = h('span', { class: 'icono' }, icono(d));
    ic.style.background = `var(--c-${tono}-f)`; ic.style.color = `var(--c-${tono}-t)`;
    const sub = c.origen === 'cartera' ? `Inversión · ${c.todosConMercado ? 'a precio de mercado' : 'al precio de compra'}`
      : `${TIPOS_CUENTA[c.tipo]} · ${c.hasta ? (c.origen === 'banco' ? 'según el extracto del ' : 'al ') + nombreDia(c.hasta) : 'sin saldo'}`;
    const cuerpo = [ic, h('span', { class: 'txt' }, h('span', { class: 'nom' }, c.nombre), h('span', { class: 'sub' }, sub)), h('span', { class: 'imp' }, euros(c.actual))];
    if (c.origen === 'cartera') return h('a', { class: 'fila cuenta', href: '#/patrimonio/inversiones', 'data-cuenta': c.id }, ...cuerpo);
    return h('div', { class: 'fila cuenta', 'data-cuenta': c.id }, ...cuerpo,
      c.origen === 'manual' ? h('button', { type: 'button', class: 'enlace', 'aria-label': `Actualizar saldo de ${c.nombre}`, onclick: () => formSaldo(c) }, 'Saldo') : null);
  };

  const filaObjetivo = (o) => {
    const p = progresoObjetivo(o, lista, hoy);
    const barra = h('div', { class: 'barra-pres' }, h('div'));
    barra.style.background = 'var(--verde-suave)';
    barra.firstChild.style.width = Math.round(p.fraccion * 100) + '%';
    barra.firstChild.style.background = 'var(--verde)';
    const [a, m] = (o.fecha || '').split('-').map(Number);
    return h('div', { class: 'tarjeta objetivo' },
      h('div', { class: 'linea' }, h('b', {}, o.nombre), h('span', { class: 'sec' }, Math.round(p.fraccion * 100) + ' %')),
      barra,
      h('span', { class: 'sec' }, p.falta ? `Faltan ${eurosRedondo(p.falta)} de ${eurosRedondo(o.meta)}` + (p.porMes ? ` · ${eurosRedondo(p.porMes)} al mes hasta ${MESES_LARGOS[m - 1].toLowerCase()} ${a}` : '') : '¡Conseguido!'),
      h('button', { type: 'button', class: 'enlace peligro-txt', 'aria-label': `Borrar objetivo ${o.nombre}`, onclick: async () => { await db.borrar('objetivos', o.id); refrescar(); } }, 'Borrar'));
  };

  poner(raiz,
    cabecera,
    h('section', { class: 'mes-cifra' },
      h('span', { class: 'cifra-mes', id: 'total-patrimonio' }, numero('patrimonio', Math.round(total / 100), (x) => eurosRedondo(Math.round(x) * 100))),
      puntos.length > 1 ? h('span', { class: cambio >= 0 ? 'ingreso' : 'rojo' }, `${cambio >= 0 ? '+' : '−'}${eurosRedondo(Math.abs(cambio))} este mes`) : null),
    lista.length ? h('section', { class: 'tarjeta' }, grafica(puntos.map((p) => ({ a: p.total })), `Evolución del patrimonio: de ${eurosRedondo(puntos[0].total)} a ${eurosRedondo(puntos[puntos.length - 1].total)}`),
      h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Periodo' },
        RANGOS.map(([id, txt]) => h('a', { href: `#/patrimonio/cuentas/${id}`, class: 'segmento', 'aria-current': id === rango[0] ? 'true' : null }, txt)))) : null,
    h('div', { class: 'dia' }, 'Cuentas'),
    lista.length ? h('div', { class: 'lista' }, lista.map(filaCuenta)) : h('p', { class: 'vacio' }, 'Importa un extracto o añade una cuenta'),
    h('button', { type: 'button', class: 'enlace', onclick: formCuenta }, '+ Añadir cuenta (Trade Republic, Natixis…)'),
    zonaForm,
    h('div', { class: 'dia' }, 'Objetivos'),
    objetivos.map(filaObjetivo),
    h('button', { type: 'button', class: 'enlace', onclick: formObjetivo }, '+ Nuevo objetivo'),
  );
}
