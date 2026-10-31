// Conversión de formatos: importes a céntimos enteros y fechas a AAAA-MM-DD.

// "-1.100,50" | "3204,69" | -3.6 (número si el fichero se guardó en Excel) → céntimos.
export function aCentimos(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor === 'number') return Math.round(valor * 100);
  let s = String(valor).trim().replace(/\s|€/g, '');
  const negativo = s.startsWith('-') || (s.startsWith('(') && s.endsWith(')'));
  s = s.replace(/[-+()]/g, '').replace(/\./g, '');
  const [ent, dec = ''] = s.split(',');
  if (!/^\d+$/.test(ent) || !/^\d*$/.test(dec)) return null;
  const c = Number(ent) * 100 + Number((dec + '00').slice(0, 2));
  return negativo ? -c : c;
}

// "30/10/2026" | número de serie de Excel → "2026-10-30".
export function aFecha(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor === 'number') {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(valor) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const m = String(valor).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

export function sinAcentos(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
