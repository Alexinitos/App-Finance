// Arranque y navegación por #/ruta.
import * as inicio from './pantallas/inicio.js';
import * as movimientos from './pantallas/movimientos.js';
import * as importar from './pantallas/importar.js';
import * as revisar from './pantallas/revisar.js';
import * as categorias from './pantallas/categorias.js';
import * as presupuesto from './pantallas/presupuesto.js';
import * as rutina from './pantallas/rutina.js';
import * as movimiento from './pantallas/movimiento.js';
import * as ajustes from './pantallas/ajustes.js';
import * as reglas from './pantallas/reglas.js';
import * as recurrentes from './pantallas/recurrentes.js';
import * as patrimonio from './pantallas/patrimonio.js';
import * as analisis from './pantallas/analisis.js';
import { bloquear, vigilar } from './bloqueo.js';
import { setOcultos } from './ui.js';
import * as db from './db.js';
import { VERSION } from './version.js';
import { sembrarCategorias, recategorizarPendientes } from './clasificador.js';

const RUTAS = { inicio, movimientos, importar, revisar, categorias, presupuesto, rutina, movimiento, ajustes, reglas, recurrentes, patrimonio, analisis };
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
  .catch(() => {});
// B-026: PIN al abrir y al volver tras unos minutos.
listo.then(bloquear);
vigilar();

async function navegar() {
  const mio = ++turno;
  await listo;
  const [ruta, ...params] = (location.hash.replace(/^#\//, '') || 'inicio').split('/');
  const pantalla = RUTAS[ruta] || inicio;
  document.querySelectorAll('.barra a').forEach((a) => {
    if (a.dataset.ruta === ruta) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  // Se pinta fuera de pantalla y solo se coloca si nadie ha navegado mientras tanto.
  const borrador = document.createElement('div');
  await pantalla.pintar(borrador, params);
  if (mio !== turno) return;
  raiz.replaceChildren(...borrador.childNodes);
  if (location.hash !== ultimaRuta) window.scrollTo(0, 0); // al refrescar la misma pantalla se mantiene el scroll
  ultimaRuta = location.hash;
}

window.addEventListener('hashchange', navegar);
// Pulsar la pestaña en la que ya estás la reinicia (p. ej. volver al inicio de Importar).
document.querySelector('.barra').addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (a && a.getAttribute('href') === location.hash) navegar();
});
navegar();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
