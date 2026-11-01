// B-030 / B-034: patrimonio por cuentas, evolución y objetivos.
import * as db from '../db.js';
import { cuentas, serieMensual, progresoObjetivo, TIPOS_CUENTA } from '../patrimonio.js';
import { h, poner, refrescar, icono, euros, eurosRedondo, nombreDia, hoyISO, leerEuros, MESES_LARGOS, enfocarSiTeclado } from '../ui.js';

const ICONO = {
  cuenta: ['M3.5 9.5 12 4l8.5 5.5M5.5 10v7M10 10v7M14 10v7M18.5 10v7M4 19.5h16', 'var(--azul-suave)', 'var(--azul)'],
  ahorro: ['M12 3.5l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9v-5l7-3Z', 'var(--verde-suave)', 'var(--verde)'],
  inversion: ['M3.5 17 9.5 11l4 4 7-7.5M15 7.5h5.5V13', '#F0E9FB', '#6B3FA0'],
};
const RANGOS = [['6m', '6 m', 6], ['1a', '1 a', 12], ['5a', '5 a', 60]];
const SVGNS = 'http://www.w3.org/2000/svg';

function grafica(puntos) {
  const W = 320, H = 120, P = 6;
  const vals = puntos.map((p) => p.total);
  const min = Math.min(...vals), max = Math.max(...vals);
  const rango = max - min || 1;
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, puntos.length - 1);
  const y = (v) => H - P - ((v - min) / rango) * (H - 2 * P - 10);
  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.total).toFixed(1)}`).join(' ');
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  s.setAttribute('class', 'grafica');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', `Evolución del patrimonio: de ${eurosRedondo(vals[0])} a ${eurosRedondo(vals[vals.length - 1])}`);
  const area = document.createElementNS(SVGNS, 'path');
  area.setAttribute('d', `${linea} L${x(puntos.length - 1)} ${H} L${x(0)} ${H}Z`);
  area.setAttribute('class', 'area');
  const l = document.createElementNS(SVGNS, 'path');
  l.setAttribute('d', linea);
  l.setAttribute('class', 'trazo');
  s.append(area, l);
  return s;
}

export async function pintar(raiz, [rangoParam] = []) {
  const hoy = hoyISO();
  const lista = await cuentas();
  const objetivos = await db.todos('objetivos');
  const rango = RANGOS.find((r) => r[0] === rangoParam) || RANGOS[1];
  const total = lista.reduce((s, c) => s + c.actual, 0);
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
    const nombre = h('input', { type: 'text', class: 'campo', placeholder: 'Nombre (Trade Republic, Natixis…)', 'aria-label': 'Nombre de la cuenta' });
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
    const [d, fondo, tinta] = ICONO[c.tipo] || ICONO.cuenta;
    const ic = h('span', { class: 'icono' }, icono(d));
    ic.style.background = fondo; ic.style.color = tinta;
    const sub = `${TIPOS_CUENTA[c.tipo]} · ${c.hasta ? (c.origen === 'banco' ? 'según el extracto del ' : 'al ') + nombreDia(c.hasta) : 'sin saldo'}`;
    return h('div', { class: 'fila cuenta', 'data-cuenta': c.id }, ic, h('span', { class: 'txt' }, h('span', { class: 'nom' }, c.nombre), h('span', { class: 'sub' }, sub)),
      h('span', { class: 'imp' }, euros(c.actual)),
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
    h('h1', {}, 'Patrimonio'),
    h('section', { class: 'tarjeta patrimonio' },
      h('span', { class: 'grande', id: 'total-patrimonio' }, eurosRedondo(total)),
      puntos.length > 1 ? h('span', { class: cambio >= 0 ? 'ingreso' : 'rojo' }, `${cambio >= 0 ? '+' : '−'}${eurosRedondo(Math.abs(cambio))} este mes`) : null,
      lista.length ? grafica(puntos) : null,
      h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Periodo' },
        RANGOS.map(([id, txt]) => h('a', { href: `#/patrimonio/${id}`, class: 'segmento', 'aria-current': id === rango[0] ? 'true' : null }, txt)))),
    h('div', { class: 'dia' }, 'Cuentas'),
    lista.length ? h('div', { class: 'lista' }, lista.map(filaCuenta)) : h('p', { class: 'vacio' }, 'Importa un extracto o añade una cuenta'),
    h('button', { type: 'button', class: 'enlace', onclick: formCuenta }, '+ Añadir cuenta (Trade Republic, Natixis…)'),
    zonaForm,
    h('div', { class: 'dia' }, 'Objetivos'),
    objetivos.map(filaObjetivo),
    h('button', { type: 'button', class: 'enlace', onclick: formObjetivo }, '+ Nuevo objetivo'),
  );
}
