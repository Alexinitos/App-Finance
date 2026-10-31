// Arranque y navegación por #/ruta.
import * as inicio from './pantallas/inicio.js';
import * as movimientos from './pantallas/movimientos.js';
import * as importar from './pantallas/importar.js';
import { crear } from './pantallas/proximamente.js';

const RUTAS = { inicio, movimientos, importar, presupuesto: crear('Presupuesto'), patrimonio: crear('Patrimonio') };
const raiz = document.getElementById('pantalla');

let turno = 0;

async function navegar() {
  const mio = ++turno;
  const ruta = (location.hash.replace(/^#\//, '') || 'inicio').split('/')[0];
  const pantalla = RUTAS[ruta] || inicio;
  document.querySelectorAll('.barra a').forEach((a) => {
    if (a.dataset.ruta === ruta) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  // Se pinta fuera de pantalla y solo se coloca si nadie ha navegado mientras tanto.
  const borrador = document.createElement('div');
  await pantalla.pintar(borrador);
  if (mio !== turno) return;
  raiz.replaceChildren(...borrador.childNodes);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', navegar);
navegar();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
