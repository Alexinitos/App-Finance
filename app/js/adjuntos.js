// B-041: tickets y facturas de un movimiento. Las fotos se reducen en un lienzo (lado ≤ 1.600 px, JPEG 0,82, sin
// metadatos) y los PDF se guardan tal cual (≤ 5 MB). Todo como data URL en el almacén «adjuntos», que va en la copia.
import * as db from './db.js';

export const MAX_POR_MOVIMIENTO = 10;
const MAX_PDF = 5 * 1024 * 1024;
const LADO = 1600;

const leerComo = (file) => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => mal(r.error); r.readAsDataURL(file); });

async function reducirImagen(file) {
  const url = await leerComo(file);
  const img = new Image();
  await new Promise((ok, mal) => { img.onload = ok; img.onerror = () => mal(new Error('No se pudo leer la imagen')); img.src = url; });
  const k = Math.min(1, LADO / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const hgt = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = hgt;
  c.getContext('2d').drawImage(img, 0, 0, w, hgt);
  return { datos: c.toDataURL('image/jpeg', 0.82), ancho: w, alto: hgt };
}

const bytesDe = (dataUrl) => Math.round(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);

// De un fichero elegido a un registro listo para guardar. Lanza un error con texto para el usuario.
export async function preparar(file, movimiento) {
  const id = `${movimiento}~${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const base = { id, movimiento, nombre: file.name || 'ticket', fecha: new Date().toISOString() };
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')) {
    if (file.size > MAX_PDF) throw new Error('El PDF pasa de 5 MB');
    const datos = await leerComo(file);
    return { ...base, tipo: 'pdf', datos: datos.replace(/^data:[^;,]*/, 'data:application/pdf'), bytes: file.size };
  }
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|heic|webp|gif)$/i.test(file.name || '')) throw new Error('Solo fotos o PDF');
  const r = await reducirImagen(file);
  return { ...base, nombre: (file.name || 'ticket').replace(/\.\w+$/, '') + '.jpg', tipo: 'imagen', ...r, bytes: bytesDe(r.datos) };
}

// Adjuntos de un movimiento (también los de su apunte de Apple Pay, si se casó con él).
export async function de(m) {
  const ids = [m.id, m.provisionalDe].filter(Boolean);
  const listas = await Promise.all(ids.map((id) => db.todos('adjuntos', 'movimiento', id)));
  return listas.flat().sort((a, b) => (a.fecha > b.fecha ? 1 : -1));
}

// Ids de los movimientos con algún adjunto (incluye los casados con un apunte que lo tenía).
export async function movimientosConAdjunto(movs = null) {
  const ids = await db.clavesIndice('adjuntos', 'movimiento');
  if (movs && ids.size) for (const m of movs) if (m.provisionalDe && ids.has(m.provisionalDe)) ids.add(m.id);
  return ids;
}

// data URL → File (sin fetch: la CSP no deja leer data: con connect-src 'self').
export function aFichero(a) {
  const [cab, b64] = a.datos.split(',');
  const tipo = (cab.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream';
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new File([u8], a.nombre, { type: tipo });
}
