// B-098: lógica de precios (sin estado). index.js solo exporta el manejador: Cloudflare trata cada export
// con nombre del módulo principal como un punto de entrada, así que estas funciones viven aquí.
// Precios de la cartera desde la propia web. La app solo llama a /api/precios del mismo dominio
// (CSP connect-src 'self'); este Worker busca la cotización fuera. Solo recibe ISIN o símbolos de cripto:
// nunca importes, participaciones ni datos personales. Todo lo demás lo sirven los ficheros de app/.
//
// GET /api/precios?ids=IE00B5BMR087,BTC&desde=2025-03-01
// → { precios: { ISIN: { precio, fecha, moneda, simbolo, historico: [[fecha, precio], …] } }, errores: { ISIN: texto } }

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const CRIPTO = /^[A-Z]{2,6}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = 3600;
const UA = 'Mozilla/5.0 (compatible; Finanzas/2.2)';

const CABECERAS = {
  'content-type': 'application/json; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'private, max-age=900',
};

const json = (obj, estado = 200) => new Response(JSON.stringify(obj), { status: estado, headers: CABECERAS });

// Bolsas europeas en euros, por orden de preferencia (Xetra primero).
const BOLSAS_EUR = ['.DE', '.F', '.MI', '.AS', '.PA', '.MC', '.VI', '.BR'];
const MAX_CANDIDATOS = 6;

const cotizables = (busqueda) => (busqueda?.quotes || []).filter((q) => q.symbol && (q.quoteType === 'ETF' || q.quoteType === 'EQUITY' || q.quoteType === 'MUTUALFUND'));

// Elige la cotización en euros de un ISIN: Xetra primero, luego otras bolsas europeas en EUR.
export function elegirSimbolo(busqueda) {
  return candidatos(busqueda)[0] || null;
}

// B-110: símbolos a probar, en orden. Primero los que la búsqueda ya da en bolsas en euros; si solo hay
// otras bolsas (p. ej. IWDA.L, en dólares), el mismo símbolo en bolsas europeas (IWDA.AS…) y, al final,
// Stuttgart. Quien llama
// comprueba en el gráfico que la moneda es EUR.
export function candidatos(busqueda) {
  const quotes = cotizables(busqueda);
  const salida = [];
  for (const suf of BOLSAS_EUR) for (const q of quotes) if (q.symbol.endsWith(suf)) salida.push(q.symbol);
  for (const q of quotes) {
    const raiz = q.symbol.split('.')[0];
    if (!/^[A-Z0-9]{2,6}$/.test(raiz)) continue;
    for (const suf of ['.AS', '.DE', '.MI']) salida.push(raiz + suf);
  }
  // Último recurso: Stuttgart (.SG), que cotiza casi todo en euros aunque con menos volumen.
  for (const q of quotes) if (q.symbol.endsWith('.SG')) salida.push(q.symbol);
  return [...new Set(salida)].slice(0, MAX_CANDIDATOS);
}

// Convierte la respuesta del gráfico en { precio, fecha, moneda, historico }.
export function leerGrafico(datos) {
  const r = datos?.chart?.result?.[0];
  if (!r) return null;
  const moneda = r.meta?.currency;
  const ts = r.timestamp || [];
  const cierres = r.indicators?.quote?.[0]?.close || [];
  const historico = [];
  for (let i = 0; i < ts.length; i++) {
    const c = cierres[i];
    if (typeof c !== 'number' || !isFinite(c)) continue;
    const f = new Date(ts[i] * 1000).toISOString().slice(0, 10);
    if (historico.length && historico[historico.length - 1][0] === f) historico[historico.length - 1][1] = round(c);
    else historico.push([f, round(c)]);
  }
  const precio = typeof r.meta?.regularMarketPrice === 'number' ? round(r.meta.regularMarketPrice) : historico[historico.length - 1]?.[1];
  const fecha = r.meta?.regularMarketTime ? new Date(r.meta.regularMarketTime * 1000).toISOString().slice(0, 10) : historico[historico.length - 1]?.[0];
  if (typeof precio !== 'number') return null;
  return { precio, fecha, moneda, historico };
}

const round = (n) => Math.round(n * 10000) / 10000;

async function pedir(url, ttl) {
  const cache = caches.default;
  const clave = new Request(url);
  let res = await cache.match(clave);
  if (!res) {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
    if (!r.ok) throw new Error(`La fuente respondió ${r.status}`);
    res = new Response(await r.text(), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ttl}` } });
    await cache.put(clave, res.clone());
  }
  return res.json();
}

async function simbolosDe(id) {
  if (CRIPTO.test(id)) return [`${id}-EUR`];
  const b = await pedir(`https://query2.finance.yahoo.com/v1/finance/search?q=${id}&quotesCount=8&newsCount=0`, 30 * 24 * HORA);
  return candidatos(b);
}

async function grafico(simbolo, desde) {
  const p1 = Math.floor(Date.parse(desde + 'T00:00:00Z') / 1000);
  const hoy = Math.floor(Date.now() / 86400000) * 86400; // la caché se renueva cada día para el histórico
  return leerGrafico(await pedir(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(simbolo)}?period1=${p1}&period2=${hoy + 86400}&interval=1d`, HORA));
}

async function precioDe(id, desde) {
  const simbolos = await simbolosDe(id);
  if (!simbolos.length) throw new Error('No encuentro una cotización en euros');
  let motivo = 'Sin datos de cotización';
  for (const simbolo of simbolos) {
    let r = null;
    try { r = await grafico(simbolo, desde); } catch { continue; } // ese símbolo no existe en esa bolsa
    if (!r) continue;
    if (r.moneda === 'EUR') return { ...r, simbolo };
    motivo = `Cotiza en ${r.moneda}, no en euros`;
  }
  throw new Error(motivo);
}

export async function precios(url) {
  const ids = [...new Set(String(url.searchParams.get('ids') || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean))];
  const desde = url.searchParams.get('desde') || new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
  if (!ids.length || ids.length > 20 || !ids.every((i) => ISIN.test(i) || CRIPTO.test(i))) return json({ error: 'Identificadores no válidos' }, 400);
  if (!FECHA.test(desde)) return json({ error: 'Fecha no válida' }, 400);
  const salida = { precios: {}, errores: {} };
  await Promise.all(ids.map(async (id) => {
    try { salida.precios[id] = await precioDe(id, desde); } catch (e) { salida.errores[id] = e.message; }
  }));
  return json(salida);
}
