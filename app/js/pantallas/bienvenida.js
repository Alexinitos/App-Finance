// B-071: primer uso. Instalar primero, aviso de que los datos viven en el dispositivo y cómo empezar.
import * as db from '../db.js';
import { cargarEjemplo } from '../ejemplo.js';
import { h, poner, icono } from '../ui.js';
import { VERSION } from '../version.js';

let avisoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); avisoInstalar = e; });

const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export async function pintar(raiz) {
  const marcar = () => db.guardar('ajustes', { clave: 'bienvenidaVista', valor: true });
  const paso = (n, titulo, ...cuerpo) => h('section', { class: 'tarjeta paso' }, h('span', { class: 'numero' }, n), h('div', { class: 'txt' }, h('h2', {}, titulo), ...cuerpo));

  let instalar;
  if (instalada()) instalar = h('p', { class: 'ok' }, icono('m5 12.5 4.5 4.5L19 7.5'), 'Ya está instalada');
  else if (esIOS()) {
    instalar = h('div', { class: 'guia-ios' },
      h('p', {}, 'En Safari, pulsa ', h('span', { class: 'icono-compartir', 'aria-label': 'Compartir' }, icono('M12 3v12M8 7l4-4 4 4M5 11v9h14v-9')), ' y luego ', h('b', {}, 'Añadir a pantalla de inicio'), '.'),
      h('p', { class: 'aviso' }, 'Hazlo antes de importar: en el iPhone, Safari y la app instalada no comparten los datos.'));
  } else if (avisoInstalar) {
    instalar = h('button', { type: 'button', class: 'boton', onclick: async () => { avisoInstalar.prompt(); await avisoInstalar.userChoice; avisoInstalar = null; } }, 'Instalar la app');
  } else instalar = h('p', { class: 'sec' }, 'Desde el menú del navegador: "Instalar app" o "Añadir a pantalla de inicio".');

  poner(raiz,
    h('div', { class: 'bienvenida' },
      h('img', { src: 'iconos/icono-192.png', alt: '', class: 'logo', width: '72', height: '72' }),
      h('h1', {}, 'Finanzas'),
      h('p', { class: 'lema' }, 'Tus gastos, tu presupuesto y tu patrimonio. Sin cuentas ni servidores.')),
    paso('1', 'Instálala', instalar),
    paso('2', 'Tus datos se quedan aquí', h('p', { class: 'sec' }, 'Se guardan solo en este dispositivo. Si borras la app, se borran: haz copias desde Ajustes.')),
    paso('3', 'Empieza',
      h('div', { class: 'botones columna' },
        h('a', { class: 'boton', href: '#/importar', onclick: marcar }, 'Importar mi extracto'),
        h('button', { type: 'button', class: 'boton sec-boton', onclick: async (e) => { e.target.disabled = true; await cargarEjemplo(); await marcar(); location.hash = '#/inicio'; } }, 'Probar con datos de ejemplo'),
        h('a', { class: 'enlace', href: '#/ajustes/copia', onclick: marcar }, 'Restaurar una copia'))),
    // B-136: crear el presupuesto con el asistente (o dejarlo para después).
    (await db.obtener('ajustes', 'asistenteAhoraNo'))?.valor ? null : paso('4', 'Tu presupuesto',
      h('div', { class: 'botones columna' },
        h('a', { class: 'boton sec-boton', href: '#/asistente/bienvenida', id: 'crear-presupuesto' }, 'Crea tu primer presupuesto'),
        h('button', { type: 'button', class: 'enlace', onclick: async (e) => { await db.guardar('ajustes', { clave: 'asistenteAhoraNo', valor: true }); e.target.closest('.paso').remove(); } }, 'Ahora no'))),
    h('button', { type: 'button', class: 'enlace saltar', onclick: async () => { await marcar(); location.hash = '#/inicio'; } }, 'Saltar'),
    h('p', { class: 'pie' }, 'Versión ', h('span', { id: 'v' }, VERSION)),
  );
}
