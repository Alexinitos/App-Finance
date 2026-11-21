"""v2.3 · precios con respaldo, categorización (medir y pistas nuevas), importar varios ficheros y Apple Pay."""
import json
import pathlib
import subprocess

from playwright.sync_api import expect

from conftest import ir_a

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


APPJS = RAIZ / "app" / "js"
DATOS = RAIZ / "tests" / "js" / "datos_categorizacion.mjs"


def test_medir_hacia_atras_y_pistas_nuevas():
    """B-111 a B-114: la medición recorre lo confirmado como si fuera nuevo; importe fijo y persona suben lo asignado."""
    guion = """
    const [js, datos] = process.argv.slice(1);
    const { generar } = await import(datos);
    const { normalizarComercio } = await import(js + '/comercios.js');
    const md = await import(js + '/medir.js');
    const k = await import(js + '/categorizar.js');
    const mod = await import(js + '/modelo.js');
    const movs = generar().map((m) => ({ ...m, comercio: normalizarComercio(m.descripcion, m.concepto).clave }));
    const r = md.medir(movs);
    const pocos = md.medir(movs.slice(0, 29));
    // Persona con categorías mezcladas: propone, pero no asigna sola.
    const mezcla = movs.filter((m) => /JUAN PEREZ/.test(m.descripcion)).map((m, i) => ({ ...m, categoria: i % 2 ? 'bar' : 'restaurante', importe: -1000 - i }));
    const mem = k.memoriaDe(mezcla);
    const nuevo = { fecha: '2026-11-02', importe: -999, concepto: 'IBERCAJA PAY', descripcion: 'BIZUM CARGO BENEF: JUAN PEREZ' };
    const dudoso = k.categorizar(nuevo, { reglas: [], ...mem });
    // Alquiler: mismo importe a la misma persona en meses distintos → asigna solo.
    const alq = k.categorizar({ fecha: '2026-11-01', importe: -75000, concepto: 'TRANSFERENCIA', descripcion: 'NOVIEMBRE BENEF: MARTA RUIZ SOLER' }, { reglas: [], ...k.memoriaDe(movs) });
    console.log(JSON.stringify({ n: r.n, cob: r.cobertura, ac: r.acierto, fuentes: Object.keys(r.porFuente), pocos,
      dudoso: [dudoso.confianza, dudoso.motivo], alq: [alq.categoria, alq.confianza, alq.motivo],
      trozos: mod.rasgos({ descripcion: 'MERCADON ZARAGOZA', concepto: 'COMPRA TARJETA', importe: -100 }).filter((x) => x.startsWith('g:')) }));
    """
    r = node(guion, APPJS, DATOS)
    assert r["n"] == 392 and r["pocos"] is None
    assert r["cob"] >= 0.9 and r["ac"] >= 0.95
    assert {"fijo", "persona", "historial"} <= set(r["fuentes"])
    assert r["dudoso"][0] != "alta" and r["dudoso"][1] == "persona"
    assert r["alq"] == ["alquiler", "alta", "fijo"]
    assert r["trozos"] == ["g:MER", "g:ERC", "g:RCA", "g:CAD", "g:ADO", "g:DON"]


def test_ajustes_muestra_el_acierto_medido(pagina):
    """B-111: Ajustes › Aprendizaje enseña el acierto y lo asignado solo, medidos en el dispositivo."""
    movs = node("const { generar } = await import(process.argv[1]); console.log(JSON.stringify(generar()));", DATOS)
    pagina.evaluate("""async (movs) => {
      const { normalizarComercio } = await import('/js/comercios.js');
      const db = await import('/js/db.js');
      await db.guardar('movimientos', ...movs.map((m) => ({ ...m, comercio: normalizarComercio(m.descripcion, m.concepto).clave })));
    }""", movs)
    ir_a(pagina, "ajustes/aprendizaje")
    expect(pagina.locator("#acierto-medido")).to_have_text("100 %")
    expect(pagina.locator("#cobertura")).to_contain_text("%")
    assert not pagina.errores


def test_importar_varios_ficheros_a_la_vez(pagina):
    """B-116: Ibercaja y Trade Republic juntos: se previsualizan e importan uno tras otro; un fichero raro no corta la cola."""
    from ficheros import ibercaja_excel
    from test_v22_datos import CSV
    pagina.evaluate("async () => (await import('/js/clasificador.js')).sembrarCategorias()")
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", files=[
        {"name": "extracto.xlsx", "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "buffer": ibercaja_excel()},
        {"name": "raro.csv", "mimeType": "text/csv", "buffer": b"a,b\n1,2\n"},
        {"name": "Exportacion.csv", "mimeType": "text/csv", "buffer": CSV.encode()},
    ])
    expect(pagina.get_by_text("extracto.xlsx · 1 de 3")).to_be_visible()
    pagina.get_by_role("button", name="Importar").click()
    expect(pagina.get_by_text("raro.csv: No reconozco este CSV")).to_be_visible()
    pagina.get_by_role("button", name="Siguiente fichero").click()
    expect(pagina.get_by_text("Exportacion.csv · 3 de 3")).to_be_visible()
    pagina.get_by_role("button", name="Importar 8 movimientos").click()
    pagina.wait_for_url(lambda u: u.endswith('#/revisar') or u.endswith('#/movimientos'))
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const ms = await db.todos('movimientos');
      return { bancos: [...new Set(ms.map((m) => m.banco))].sort(), lotes: (await db.todos('lotes')).length };
    }""")
    assert r == {"bancos": ["ibercaja", "traderepublic"], "lotes": 2}
    assert not pagina.errores
