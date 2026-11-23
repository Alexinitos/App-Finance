// v2.8 «Más viva» (docs/plan_v2.8_motions.md): reglas comunes de los motions de entrada, con motion.js.
// 1. Las entradas (cascada, barras que crecen, trazos, cifras desde 0) solo la primera vez por sesión en cada ruta.
// 2. Nunca hacen esperar: si la pantalla tardó más de 100 ms en prepararse, se queda quieta.
// 3. Un toque corta lo que esté en marcha. 4. Solo transform, opacity y trazos; la cascada, 8 elementos como mucho.
// 5. «Reducir movimiento»: motion.js deja solo fundidos de 120 ms. Con importes ocultos no se cuenta.
import { animar, enFila, contar, odometro, dibujar, menosMovimiento, TIEMPOS } from './motion.js';
import { importesOcultos, h } from './ui.js';

const vistas = new Set(); // rutas que ya han hecho su entrada en esta sesión
let quieta = false; // la pantalla actual tardó en prepararse o ya se vio: sin entradas
let lenta = false; // la pantalla actual tardó más de 100 ms: nada se anima

// app.js la llama al colocar cada pantalla. Devuelve si hay entrada (primera vez y rápida).
export function empezarRuta(ruta, { rapida = true } = {}) {
  const primera = !vistas.has(ruta);
  vistas.add(ruta);
  quieta = !primera || !rapida;
  lenta = !rapida;
  return !quieta;
}
export const primeraVez = (ruta) => { const p = !vistas.has(ruta); vistas.add(ruta); return p; };
export const hayEntrada = () => !quieta;

const MAX_CASCADA = 8;

// Entrada de la pantalla recién colocada: cascada de tarjetas o filas, barras finas que crecen y trazos.
// Marcas: [data-cascada] (sus hijos en cascada; si no hay, los hijos directos de la pantalla), [data-trazo], .barra-fina.
export function entrada(raiz, { cascada = true, retraso = 0 } = {}) {
  if (quieta || !raiz) return [];
  const anims = [];
  if (cascada) {
    const marcadas = raiz.querySelectorAll('[data-cascada]');
    const els = marcadas.length ? [...marcadas].flatMap((c) => [...c.children]) : [...raiz.children];
    const visibles = els.filter((e) => !e.hidden && e.offsetParent !== null).slice(0, MAX_CASCADA);
    anims.push(...enFila(visibles, { dy: 8, w: retraso + 120, escalon: TIEMPOS.escalon }));
  }
  anims.push(...crecerBarras(raiz, retraso + 260));
  for (const c of raiz.querySelectorAll('[data-crece]')) {
    const o = `${c.dataset.crece} center`;
    anims.push(animar(c, [{ transform: 'scaleX(0)', transformOrigin: o }, { transform: 'scaleX(1)', transformOrigin: o }], { d: TIEMPOS.lento, w: retraso + 300 }));
  }
  for (const t of raiz.querySelectorAll('[data-trazo]')) anims.push(dibujar(t, { w: retraso + 120 }));
  // B-159: anillos que se llenan y marcadores de escala que llegan con resorte.
  for (const a of raiz.querySelectorAll('[data-anillo]')) anims.push(llenarAnillo(a, retraso + 120));
  for (const m of raiz.querySelectorAll('[data-marcador]')) {
    const dx = m.offsetLeft;
    anims.push(animar(m, [{ transform: `translateX(${-dx}px)` }, { transform: 'none' }], { d: TIEMPOS.lento, w: retraso + 160, e: 'resorte' }));
  }
  // El punto de hoy (y lo marcado así) llega con resorte cuando el trazo acaba.
  for (const r of raiz.querySelectorAll('[data-resorte]')) anims.push(animar(r, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { d: TIEMPOS.normal, w: retraso + 600, e: 'resorte' }));
  return anims.filter(Boolean);
}

// B-155: las barras finas nacen en 0 y crecen hasta su valor (scaleX desde la izquierda).
export function crecerBarras(raiz, w = 0) {
  if (quieta) return [];
  return [...raiz.querySelectorAll('.barra-fina > span')].slice(0, 24).map((b, i) =>
    animar(b, [{ transform: 'scaleX(0)', transformOrigin: 'left center' }, { transform: 'scaleX(1)', transformOrigin: 'left center' }], { d: TIEMPOS.lento, w: w + i * 40 }));
}

// B-153: cifra que cambia. La primera vez del día cuenta desde 0; después, si cambió, ruedan solo los dígitos
// que cambian (odómetro); si no, quieta. clave: qué cifra es («te-quedan», «salud»…). formato(n) → texto.
const DIA = () => new Date().toISOString().slice(0, 10);
const leer = (k) => { try { return JSON.parse(localStorage.getItem('cifra:' + k) || 'null'); } catch { return null; } };
const escribirCifra = (k, v) => { try { localStorage.setItem('cifra:' + k, JSON.stringify({ dia: DIA(), valor: v })); } catch { /* sin almacenamiento */ } };
export function cifra(el, clave, valor, formato) {
  const antes = leer(clave);
  escribirCifra(clave, valor);
  const fijo = () => { el.textContent = formato(valor); };
  if (!el || importesOcultos() || menosMovimiento()) return fijo();
  if (!antes || antes.dia !== DIA()) {
    if (lenta) return fijo();
    return contar(el, 0, valor, { formato, w: 60 });
  }
  if (antes.valor === valor) return fijo();
  // Cambió: rueda lo que cambia (el odómetro necesita el texto anterior ya colocado).
  delete el.dataset.hecho;
  odometro(el, formato(antes.valor));
  requestAnimationFrame(() => {
    odometro(el, formato(valor));
    // Al acabar de rodar, vuelve a ser texto normal (se puede copiar y leer).
    setTimeout(() => { el.classList.remove('odo'); delete el.dataset.hecho; el.textContent = formato(valor); }, 520 + 35 * formato(valor).length + 80);
  });
}

// Un toque corta lo que esté en marcha (salvo lo que no termina, como la carga que respira).
export function cortarAlTocar() {
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('[data-arrastre], input[type=range], .hoja')) return;
    for (const a of document.getAnimations()) {
      const t = a.effect?.getComputedTiming?.();
      if (!t || t.iterations === Infinity || a.playState !== 'running') continue;
      if (a instanceof CSSTransition) continue;
      try { a.finish(); } catch { /* ya terminada */ }
    }
  }, { capture: true, passive: true });
}

// Cifra viva para las pantallas: devuelve el elemento con el texto final y deja la animación en cola para
// cuando la pantalla esté colocada (app.js llama a alColocar() cada vez que coloca, también al refrescar).
const cola = [];
export function numero(clave, valor, formato, atributos = {}) {
  // El odómetro parte cada dígito en una columna de diez: la etiqueta dice la cifra de verdad.
  const el = h('span', { class: 'num-vivo', role: 'img', 'aria-label': formato(valor), ...atributos }, formato(valor));
  cola.push(() => cifra(el, clave, valor, formato));
  return el;
}
export function alColocar() {
  const tareas = cola.splice(0);
  if (tareas.length) requestAnimationFrame(() => tareas.forEach((t) => t()));
}

// B-159: el arco del anillo crece desde 0 (stroke-dashoffset). También para lo que se pinta después (tarjetas).
export function llenarAnillo(circulo, w = 0) {
  if (quieta || !circulo) return null;
  const largo = Number(circulo.dataset.anillo) || 0;
  return animar(circulo, [{ strokeDashoffset: largo }, { strokeDashoffset: 0 }], { d: TIEMPOS.lento, w, e: 'llegar' });
}
