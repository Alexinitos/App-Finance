'use strict';
const VERSION = '0.1.0';
document.getElementById('v').textContent = VERSION;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(function () {});
}
