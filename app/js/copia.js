// B-024: copia de seguridad cifrada (AES-GCM 256, clave derivada con PBKDF2-SHA256).
import * as db from './db.js';
import { VERSION } from './version.js';

const ITER = 310000;
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function trozos(u8) {
  // btoa con arrays grandes: por bloques para no desbordar la pila.
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}

async function clave(contraseña, sal, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(contraseña), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function cifrar(objeto, contraseña) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await clave(contraseña, sal, ITER);
  const datos = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(objeto))));
  return JSON.stringify({ tipo: 'finanzas-copia', v: 1, kdf: { alg: 'PBKDF2-SHA256', iter: ITER, sal: b64(sal) }, iv: b64(iv), datos: trozos(datos) });
}

export function esCopia(texto) {
  try { return JSON.parse(texto).tipo === 'finanzas-copia'; } catch { return false; }
}

export async function descifrar(texto, contraseña) {
  const sobre = JSON.parse(texto);
  if (sobre.tipo !== 'finanzas-copia' || sobre.v !== 1) throw new Error('No es una copia de esta app');
  const k = await clave(contraseña, deB64(sobre.kdf.sal), sobre.kdf.iter);
  try {
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(sobre.iv) }, k, deB64(sobre.datos));
    return JSON.parse(new TextDecoder().decode(claro));
  } catch {
    throw new Error('Contraseña incorrecta');
  }
}

export async function crearCopia(contraseña) {
  const datos = await db.volcar();
  // El PIN no viaja en la copia: cada dispositivo pone el suyo.
  datos.ajustes = datos.ajustes.filter((a) => a.clave !== 'pin');
  const texto = await cifrar({ app: 'finanzas', version: VERSION, creada: new Date().toISOString(), datos }, contraseña);
  const nombre = `copia-finanzas-${new Date().toISOString().slice(0, 10)}.json`;
  return new File([texto], nombre, { type: 'application/json' });
}

export async function restaurarCopia(texto, contraseña, modo) {
  const copia = await descifrar(texto, contraseña);
  const n = await db.restaurar(copia.datos, modo);
  return { n, creada: copia.creada };
}

// Entrega el fichero: hoja de compartir si existe (móvil), si no descarga.
export async function entregar(fichero) {
  if (navigator.canShare?.({ files: [fichero] })) {
    try { await navigator.share({ files: [fichero], title: 'Copia de Finanzas' }); return 'compartida'; } catch (e) { if (e.name === 'AbortError') return 'cancelada'; }
  }
  const url = URL.createObjectURL(fichero);
  const a = document.createElement('a');
  a.href = url;
  a.download = fichero.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'descargada';
}

export async function marcarCopia() {
  await db.guardar('ajustes', { clave: 'ultimaCopia', valor: new Date().toISOString().slice(0, 10) });
}

// Aviso: hay datos y no hay copia, o la última tiene 14 días o más (o hubo importación después).
export async function necesitaCopia(hoy) {
  const ultima = (await db.obtener('ajustes', 'ultimaCopia'))?.valor;
  const imp = (await db.obtener('ajustes', 'ultimaImportacion'))?.valor;
  if (!imp && (await db.contar('movimientos')) === 0) return null;
  if (!ultima) return { dias: null };
  const dias = Math.round((Date.parse(hoy) - Date.parse(ultima)) / 86400000);
  if (dias >= 14 || (imp && imp > ultima)) return { dias };
  return null;
}
