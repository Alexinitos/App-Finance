// B-119: enlace del atajo de Apple Pay (#/apunte?importe=…&comercio=…&fecha=…). Guarda el pago al momento,
// ya categorizado si se puede, y abre su detalle. Al importar el extracto se casa con el movimiento real.
import * as db from '../db.js';
import { leerApunte } from '../apuntes.js';
import { categorizarNuevos } from '../clasificador.js';
import { h, poner, hoyISO, avisar, euros } from '../ui.js';

export async function pintar(raiz) {
  const ap = leerApunte(location.hash, hoyISO());
  if (!ap) return poner(raiz, h('a', { class: 'enlace', href: '#/inicio' }, '‹ Inicio'), h('p', { class: 'vacio' }, 'Faltan el importe o el comercio. Revisa el atajo en Ajustes › Atajo de Apple Pay.'));
  const existe = await db.obtener('movimientos', ap.id);
  if (!existe) {
    const [listo] = await categorizarNuevos([ap]);
    await db.guardar('movimientos', listo);
    avisar(`Apuntado: ${listo.nombre || ap.descripcion} ${euros(-ap.importe)}`);
  }
  location.replace(`#/movimiento/${encodeURIComponent(ap.id)}`);
  return poner(raiz, h('p', { class: 'vacio' }, 'Guardando…'));
}
