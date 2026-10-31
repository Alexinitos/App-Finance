// Normalización e identificador estable para detectar duplicados al reimportar.

import { leerXlsx } from './xlsx.js';
import * as ibercaja from './perfiles/ibercaja.js';
import { ordenarPorSaldo } from './saldos.js';

export const PERFILES = [ibercaja];

export async function leerFichero(nombre, buffer) {
  if (!/\.xlsx$/i.test(nombre)) throw new Error('Formato no soportado todavía: ' + nombre);
  const filas = await leerXlsx(buffer);
  const perfil = PERFILES.find((p) => p.reconoce(filas));
  if (!perfil) throw new Error('No reconozco el banco de este fichero');
  const lectura = perfil.leer(filas);
  const orden = ordenarPorSaldo(lectura.movimientos);
  return { ...lectura, ...orden, nombrePerfil: perfil.nombre };
}

// Huella: fecha + importe + descripción + saldo (el saldo separa dos compras iguales el mismo día).
export async function huella(banco, m) {
  const texto = [banco, m.fecha, m.importe, m.descripcion.replace(/\s+/g, ' ').toUpperCase(), m.saldo ?? ''].join('|');
  const dig = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(dig).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Separa nuevos y repetidos frente a los ya guardados.
export async function clasificar(lectura, existe) {
  const nuevos = [];
  const repetidos = [];
  const vistos = new Set();
  for (const m of lectura.movimientos) {
    const id = await huella(lectura.banco, m);
    const mov = { ...m, id, banco: lectura.banco };
    if (vistos.has(id) || (await existe(id))) repetidos.push(mov);
    else { nuevos.push(mov); vistos.add(id); }
  }
  return { nuevos, repetidos };
}
