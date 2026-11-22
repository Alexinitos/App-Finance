"""v2.3 · precios con respaldo, categorización (medir y pistas nuevas), importar varios ficheros y Apple Pay."""
import json
import re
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
    expect(pagina.locator("#acierto-medido")).to_have_text(re.compile(r"^(9[5-9]|100) %$"))  # v2.6: con el umbral calibrado, al menos el 95 %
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


def test_apunte_desde_el_enlace_del_atajo():
    """B-119: lee importe, comercio y fecha tal como los da Atajos, en español o en inglés."""
    guion = """
    const a = await import(process.argv[1]);
    const hoy = '2026-11-21';
    console.log(JSON.stringify({
      imp: ['12,50 €', '€12.50', '1.234,56 €', '1,234.56', '-3,20', '0', 'x'].map(a.leerImporte),
      fechas: ['21 nov 2026, 13:05', '2026-11-20T10:00:00', '19/11/2026', ''].map((f) => a.leerFecha(f, hoy)),
      ap: a.leerApunte('#/apunte?importe=12%2C50%20%E2%82%AC&comercio=Mercadona&fecha=2026-11-20%2013%3A05&tarjeta=Visa', hoy),
      falta: a.leerApunte('#/apunte?importe=12', hoy),
    }));
    """
    r = node(guion, APPJS / "apuntes.js")
    assert r["imp"] == [-1250, -1250, -123456, -123456, -320, None, None]
    assert r["fechas"] == ["2026-11-21", "2026-11-20", "2026-11-19", "2026-11-21"]
    ap = r["ap"]
    assert ap["importe"] == -1250 and ap["fecha"] == "2026-11-20" and ap["descripcion"] == "MERCADONA" and ap["provisional"] and ap["banco"] == "provisional"
    assert ap["id"] == "ap:2026-11-20:13:05:-1250:MERCADONA"
    assert r["falta"] is None


def test_provisional_se_casa_al_importar_y_vuelve_al_deshacer(pagina):
    """B-119: el provisional único se casa con el real (que hereda tu categoría); con duda se queda; deshacer lo devuelve."""
    from ficheros import ibercaja_excel
    pagina.evaluate("""async () => {
      await (await import('/js/clasificador.js')).sembrarCategorias();
      const db = await import('/js/db.js');
      const base = { banco: 'provisional', provisional: true, concepto: 'APPLE PAY', seq: 0 };
      await db.guardar('movimientos',
        { ...base, id: 'ap:tel', fecha: '2026-10-27', importe: -2399, descripcion: 'TELEFONIA INVENTADA', categoria: 'telefono', revisado: true },
        { ...base, id: 'ap:super', fecha: '2026-10-30', importe: -2063, descripcion: 'SUPERMERCADO EJEMPLO', categoria: null, revisado: false });
    }""")
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", files=[{"name": "extracto.xlsx", "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "buffer": ibercaja_excel()}])
    pagina.get_by_role("button", name="Importar").click()
    pagina.wait_for_url(lambda u: u.endswith('#/revisar') or u.endswith('#/movimientos'))
    estado = """async () => {
      const db = await import('/js/db.js');
      const ms = await db.todos('movimientos');
      const tel = ms.find((m) => m.descripcion === 'TELEFONIA INVENTADA' && m.banco === 'ibercaja');
      return { prov: ms.filter((m) => m.provisional).map((m) => m.id).sort(), tel: tel ? [tel.categoria, tel.revisado, tel.provisionalDe] : null,
        lotes: (await db.todos('lotes')).map((l) => l.id) };
    }"""
    r = pagina.evaluate(estado)
    assert r["prov"] == ["ap:super"]  # dos cargos iguales del súper: hay duda y no se toca
    assert r["tel"] == ["telefono", True, "ap:tel"]
    pagina.evaluate("async (id) => (await import('/js/db.js')).deshacerLote(id)", r["lotes"][0])
    r = pagina.evaluate(estado)
    assert r["prov"] == ["ap:super", "ap:tel"] and r["tel"] is None
    assert not pagina.errores
