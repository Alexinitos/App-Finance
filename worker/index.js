// B-098: precios de la cartera desde la propia web. La app solo llama a /api/precios del mismo dominio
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

// Elige la cotización en euros de un ISIN: Xetra primero, luego otras bolsas europeas en EUR.
export function elegirSimbolo(busqueda) {
  const quotes = (busqueda?.quotes || []).filter((q) => q.symbol && (q.quoteType === 'ETF' || q.quoteType === 'EQUITY' || q.quoteType === 'MUTUALFUND'));
  const orden = ['.DE', '.F', '.MI', '.AS', '.PA', '.MC', '.VI', '.BR'];
  for (const suf of orden) {
    const q = quotes.find((x) => x.symbol.endsWith(suf));
    if (q) return q.symbol;
  }
  return null;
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

async function simboloDe(id) {
  if (CRIPTO.test(id)) return `${id}-EUR`;
  const b = await pedir(`https://query2.finance.yahoo.com/v1/finance/search?q=${id}&quotesCount=8&newsCount=0`, 30 * 24 * HORA);
  return elegirSimbolo(b);
}

async function precioDe(id, desde) {
  const simbolo = await simboloDe(id);
  if (!simbolo) throw new Error('No encuentro una cotización en euros');
  const p1 = Math.floor(Date.parse(desde + 'T00:00:00Z') / 1000);
  const hoy = Math.floor(Date.now() / 86400000) * 86400; // la caché se renueva cada día para el histórico
  const g = await pedir(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(simbolo)}?period1=${p1}&period2=${hoy + 86400}&interval=1d`, HORA);
  const r = leerGrafico(g);
  if (!r) throw new Error('Sin datos de cotización');
  if (r.moneda !== 'EUR') throw new Error(`Cotiza en ${r.moneda}, no en euros`);
  return { ...r, simbolo };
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/precios') {
      if (request.method !== 'GET') return json({ error: 'Método no permitido' }, 405);
      return precios(url);
    }
    return env.ASSETS.fetch(request);
  },
};
