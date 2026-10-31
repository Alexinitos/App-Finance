'use strict';
// Subir CACHE en cada versión (lista de cierre).
const CACHE = 'finanzas-v0.2.0';
const FILES = ['./', 'index.html', 'estilos.css', 'manifest.webmanifest',
  'js/app.js', 'js/ui.js', 'js/db.js', 'js/version.js', 'js/zip.js', 'js/xlsx.js', 'js/formatos.js', 'js/saldos.js',
  'js/importar.js', 'js/perfiles/ibercaja.js',
  'js/pantallas/inicio.js', 'js/pantallas/movimientos.js', 'js/pantallas/importar.js', 'js/pantallas/proximamente.js'];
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
