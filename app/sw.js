'use strict';
// Subir CACHE en cada versión (lista de cierre).
const CACHE = 'finanzas-v0.4.0';
const FILES = ['./', 'index.html', 'estilos.css', 'manifest.webmanifest',
  'js/app.js',
  'js/biblioteca.js',
  'js/calculos.js',
  'js/categorias.js',
  'js/categorizar.js',
  'js/clasificador.js',
  'js/comercios.js',
  'js/db.js',
  'js/formatos.js',
  'js/importar.js',
  'js/pantallas/categorias.js',
  'js/pantallas/importar.js',
  'js/pantallas/inicio.js',
  'js/pantallas/movimiento.js',
  'js/pantallas/movimientos.js',
  'js/pantallas/presupuesto.js',
  'js/pantallas/proximamente.js',
  'js/pantallas/revisar.js',
  'js/pantallas/rutina.js',
  'js/perfiles/ibercaja.js',
  'js/saldos.js',
  'js/ui.js',
  'js/version.js',
  'js/xlsx.js',
  'js/zip.js'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
