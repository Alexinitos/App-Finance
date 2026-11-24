// B-024: copia de seguridad cifrada (AES-GCM 256, clave derivada con PBKDF2-SHA256).
import * as db from './db.js';
import { VERSION } from './version.js';

const TAMANO_MAX = 300 * 1024 * 1024; // v2.9: las copias llevan las fotos de tickets y facturas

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
  if (texto.length > TAMANO_MAX) throw new Error('El fichero es demasiado grande');
  let sobre;
  try { sobre = JSON.parse(texto); } catch { throw new Error('No es una copia de esta app'); }
  if (sobre?.tipo !== 'finanzas-copia' || sobre.v !== 1 || typeof sobre.datos !== 'string' || typeof sobre.iv !== 'string' || typeof sobre.kdf?.sal !== 'string') throw new Error('No es una copia de esta app');
  if (!Number.isInteger(sobre.kdf.iter) || sobre.kdf.iter < 100000 || sobre.kdf.iter > 5000000) throw new Error('Copia dañada');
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
  const texto = await cifrar({ app: 'finanzas', version: VERSION, esquema: db.ESQUEMA, creada: new Date().toISOString(), datos }, contraseña);
  const nombre = `copia-finanzas-${new Date().toISOString().slice(0, 10)}.json`;
  return new File([texto], nombre, { type: 'application/json' });
}

// Valida el contenido descifrado: esquema conocido y solo almacenes y registros con forma de objeto.
export function validarCopia(copia) {
  if (copia?.app !== 'finanzas' || typeof copia.datos !== 'object' || copia.datos === null) throw new Error('No es una copia de esta app');
  const esquema = copia.esquema ?? 2; // las copias anteriores a la v2.0 no lo llevaban
  if (esquema > db.ESQUEMA) throw new Error('Esta copia es de una versión más nueva: actualiza la app');
  const datos = {};
  for (const [almacen, def] of Object.entries(db.ALMACENES)) {
    const lista = copia.datos[almacen];
    if (lista === undefined) continue;
    if (!Array.isArray(lista)) throw new Error('Copia dañada');
    datos[almacen] = lista.filter((r) => r && typeof r === 'object' && !Array.isArray(r) && r[def.keyPath] !== undefined)
      .map((r) => { const { __proto__: _, constructor: __, ...limpio } = r; return limpio; });
  }
  return { ...copia, esquema, datos };
}

export async function restaurarCopia(texto, contraseña, modo) {
  const copia = validarCopia(await descifrar(texto, contraseña));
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
  if (dias >= 7 || (imp && imp > ultima)) return { dias };
  return null;
}
