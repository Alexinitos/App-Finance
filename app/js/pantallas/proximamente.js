import { h, poner } from '../ui.js';
export function crear(titulo) {
  return { pintar: (raiz) => poner(raiz, h('h1', {}, titulo), h('p', { class: 'vacio' }, 'Próximamente')) };
}
