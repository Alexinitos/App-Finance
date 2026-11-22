// B-010: del texto del banco a un comercio (clave para reglas y nombre para mostrar).

const PREFIJOS = /^(SC|SQ|MNI|AWX|SUMUP|ZTL|PAYPAL|IZ|SP)\s*[-*]\s*/;
const COLA = new Set(['SA', 'SL', 'SAS', 'SPRL', 'SLU', 'S', 'A', 'L', 'SARL', 'GMBH', 'LTD', 'BV', 'INC', 'FR', 'ES', 'IE', 'NL', 'DE', 'AD', 'SK', 'BE']);

function titulo(s) {
  return s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase());
}

function persona(texto, marca) {
  const m = texto.match(new RegExp(marca + ':\\s*(.+)$'));
  return m ? m[1].trim() : '';
}

// Devuelve { clave, nombre, persona?, nota? } (congelado: se comparte entre llamadas).
// Se recuerda por texto: categorizar, el modelo y la medición normalizan los mismos miles de movimientos.
const recordados = new Map();
export function normalizarComercio(descripcion, concepto = '') {
  const k = String(descripcion ?? '') + '\u0001' + String(concepto ?? '');
  let r = recordados.get(k);
  if (!r) {
    if (recordados.size > 20000) recordados.clear();
    r = Object.freeze(calcular(descripcion, concepto));
    recordados.set(k, r);
  }
  return r;
}

function calcular(descripcion, concepto = '') {
  const original = String(descripcion ?? '').trim();
  const D = original.toUpperCase();
  const CON = String(concepto ?? '').toUpperCase();

  if (D.startsWith('BIZUM') || CON === 'IBERCAJA PAY') {
    const enviado = /BIZUM CARGO/.test(D);
    const quien = persona(D, enviado ? 'BENEF' : 'ORDEN') || D.replace(/^BIZUM (CARGO|ABONO)\s+/, '').split(/\s+/).slice(0, 3).join(' ');
    return { clave: enviado ? 'BIZUM ENVIADO' : 'BIZUM RECIBIDO', nombre: 'Bizum · ' + titulo(quien), persona: quien, nota: notaLibre(D, quien) };
  }
  if (CON.startsWith('TRANSFERENCIA')) {
    const sale = /BENEF:/.test(D);
    const quien = persona(D, sale ? 'BENEF' : 'ORDEN');
    if (quien) return { clave: sale ? 'TRANSFERENCIA ENVIADA' : 'TRANSFERENCIA RECIBIDA', nombre: 'Transferencia · ' + titulo(quien), persona: quien, nota: notaLibre(D, quien) };
  }

  let s = D.replace(/Ñ/g, ' ');
  s = s.split(/\s{2,}/)[0];              // formato de ancho fijo: comercio, ciudad, país
  s = s.split('\\')[0];                  // "METRO BARCELONA \BA"
  s = s.replace(PREFIJOS, '');
  s = s.replace(/[*.,/#:_]/g, ' ');
  let partes = s.split(/\s+/).filter(Boolean)
    .map((t, i) => {
      if (i > 0 && /^\d+$/.test(t)) return '';            // "BAR DEL BARRIO 12"
      if ((t.match(/\d/g) || []).length < 3) return t;
      // Números de tienda y referencias fuera; "FUSE126236316" en primera posición conserva "FUSE".
      const letras = t.match(/^[A-Z]{3,}/);
      return i === 0 && letras ? letras[0] : '';
    })
    .filter((t) => t && !/^\*+\d*$/.test(t));
  while (partes.length > 1 && COLA.has(partes[partes.length - 1])) partes.pop();
  let clave = partes.join(' ').trim();
  if (!clave) clave = CON || 'MOVIMIENTO';
  return { clave, nombre: titulo(clave) };
}

// Palabras libres de una transferencia o Bizum (sin el nombre de la persona).
function notaLibre(D, quien) {
  let t = D.replace(/^BIZUM (CARGO|ABONO)\s+/, '').replace(/\.?\s*(BENEF|ORDEN):.*$/, '');
  for (const w of String(quien).split(/\s+/)) if (w) t = t.replace(new RegExp('\\b' + w + '\\b', 'g'), ' ');
  t = t.replace(/BIZUM (CARGO|ABONO)|SIN CONCEPTO/g, ' ').replace(/[^A-ZÁÉÍÓÚÜÑ ]/g, ' ').replace(/\s+/g, ' ').trim();
  return t;
}
