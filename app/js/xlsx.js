// Lector XLSX mínimo: primera hoja como matriz de filas.
// Soporta cadenas compartidas, en línea y "str", prefijos de espacio de nombres
// (x:c) y celdas sin atributo r (posición implícita), como el extracto de Ibercaja.

import { leerZip } from './zip.js';

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';

// Primera hoja como matriz de filas.
export async function leerXlsx(buffer) {
  const libro = await abrirLibro(buffer);
  return libro.leer(libro.hojas[0]);
}

// Libro con varias hojas: { hojas: [nombres], leer(nombre) → filas }.
export async function abrirLibro(buffer) {
  const zip = await leerZip(buffer);
  const texto = async (ruta) => {
    const f = zip.get(ruta);
    if (!f) return null;
    return new TextDecoder().decode(await f()).replace(/^﻿/, '');
  };
  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');

  const libro = xml(await texto('xl/workbook.xml'));
  const hojas = [...libro.getElementsByTagNameNS(NS, 'sheet')];
  if (!hojas.length) throw new Error('El libro no tiene hojas');

  const rels = xml(await texto('xl/_rels/workbook.xml.rels'));
  const destinos = new Map();
  let rutaCadenas = 'xl/sharedStrings.xml';
  for (const r of rels.getElementsByTagNameNS(NS_PKG, 'Relationship')) {
    const destino = resolver(r.getAttribute('Target'));
    destinos.set(r.getAttribute('Id'), destino);
    if (/sharedStrings$/.test(r.getAttribute('Type'))) rutaCadenas = destino;
  }
  const rutas = new Map(hojas.map((h, i) => [h.getAttribute('name'), destinos.get(h.getAttributeNS(NS_REL, 'id')) || `xl/worksheets/sheet${i + 1}.xml`]));

  const cadenas = [];
  const sCad = await texto(rutaCadenas);
  if (sCad) {
    for (const si of xml(sCad).getElementsByTagNameNS(NS, 'si')) {
      let v = '';
      for (const t of si.getElementsByTagNameNS(NS, 't')) v += t.textContent;
      cadenas.push(v);
    }
  }

  return {
    hojas: [...rutas.keys()],
    async leer(nombre) {
      if (!rutas.has(nombre)) throw new Error('No existe la hoja ' + nombre);
      return leerHoja(xml(await texto(rutas.get(nombre))), cadenas);
    },
  };
}

function leerHoja(doc, cadenas) {
  const filas = [];
  for (const fila of doc.getElementsByTagNameNS(NS, 'row')) {
    const nFila = Number(fila.getAttribute('r') || filas.length + 1) - 1;
    const valores = [];
    let col = 0;
    for (const c of fila.getElementsByTagNameNS(NS, 'c')) {
      const ref = c.getAttribute('r');
      if (ref) col = columna(ref);
      valores[col] = valorCelda(c, cadenas);
      col++;
    }
    filas[nFila] = valores;
  }
  return Array.from(filas, (f) => Array.from(f || [], (v) => (v === undefined ? null : v)));
}

function valorCelda(c, cadenas) {
  const tipo = c.getAttribute('t');
  const v = c.getElementsByTagNameNS(NS, 'v')[0];
  if (tipo === 'inlineStr') {
    let s = '';
    for (const t of c.getElementsByTagNameNS(NS, 't')) s += t.textContent;
    return s;
  }
  if (!v) return null;
  const s = v.textContent;
  if (tipo === 's') return cadenas[Number(s)] ?? '';
  if (tipo === 'str' || tipo === 'e') return s;
  if (tipo === 'b') return s === '1';
  const n = Number(s);
  return Number.isNaN(n) ? s : n;
}

function columna(ref) {
  const letras = ref.match(/^[A-Z]+/)[0];
  let n = 0;
  for (const l of letras) n = n * 26 + (l.charCodeAt(0) - 64);
  return n - 1;
}

function resolver(destino) {
  if (destino.startsWith('/')) return destino.slice(1);
  return 'xl/' + destino.replace(/^\.\//, '');
}
