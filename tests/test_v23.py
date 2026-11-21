"""v2.3 · precios con respaldo, categorización (medir y pistas nuevas), importar varios ficheros y Apple Pay."""
import json
import pathlib
import subprocess

RAIZ = pathlib.Path(__file__).resolve().parent.parent


def node(guion, *args):
    salida = subprocess.run(["node", "--input-type=module", "-e", guion, *map(str, args)], capture_output=True, text=True, timeout=30)
    assert salida.returncode == 0, salida.stderr
    return json.loads(salida.stdout)


def test_precios_prueba_otras_bolsas_si_solo_hay_dolares():
    """B-110: si la búsqueda solo da una bolsa en dólares, prueba el mismo símbolo en bolsas en euros y Stuttgart."""
    guion = """
    const w = await import(process.argv[1]);
    globalThis.caches = { default: { match: async () => null, put: async () => {} } };
    const busquedas = {
      IE00TEST0001: { quotes: [{ symbol: 'XWLD.L', quoteType: 'ETF' }] },
      IE00TEST0002: { quotes: [{ symbol: 'XALL.L', quoteType: 'ETF' }, { symbol: 'IE00TEST0002.SG', quoteType: 'MUTUALFUND' }] },
      IE00TEST0003: { quotes: [{ symbol: 'XUSD.L', quoteType: 'ETF' }] },
    };
    const eur = (p) => ({ chart: { result: [{ meta: { currency: 'EUR', regularMarketPrice: p, regularMarketTime: 1793577600 }, timestamp: [], indicators: { quote: [{ close: [] }] } }] } });
    const usd = { chart: { result: [{ meta: { currency: 'USD', regularMarketPrice: 9 }, timestamp: [], indicators: { quote: [{ close: [] }] } }] } };
    const graficos = { 'XWLD.DE': eur(120), 'IE00TEST0002.SG': eur(150), 'XUSD.AS': usd };
    const pedidas = [];
    globalThis.fetch = async (url) => {
      const u = String(url); pedidas.push(u);
      if (u.includes('/search')) return new Response(JSON.stringify(busquedas[new URL(u).searchParams.get('q')]));
      const s = decodeURIComponent(u.split('/chart/')[1].split('?')[0]);
      return graficos[s] ? new Response(JSON.stringify(graficos[s])) : new Response('', { status: 404 });
    };
    const r = await (await w.precios(new URL('https://x/api/precios?ids=IE00TEST0001,IE00TEST0002,IE00TEST0003&desde=2026-01-01'))).json();
    console.log(JSON.stringify({ r, cand: w.candidatos(busquedas.IE00TEST0002), soloIds: pedidas.every((u) => !/importe|particip/i.test(u)) }));
    """
    r = node(guion, RAIZ / "worker" / "precios.js")
    p = r["r"]["precios"]
    assert p["IE00TEST0001"]["simbolo"] == "XWLD.DE" and p["IE00TEST0001"]["precio"] == 120
    assert p["IE00TEST0002"]["simbolo"] == "IE00TEST0002.SG"
    assert r["r"]["errores"]["IE00TEST0003"] == "Cotiza en USD, no en euros"
    assert r["cand"] == ["XALL.AS", "XALL.DE", "XALL.MI", "IE00TEST0002.SG"]
    assert r["soloIds"]
