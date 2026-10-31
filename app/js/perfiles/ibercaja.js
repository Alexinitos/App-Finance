// Perfil de banco: Ibercaja, "Detalle de movimientos de cuenta" (.xlsx).
// Cabecera en la fila con "Fecha Operacion" e "Importe"; filas más recientes primero.

import { aCentimos, aFecha, sinAcentos } from '../formatos.js';

const COLUMNAS = {
  orden: 'n orden',
  fechaOperacion: 'fecha operacion',
  fechaValor: 'fecha valor',
  concepto: 'concepto',
  descripcion: 'descripcion',
  referencia: 'referencia',
  importe: 'importe',
  saldo: 'saldo',
};

export const id = 'ibercaja';
export const nombre = 'Ibercaja';

function clave(v) {
  return sinAcentos(v).replace(/º/g, '').replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
}

function buscarCabecera(filas) {
  for (let i = 0; i < Math.min(filas.length, 30); i++) {
    const claves = (filas[i] || []).map(clave);
    if (claves.includes('fecha operacion') && claves.includes('importe') && claves.includes('saldo')) {
      const mapa = {};
      for (const [campo, texto] of Object.entries(COLUMNAS)) mapa[campo] = claves.indexOf(texto);
      return { fila: i, mapa };
    }
  }
  return null;
}

export function reconoce(filas) {
  return buscarCabecera(filas) !== null;
}

export function leer(filas) {
  const cab = buscarCabecera(filas);
  if (!cab) throw new Error('No parece un extracto de Ibercaja');
  const { mapa } = cab;
  const celda = (f, campo) => (mapa[campo] >= 0 ? f[mapa[campo]] : null);
  const movimientos = [];
  const errores = [];
  for (let i = cab.fila + 1; i < filas.length; i++) {
    const f = filas[i];
    if (!f || f.every((v) => v === null || v === '')) continue;
    const m = {
      fila: i + 1,
      orden: Number(celda(f, 'orden')) || null,
      fecha: aFecha(celda(f, 'fechaOperacion')),
      fechaValor: aFecha(celda(f, 'fechaValor')),
      concepto: String(celda(f, 'concepto') ?? '').trim(),
      descripcion: String(celda(f, 'descripcion') ?? '').trim(),
      referencia: String(celda(f, 'referencia') ?? '').trim(),
      importe: aCentimos(celda(f, 'importe')),
      saldo: aCentimos(celda(f, 'saldo')),
    };
    if (!m.fecha || m.importe === null) { errores.push(i + 1); continue; }
    movimientos.push(m);
  }
  // El banco lista del más reciente al más antiguo: se devuelve en orden cronológico.
  movimientos.reverse();
  return { banco: id, movimientos, errores };
}
