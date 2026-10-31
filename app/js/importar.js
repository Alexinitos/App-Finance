// Normalización e identificador estable para detectar duplicados al reimportar.

import { abrirLibro } from './xlsx.js';
import { normalizarComercio } from './comercios.js';
import { idDesdeExcel } from './categorias.js';
import * as ibercaja from './perfiles/ibercaja.js';
import { ordenarPorSaldo } from './saldos.js';

export const PERFILES = [ibercaja];

export async function leerFichero(nombre, buffer) {
  if (!/\.xls[xm]$/i.test(nombre)) throw new Error('Formato no soportado todavía: ' + nombre);
  const libro = await abrirLibro(buffer);
  if (libro.hojas.includes('Base de Mapeo')) return leerBiblioteca(await libro.leer('Base de Mapeo'));
  const filas = await libro.leer(libro.hojas[0]);
  const perfil = PERFILES.find((p) => p.reconoce(filas));
  if (!perfil) throw new Error('No reconozco el banco de este fichero');
  const lectura = perfil.leer(filas);
  const orden = ordenarPorSaldo(lectura.movimientos);
  return { tipo: 'extracto', ...lectura, ...orden, nombrePerfil: perfil.nombre };
}

// Biblioteca personal: hoja "Base de Mapeo" (Descripción | Categoria) del Excel del usuario.
// Se omiten Bizum, transferencias y nóminas (llevan nombres de personas, no comercios).
export function leerBiblioteca(filas) {
  const entradas = new Map();
  let omitidas = 0;
  for (const f of filas.slice(1)) {
    const [desc, cat] = f || [];
    if (!desc || !cat) continue;
    const c = normalizarComercio(String(desc), 'TARJETA VISA');
    const categoria = idDesdeExcel(cat);
    if (!categoria || /BIZUM|BENEF:|ORDEN:|SALAIRE/.test(String(desc).toUpperCase()) || /^TARJ VISA$|^TARJETA VISA$|^MOVIMIENTO$|^AHORRO/.test(c.clave)) { omitidas++; continue; }
    entradas.set(c.clave, { clave: c.clave, categoria });
  }
  return { tipo: 'biblioteca', entradas: [...entradas.values()], omitidas };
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
