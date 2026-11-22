// Biblioteca de motions del usuario · núcleo (v1, 16-11-2026), copiada tal cual (B-133).
// Sin librerías ni compilación: módulo ES que se copia tal cual a cada app.
// Solo anima transform, opacity y trazos (stroke-dashoffset). Respeta «Reducir movimiento».

export const CURVAS = {
  llegar: 'cubic-bezier(0.2, 0.7, 0.2, 1)', // lo que aparece o se coloca: frena al final
  irse: 'cubic-bezier(0.4, 0, 1, 1)',       // lo que sale: acelera; dura un 30 % menos
  luz: 'cubic-bezier(0.4, 0, 0.2, 1)',      // luz, color, avances y trazos
  lineal: 'linear',
};

export const TIEMPOS = { toque: 140, normal: 260, sale: 180, lento: 480, momento: 1300, escalon: 60, reducido: 120 };

// Factor global para ver las cosas a cámara lenta al diseñar (1 = normal).
let factor = 1;
export const camaraLenta = (f) => { factor = f; };
export const ms = (t) => t * factor;

export const menosMovimiento = () =>
  document.documentElement.dataset.reducir === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── Curvas matemáticas (0..1 → 0..1) ────────────────────────────────────────
export const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mezclar = (a, b, p) => a + (b - a) * p;
// Resorte desde reposo: sube, se pasa un poco y se asienta (amortiguación y frecuencia ajustables).
export function resorte(p, amort = 6.5, frec = 9.86) {
  if (p <= 0) return 0; if (p >= 1) return 1;
  const f = (q) => 1 - Math.exp(-amort * q) * (Math.cos(frec * q) + (amort / frec) * Math.sin(frec * q));
  return f(p) / f(1);
}
// Suave: sin rebote, para fundidos y vueltas.
export function suave(p) { if (p <= 0) return 0; if (p >= 1) return 1; const f = (q) => 1 - Math.exp(-7 * q) * (1 + 7 * q); return f(p) / f(1); }
export const expo = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : (1 - 2 ** (-10 * p)) / (1 - 2 ** -10));

// Convierte una curva en una «easing» CSS linear() (Safari 17.2+), para usar resortes en CSS o en animate().
export function curvaCSS(fn = resorte, puntos = 32) {
  const v = []; for (let i = 0; i <= puntos; i++) v.push(+fn(i / puntos).toFixed(4));
  return `linear(${v.join(', ')})`;
}
CURVAS.resorte = curvaCSS(resorte);
CURVAS.resorteFirme = curvaCSS((p) => resorte(p, 9, 9));

// ── Animar ──────────────────────────────────────────────────────────────────
// animar(el, fotogramas, { d, w, e, relleno }) → Animation. Con «Reducir movimiento»,
// quita los desplazamientos y deja un fundido de 120 ms.
export function animar(el, kf, { d = TIEMPOS.normal, w = 0, e = 'llegar', relleno = 'both', veces = 1 } = {}) {
  if (!el) return null;
  let fotos = kf;
  if (menosMovimiento()) {
    fotos = kf.map((k) => { const c = { ...k }; delete c.transform; delete c.offset; return c; });
    d = Math.min(d, TIEMPOS.reducido); veces = 1;
  }
  return el.animate(fotos, { duration: ms(d), delay: ms(w), easing: CURVAS[e] || e, fill: relleno, iterations: veces });
}
export const esperar = (t) => new Promise((r) => setTimeout(r, ms(t))); // espera

// Entrada en fila: cada elemento aparece «escalon» ms después del anterior.
export function enFila(els, { d = TIEMPOS.normal, w = 0, escalon = TIEMPOS.escalon, dy = 10 } = {}) {
  return [...els].map((el, i) => animar(el, [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { d, w: w + i * escalon }));
}
// Salida: acelera y dura un 30 % menos que la entrada.
export const despedir = (el, { d = TIEMPOS.sale, dx = 0, dy = -10, w = 0 } = {}) =>
  animar(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translate(${dx}px,${dy}px)` }], { d, w, e: 'irse' });
// Respuesta al toque: se hunde un 6 % y vuelve.
export const pulsar = (el, w = 0) => animar(el, [{ transform: 'scale(1)' }, { transform: 'scale(.94)' }, { transform: 'scale(1)' }], { d: TIEMPOS.toque, w });

// Dibuja un trazo SVG (pide pathLength="1" en el elemento).
export function dibujar(el, { d = 500, w = 0 } = {}) {
  if (!el) return null;
  el.setAttribute('pathLength', '1'); el.style.strokeDasharray = '1';
  return animar(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { d, w, e: 'luz' });
}

// Cifras que cuentan hasta su valor (con «Reducir movimiento», salta al final).
export function contar(el, desde, hasta, { d = TIEMPOS.lento, w = 0, formato = (n) => Math.round(n).toLocaleString('es-ES') } = {}) {
  if (menosMovimiento()) { el.textContent = formato(hasta); return; }
  el.textContent = formato(desde);
  setTimeout(() => {
    const t0 = performance.now(), dur = ms(d);
    const paso = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = formato(mezclar(desde, hasta, 1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  }, ms(w)); // espera
}

// Odómetro: cada dígito rueda por el camino corto (9 → 0 es un paso).
export function odometro(el, texto, { d = 520, escalon = 35 } = {}) {
  const viejo = el.dataset.valor || texto; el.dataset.valor = texto;
  if (!el.firstChild || el.dataset.hecho !== '1') {
    el.dataset.hecho = '1'; el.classList.add('odo'); el.textContent = '';
    [...texto].forEach((c) => el.append(columna(c)));
    return;
  }
  const n = Math.max(viejo.length, texto.length), a = viejo.padStart(n, ' '), b = texto.padStart(n, ' ');
  el.textContent = '';
  [...b].forEach((c, i) => {
    const col = columna(c, a[i]);
    el.append(col);
    const tira = col.firstChild;
    if (tira && /\d/.test(a[i]) && /\d/.test(c) && a[i] !== c) {
      let pasos = ((+c - +a[i]) % 10 + 10) % 10; if (pasos > 5) pasos -= 10;
      const desde = (+a[i] + 10) * -1, hasta = (+a[i] + pasos + 10) * -1;
      animar(tira, [{ transform: `translateY(${desde}em)` }, { transform: `translateY(${hasta}em)` }], { d, w: (n - 1 - i) * escalon, e: 'resorteFirme' });
    }
  });
}
function columna(c, previo) {
  const col = document.createElement('span'); col.className = 'odo-col';
  if (!/\d/.test(c)) { col.textContent = c === ' ' ? '' : c; return col; }
  const tira = document.createElement('span'); tira.className = 'odo-tira';
  for (let i = 0; i < 30; i++) { const b = document.createElement('b'); b.textContent = String(i % 10); tira.append(b); }
  tira.style.transform = `translateY(${-(+c + 10)}em)`; col.append(tira); return col;
}

// Texto que se escribe letra a letra (cada letra se funde y sube 3 px).
export function escribir(el, texto, { cps = 28, w = 0 } = {}) {
  el.textContent = '';
  // Las letras van dentro de su palabra para que la línea nunca se parta a mitad de palabra.
  const letras = [];
  texto.split(/(\s+)/).forEach((trozo) => {
    if (/^\s+$/.test(trozo)) { el.append(document.createTextNode(trozo)); return; }
    const palabra = document.createElement('span'); palabra.className = 'palabra';
    [...trozo].forEach((ch) => { const s = document.createElement('span'); s.className = 'letra'; s.textContent = ch; palabra.append(s); letras.push(s); });
    el.append(palabra);
  });
  if (menosMovimiento()) return;
  letras.forEach((s, i) => animar(s, [{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { d: 140, w: w + (i * 1000) / cps }));
}

// Cambio de estado cruzado: lo viejo sube y se va, lo nuevo sube desde abajo. Nunca cambia de golpe.
export function cruzar(caja, nuevo, { d = 300, dy = 9 } = {}) {
  const viejo = caja.querySelector('.cruce-actual');
  const n = document.createElement('span'); n.className = 'cruce-actual'; n.textContent = nuevo; caja.append(n);
  if (viejo) { viejo.classList.remove('cruce-actual'); viejo.classList.add('cruce-sale'); despedir(viejo, { d: d * 0.7, dy: -dy }).finished.then(() => viejo.remove()); }
  animar(n, [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { d, w: viejo ? 60 : 0 });
}

// FLIP: anima un elemento desde donde estaba hasta donde queda tras cambiar el DOM.
export function flip(el, cambiar, { d = 340, e = 'llegar' } = {}) {
  const a = el.getBoundingClientRect(); cambiar(); const b = el.getBoundingClientRect();
  const dx = a.left - b.left, dy = a.top - b.top, sx = a.width / b.width, sy = a.height / b.height;
  return animar(el, [{ transformOrigin: 'top left', transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` }, { transformOrigin: 'top left', transform: 'none' }], { d, e });
}

// Gesto de arrastre con velocidad: { mover(dx,dy), soltar(dx,dy,vx,vy) }. Velocidad en px/ms.
export function arrastre(el, { mover, soltar, eje = 'xy' }) {
  let x0, y0, ux, uy, ut, vx = 0, vy = 0, activo = false;
  el.style.touchAction = eje === 'x' ? 'pan-y' : eje === 'y' ? 'pan-x' : 'none';
  el.addEventListener('pointerdown', (ev) => { activo = true; x0 = ux = ev.clientX; y0 = uy = ev.clientY; ut = ev.timeStamp; vx = vy = 0; try { el.setPointerCapture(ev.pointerId); } catch (_) { /* sin captura */ } });
  el.addEventListener('pointermove', (ev) => {
    if (!activo) return; const dt = Math.max(1, ev.timeStamp - ut);
    vx = (ev.clientX - ux) / dt; vy = (ev.clientY - uy) / dt; ux = ev.clientX; uy = ev.clientY; ut = ev.timeStamp;
    mover(ev.clientX - x0, ev.clientY - y0);
  });
  const fin = (ev) => { if (!activo) return; activo = false; soltar(ev.clientX - x0, ev.clientY - y0, vx, vy); };
  el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin);
}
// Resistencia de goma: cuanto más tiras, menos avanza.
export const goma = (d, limite = 140) => (d <= 0 ? 0 : limite * (1 - 1 / (d / limite + 1)));

// Mueve un elemento desde donde lo dejó el dedo hasta su sitio, dejando puesto el estilo final.
export function asentar(el, desde, hasta, { d = TIEMPOS.normal, e = 'llegar' } = {}) {
  Object.assign(el.style, hasta);
  if (menosMovimiento()) return el.animate([{ opacity: desde.opacity ?? 1 }, { opacity: hasta.opacity ?? 1 }], { duration: ms(TIEMPOS.reducido) });
  return el.animate([desde, hasta], { duration: ms(d), easing: CURVAS[e] || e });
}
