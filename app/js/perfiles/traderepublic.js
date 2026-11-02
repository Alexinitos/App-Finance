// B-031: perfil de Trade Republic, «Exportación de transacciones» (.csv).
// Columnas: datetime, date, account_type, category, type, asset_class, name, symbol, shares, price, amount, fee,
// tax, currency, original_amount, original_currency, fx_rate, description, transaction_id, counterparty_name,
// counterparty_iban, payment_reference, mcc_code. Importes con punto decimal, en euros.
// La cuenta de efectivo va a movimientos; las compras y ventas, además, a operaciones de inversión.
// El fichero no trae saldo: se calcula sumando (ver importar.js · recalcularSaldos).

export const id = 'traderepublic';
export const nombre = 'Trade Republic';
export const sinSaldo = true;

const NECESARIAS = ['datetime', 'date', 'type', 'amount', 'transaction_id'];

const centimos = (s) => (s === '' || s == null ? 0 : Math.round(Number(s) * 100));
const num = (s) => (s === '' || s == null ? null : Number(s));

export function reconoce(filas) {
  const cab = (filas[0] || []).map((c) => String(c).trim().toLowerCase());
  return NECESARIAS.every((c) => cab.includes(c)) && cab.includes('counterparty_name');
}

// Concepto y descripción al estilo de un extracto, para que el resto del motor (comercios, traspasos) funcione igual.
function describir(f) {
  const t = f.type;
  const quien = String(f.counterparty_name || '').trim().toUpperCase();
  if (t.startsWith('CARD_TRANSACTION')) return ['TARJETA TRADE REPUBLIC', String(f.name || f.description || 'Tarjeta').trim()];
  if (t.startsWith('TRANSFER') && t.endsWith('INBOUND')) return ['TRANSFERENCIA RECIBIDA', quien ? `TRANSFERENCIA ORDEN: ${quien}` : 'TRANSFERENCIA RECIBIDA'];
  if (t.startsWith('TRANSFER') && t.endsWith('OUTBOUND')) return ['TRANSFERENCIA EMITIDA', quien ? `TRANSFERENCIA BENEF: ${quien}` : 'TRANSFERENCIA ENVIADA'];
  if (t === 'INTEREST_PAYMENT') return ['INTERESES', 'INTERESES TRADE REPUBLIC'];
  if (t === 'BENEFITS_SAVEBACK') return ['SAVEBACK', 'SAVEBACK TRADE REPUBLIC'];
  if (t === 'BUY') return ['COMPRA DE VALORES', `COMPRA ${String(f.name || f.symbol).toUpperCase()}`];
  if (t === 'SELL') return ['VENTA DE VALORES', `VENTA ${String(f.name || f.symbol).toUpperCase()}`];
  if (t === 'DIVIDEND') return ['DIVIDENDO', `DIVIDENDO ${String(f.name || f.symbol).toUpperCase()}`];
  return [t.replace(/_/g, ' '), String(f.description || t).trim().toUpperCase()];
}

export function leer(filas) {
  const cab = filas[0].map((c) => String(c).trim().toLowerCase());
  const registros = filas.slice(1).filter((f) => f.some((v) => v !== '')).map((f, i) => {
    const o = { fila: i + 2 };
    cab.forEach((c, j) => { o[c] = f[j] ?? ''; });
    return o;
  });
  registros.sort((a, b) => (a.datetime < b.datetime ? -1 : a.datetime > b.datetime ? 1 : 0));
  const movimientos = [];
  const operaciones = [];
  const errores = [];
  const seqDia = new Map();
  for (const f of registros) {
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(f.date) ? f.date : String(f.datetime).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || f.amount === '' || !f.transaction_id) { errores.push(f.fila); continue; }
    if (f.currency && f.currency !== 'EUR') { errores.push(f.fila); continue; }
    const [concepto, descripcion] = describir(f);
    // Lo que se mueve en la cuenta: importe + comisión + impuestos (los intereses llegan con la retención aparte).
    const importe = centimos(f.amount) + centimos(f.fee) + centimos(f.tax);
    const seq = (seqDia.get(fecha) || 0) + 1;
    seqDia.set(fecha, seq);
    movimientos.push({
      fila: f.fila, fecha, fechaValor: fecha, concepto, descripcion, referencia: '', importe, saldo: null, seq,
      idExterno: f.transaction_id, cuenta: f.account_type === 'PEA' ? 'pea' : 'efectivo',
      mcc: f.mcc_code || null, divisaOriginal: f.original_currency || null,
    });
    if ((f.type === 'BUY' || f.type === 'SELL') && f.symbol) {
      const participaciones = num(f.shares);
      if (!participaciones) { errores.push(f.fila); continue; }
      operaciones.push({
        idExterno: f.transaction_id, fecha, isin: f.symbol, nombre: String(f.name || f.symbol).trim(),
        clase: f.asset_class === 'CRYPTO' ? 'cripto' : f.asset_class === 'FUND' ? 'fondo' : (f.asset_class || 'otro').toLowerCase(),
        tipo: f.type === 'BUY' ? 'compra' : 'venta',
        participaciones: f.type === 'SELL' ? -Math.abs(participaciones) : Math.abs(participaciones),
        importe: Math.abs(centimos(f.amount)), // céntimos que salen (compra) o entran (venta), sin comisión
        comision: Math.abs(centimos(f.fee)),
        precio: num(f.price), // euros por participación, con decimales
        plan: /savings plan/i.test(f.description || ''),
      });
    }
  }
  return { banco: id, movimientos, operaciones, errores };
}
