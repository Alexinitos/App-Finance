// Nombres para mostrar de cada banco (id del perfil → nombre).
export const NOMBRES_BANCO = { ibercaja: 'Ibercaja', traderepublic: 'Trade Republic' };

// B-117: fichero que exporta cada banco (para elegirlo directamente desde su fila en Importar).
export const FICHERO_BANCO = { ibercaja: '.xlsx,.xlsm', traderepublic: '.csv' };

// Estado de cada banco con datos: último movimiento, días sin importar y última importación.
// Los apuntes provisionales (Apple Pay) no cuentan: no vienen de ningún extracto.
export function estadoBancos(movs, lotes, hoy) {
  const ultimo = new Map();
  for (const m of movs) {
    if (m.provisional || !NOMBRES_BANCO[m.banco]) continue;
    if (!ultimo.has(m.banco) || m.fecha > ultimo.get(m.banco)) ultimo.set(m.banco, m.fecha);
  }
  const importado = new Map();
  for (const l of lotes) if (!importado.has(l.banco) || l.creado > importado.get(l.banco)) importado.set(l.banco, l.creado);
  return [...ultimo].map(([banco, fecha]) => ({
    banco, nombre: NOMBRES_BANCO[banco], ultimo: fecha,
    dias: Math.max(0, Math.round((Date.parse(hoy) - Date.parse(fecha)) / 86400000)),
    importado: importado.get(banco)?.slice(0, 10) || null,
  })).sort((a, b) => b.dias - a.dias);
}
