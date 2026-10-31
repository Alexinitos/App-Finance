// B-026: bloqueo con PIN. Es una pantalla de privacidad: impide ver la app, no cifra la base de datos.
import * as db from './db.js';
import { h, poner } from './ui.js';

const ITER = 150000;
let abierto = false;
let ocultaDesde = null;

async function huella(pin, salHex) {
  const sal = Uint8Array.from(salHex.match(/../g), (x) => parseInt(x, 16));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: ITER }, base, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function tienePin() {
  return !!(await db.obtener('ajustes', 'pin'));
}

export async function establecerPin(pin) {
  if (!/^\d{4,6}$/.test(pin)) throw new Error('El PIN debe tener de 4 a 6 cifras');
  const sal = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await db.guardar('ajustes', { clave: 'pin', valor: { sal, largo: pin.length, huella: await huella(pin, sal) } });
}

export async function quitarPin() {
  await db.borrar('ajustes', 'pin');
}

export async function comprobarPin(pin) {
  const p = (await db.obtener('ajustes', 'pin'))?.valor;
  return !!p && (await huella(pin, p.sal)) === p.huella;
}

export async function minutosBloqueo() {
  return (await db.obtener('ajustes', 'bloqueoMin'))?.valor ?? 5;
}

// Muestra el teclado de PIN encima de todo hasta que se acierta.
export async function bloquear() {
  if (abierto || !(await tienePin())) return;
  abierto = true;
  document.documentElement.classList.add('bloqueada');
  let pin = '';
  let fallos = 0;
  const largo = (await db.obtener('ajustes', 'pin'))?.valor?.largo || 4;
  const puntos = h('div', { class: 'puntos', 'aria-live': 'polite' });
  const mensaje = h('p', { class: 'mensaje-pin', role: 'alert' });
  const capa = h('div', { class: 'capa-bloqueo', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Introduce tu PIN' },
    h('h1', {}, 'Finanzas'), h('p', { class: 'sec' }, 'Introduce tu PIN'), puntos, mensaje,
    h('div', { class: 'teclado' },
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((t) => t === ''
        ? h('span')
        : h('button', { type: 'button', class: 'tecla', 'aria-label': t === '⌫' ? 'Borrar' : t, onclick: () => pulsar(t) }, t))));
  const pintarPuntos = () => poner(puntos, Array.from({ length: largo }, (_, i) => h('span', { class: i < pin.length ? 'lleno' : '' })));
  async function pulsar(t) {
    if (t === '⌫') pin = pin.slice(0, -1);
    else if (pin.length < largo) pin += t;
    mensaje.textContent = '';
    pintarPuntos();
    if (pin.length < largo) return;
    if (await comprobarPin(pin)) {
      capa.remove();
      document.removeEventListener('keydown', teclado);
      document.documentElement.classList.remove('bloqueada');
      abierto = false;
    } else {
      fallos++;
      mensaje.textContent = fallos >= 5 ? 'PIN incorrecto. Si lo has olvidado, borra los datos del sitio y restaura una copia.' : 'PIN incorrecto';
      pin = '';
      pintarPuntos();
    }
  }
  const teclado = (e) => { if (/^\d$/.test(e.key)) pulsar(e.key); else if (e.key === 'Backspace') pulsar('⌫'); };
  document.addEventListener('keydown', teclado);
  pintarPuntos();
  document.body.append(capa);
}

// Bloquea al volver a la app tras N minutos fuera.
export function vigilar() {
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { ocultaDesde = Date.now(); return; }
    if (ocultaDesde && Date.now() - ocultaDesde >= (await minutosBloqueo()) * 60000) bloquear();
    ocultaDesde = null;
  });
}
