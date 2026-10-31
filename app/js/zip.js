// Lector ZIP mínimo (sin librerías): directorio central + Stored / Deflate.
// Devuelve un Map nombre → función async que entrega los bytes descomprimidos.

export async function leerZip(buffer) {
  const bytes = new Uint8Array(buffer);
  const vista = new DataView(buffer);
  // Fin del directorio central: firma 0x06054b50, buscada desde el final.
  let fin = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (vista.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  }
  if (fin < 0) throw new Error('No es un fichero ZIP válido');
  const total = vista.getUint16(fin + 10, true);
  let p = vista.getUint32(fin + 16, true);
  const entradas = new Map();
  const dec = new TextDecoder();
  for (let n = 0; n < total; n++) {
    if (vista.getUint32(p, true) !== 0x02014b50) throw new Error('Directorio ZIP dañado');
    const metodo = vista.getUint16(p + 10, true);
    const tamComp = vista.getUint32(p + 20, true);
    const lnNombre = vista.getUint16(p + 28, true);
    const lnExtra = vista.getUint16(p + 30, true);
    const lnComent = vista.getUint16(p + 32, true);
    const local = vista.getUint32(p + 42, true);
    const nombre = dec.decode(bytes.subarray(p + 46, p + 46 + lnNombre));
    entradas.set(nombre, async () => {
      const lnN = vista.getUint16(local + 26, true);
      const lnE = vista.getUint16(local + 28, true);
      const ini = local + 30 + lnN + lnE;
      const datos = bytes.subarray(ini, ini + tamComp);
      if (metodo === 0) return datos;
      if (metodo === 8) return inflar(datos);
      throw new Error('Compresión ZIP no soportada: ' + metodo);
    });
    p += 46 + lnNombre + lnExtra + lnComent;
  }
  return entradas;
}

async function inflar(datos) {
  const flujo = new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}
