// Arranque y navegación por #/ruta.
import { bloquear, vigilar } from './bloqueo.js';
import { setOcultos, aplicarTema, avisar } from './ui.js';
import * as db from './db.js';
import { VERSION } from './version.js';
import { sembrarCategorias, recategorizarPendientes } from './clasificador.js';
import { empezarRuta, entrada, cortarAlTocar, alColocar } from './vida.js';
import { CURVAS, menosMovimiento } from './motion.js';

// B-151: la curva de resorte de motion.js, para el CSS (toque que responde).
document.documentElement.style.setProperty('--curva-resorte', CURVAS.resorte);
document.documentElement.style.setProperty('--curva-llegar', CURVAS.llegar);
cortarAlTocar();

// B-150: profundidad de cada ruta para saber si se va (ida), se vuelve (vuelta) o se cambia de pestaña.
const PESTAÑAS = new Set(['inicio', 'movimientos', 'analisis', 'presupuesto', 'patrimonio']);
const DETALLES = new Set(['movimiento', 'categoria', 'biblioteca', 'reglas', 'rutina']);
export function profundidad(hash) {
  const [ruta, p0] = String(hash || '').replace(/^#\//, '').split('?')[0].split('/');
  if (!ruta || PESTAÑAS.has(ruta)) return ruta === 'analisis' && p0 && !['mes', 'semana', 'fijos'].includes(p0) ? 1 : 0;
  if (DETALLES.has(ruta) || (ruta === 'ajustes' && p0)) return 2;
  return 1;
}

// B-078: cada pantalla se carga al entrar en ella por primera vez.
// v2.4 (B-121): fuera Ideas y Preguntar a la IA; Semana y Cargos fijos viven en Análisis (las rutas antiguas llevan allí).
const PANTALLAS = ['inicio', 'movimientos', 'importar', 'revisar', 'categorias', 'presupuesto', 'rutina', 'movimiento', 'ajustes', 'reglas',
  'patrimonio', 'analisis', 'biblioteca', 'categoria', 'bienvenida', 'apunte', 'asistente', 'salud'];
const REDIRIGIR = { semana: 'analisis/semana', recurrentes: 'analisis/fijos' };
const cargadas = new Map();
function cargar(nombre) {
  if (!cargadas.has(nombre)) cargadas.set(nombre, import(`./pantallas/${nombre}.js`).catch((e) => { cargadas.delete(nombre); throw e; }));
  return cargadas.get(nombre);
}
const raiz = document.getElementById('pantalla');

let turno = 0;
let ultimaRuta = null;
// Catálogo inicial y recategorización de lo importado antes (o tras cambiar reglas).
// Recategorizar todo solo al cambiar de versión (las reglas nuevas ya recategorizan al crearse).
const listo = sembrarCategorias()
  .then(async () => {
    if ((await db.obtener('ajustes', 'recategorizado'))?.valor === VERSION) return;
    await recategorizarPendientes();
    await db.guardar('ajustes', { clave: 'recategorizado', valor: VERSION });
  })
  .then(async () => setOcultos((await db.obtener('ajustes', 'ocultos'))?.valor))
  .then(async () => aplicarTema((await db.obtener('ajustes', 'tema'))?.valor || 'auto'))
  .catch(() => {});
// B-026: PIN al abrir y al volver tras unos minutos.
listo.then(bloquear);
vigilar();

async function navegar() {
  const mio = ++turno;
  await listo;
  let [ruta, ...params] = (location.hash.replace(/^#\//, '') || 'inicio').split('?')[0].split('/');
  if (REDIRIGIR[ruta]) { location.replace('#/' + REDIRIGIR[ruta] + (params.length ? '/' + params.join('/') : '')); return; }
  // B-071: primer uso. Sin datos y sin haber visto la bienvenida, se muestra antes que Inicio.
  // Solo en la primera pantalla tras abrir la app.
  if (mio === 1 && ruta === 'inicio') {
    if ((await db.contar('movimientos')) === 0 && !(await db.obtener('ajustes', 'bienvenidaVista'))) ruta = 'bienvenida';
  }
  const pantalla = await cargar(PANTALLAS.includes(ruta) ? ruta : 'inicio');
  document.querySelectorAll('.barra a').forEach((a) => {
    if (a.dataset.ruta === ruta) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    moverMarcaPestaña();
  });
  // Se pinta fuera de pantalla y solo se coloca si nadie ha navegado mientras tanto.
  const borrador = document.createElement('div');
  const inicio = performance.now();
  await pantalla.pintar(borrador, params);
  const rapida = performance.now() - inicio < 100;
  if (mio !== turno) return;
  const cambio = location.hash !== ultimaRuta;
  const colocar = () => {
    // Con transición, esto se ejecuta un poco después: si mientras tanto se ha repintado, no se pisa.
    if (mio !== turno) return;
    raiz.replaceChildren(...borrador.childNodes);
    document.body.dataset.ruta = location.hash; // pantalla colocada (lo usan las pruebas)
    if (cambio) window.scrollTo(0, 0); // al refrescar la misma pantalla se mantiene el scroll
    // v2.8: entrada de la pantalla (solo la primera vez en la sesión y si se preparó rápido).
    if (cambio && empezarRuta(location.hash.split('?')[0], { rapida })) requestAnimationFrame(() => entrada(raiz));
    alColocar(); // B-153: cifras que cuentan o ruedan
  };
  // B-150: dirección de la transición.
  const de = profundidad(ultimaRuta);
  const a = profundidad(location.hash);
  document.documentElement.dataset.dir = menosMovimiento() ? 'reducir' : a > de ? 'ida' : a < de ? 'vuelta' : 'pestaña';
  // Transición suave entre pantallas donde el navegador la soporta (no al refrescar la misma).
  // Solo si la pantalla se ha preparado rápido: con muchos datos se muestra sin esperar a la animación.
  if (cambio && rapida && ultimaRuta !== null && document.startViewTransition) {
    const t = document.startViewTransition(colocar);
    // Si se navega muy rápido el navegador salta la animación: no es un error.
    for (const p of [t.ready, t.finished, t.updateCallbackDone]) p?.catch(() => {});
  } else colocar();
  ultimaRuta = location.hash;
}

window.addEventListener('hashchange', navegar);
// Pulsar la pestaña en la que ya estás la reinicia (p. ej. volver al inicio de Importar).
document.querySelector('.barra').addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (a && a.getAttribute('href') === location.hash) navegar();
});
aplicarTema();
navegar();

// B-069: aviso de versión nueva. El service worker nuevo toma el control y la app ofrece recargar.
if ('serviceWorker' in navigator) {
  const habiaControl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habiaControl) return; // primera instalación: no hay nada que actualizar
    avisar('Hay una versión nueva', { accion: 'Actualizar', duracion: 600000, alPulsar: () => location.reload() });
  });
}
// B-068: sin zoom con gestos (iOS ignora en parte user-scalable=no).
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

// Motion 6: la marca de la pestaña activa se desliza por la barra flotante (en el ordenador, la barra lateral no la usa).
const marca = document.createElement('span');
marca.className = 'marca-tab';
marca.setAttribute('aria-hidden', 'true');
document.querySelector('.barra').prepend(marca);
function moverMarcaPestaña() {
  const barra = document.querySelector('.barra');
  const activa = barra.querySelector('a[aria-current=page] .pastilla-tab');
  if (!activa || matchMedia('(min-width: 1024px)').matches) { marca.style.opacity = '0'; return; }
  const rb = barra.getBoundingClientRect();
  const ra = activa.getBoundingClientRect();
  const primera = marca.style.opacity !== '1';
  if (primera) marca.style.transition = 'none';
  marca.style.width = ra.width + 'px';
  marca.style.height = ra.height + 'px';
  marca.style.top = (ra.top - rb.top) + 'px';
  marca.style.transform = `translateX(${ra.left - rb.left}px)`;
  marca.style.opacity = '1';
  if (primera) requestAnimationFrame(() => { marca.style.transition = ''; });
}
window.addEventListener('resize', moverMarcaPestaña);
