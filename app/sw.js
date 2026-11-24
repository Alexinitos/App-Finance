'use strict';
// Subir CACHE en cada versión (lista de cierre).
const CACHE = 'finanzas-v2.9.0';
const FILES = ['./', 'index.html', 'estilos.css', 'manifest.webmanifest',
  'fuentes/plus-jakarta-sans.woff',
  'iconos/apple-touch-icon.png',
  'iconos/favicon-32.png',
  'iconos/icono-192.png',
  'iconos/icono-512.png',
  'iconos/icono-maskable-512.png',
  'js/analisis.js', 'js/motion.js', 'js/perspectivas.js',
  'js/app.js',
  'js/bancos.js',
  'js/biblioteca.js',
  'js/bloqueo.js',
  'js/calculos.js',
  'js/categorias.js',
  'js/apuntes.js',
  'js/asistente.js',
  'js/salud.js',
  'js/saludDatos.js',
  'js/categorizar.js',
  'js/medir.js',
  'js/clasificador.js',
  'js/comercios.js',
  'js/compartidos.js',
  'js/copia.js',
  'js/csv.js',
  'js/db.js',
  'js/decidir.js',
  'js/editorCategorias.js', 'js/ejemplo.js',
  'js/formatos.js',
  'js/ia.js',
  'js/importar.js',
  'js/inversiones.js',
  'js/modelo.js',
  'js/pantallas/ajustes.js',
  'js/pantallas/analisis.js',
  'js/pantallas/analisisTodos.js',
  'js/pantallas/apunte.js',
  'js/pantallas/asistente.js',
  'js/pantallas/salud.js',
  'js/pantallas/biblioteca.js',
  'js/pantallas/bienvenida.js',
  'js/pantallas/categoria.js',
  'js/pantallas/categorias.js',
  'js/pantallas/importar.js',
  'js/pantallas/inicio.js',
  'js/pantallas/movimiento.js',
  'js/pantallas/movimientos.js',
  'js/pantallas/patrimonio.js',
  'js/pantallas/presupuesto.js',
  'js/pantallas/recurrentes.js',
  'js/pantallas/reglas.js',
  'js/pantallas/revisar.js',
  'js/pantallas/rutina.js',
  'js/pantallas/semana.js',
  'js/patrimonio.js',
  'js/perfiles/ibercaja.js',
  'js/perfiles/traderepublic.js',
  'js/precios.js',
  'js/recurrentes.js',
  'js/saldos.js',
  'js/ui.js',
  'js/version.js',
  'js/vida.js',
  'js/resumenAno.js',
  'js/pantallas/ano.js',
  'js/inicioConfig.js',
  'js/adjuntos.js',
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
  // Los precios (/api/precios) siempre van a la red: la app guarda el último en su base de datos.
  if (new URL(e.request.url).pathname.startsWith('/api/')) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
