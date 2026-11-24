"""v2.2 · datos: Trade Republic (CSV), inversiones, precios desde la propia web, esquema 5 y Worker."""
import json
import pathlib
import subprocess

from playwright.sync_api import expect

from conftest import ir_a

RAIZ = pathlib.Path(__file__).resolve().parent.parent

CAB = "datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,original_amount,original_currency,fx_rate,description,transaction_id,counterparty_name,counterparty_iban,payment_reference,mcc_code"


def fila(dt, tipo, amount, tid, categoria="CASH", clase="", nombre="", simbolo="", shares="", price="", fee="", tax="", desc="", quien="", mcc=""):
    return ",".join(f'"{v}"' for v in [dt, dt[:10], "DEFAULT", categoria, tipo, clase, nombre, simbolo, shares, price, amount, fee, tax, "EUR", "", "", "", desc, tid, quien, "", "", mcc])


# Datos inventados: una transferencia de entrada, compras de un ETF y de bitcoin, una tarjeta, intereses y saveback.
CSV = "\n".join([
    CAB,
    fila("2026-01-02T09:00:00Z", "TRANSFER_INBOUND", "1000.00", "t-01", desc="Incoming transfer", quien="ANA PRUEBA EJEMPLO"),
    fila("2026-01-05T10:00:00Z", "BUY", "-200.00", "t-02", "TRADING", "FUND", "Indice Mundial (Acc)", "IE00TEST0001", "2.0000", "100.00", "-1.00", desc="Buy trade"),
    fila("2026-02-05T10:00:00Z", "BUY", "-220.00", "t-03", "TRADING", "FUND", "Indice Mundial (Acc)", "IE00TEST0001", "2.0000", "110.00", desc="Savings plan execution"),
    fila("2026-02-06T10:00:00Z", "BUY", "-50.00", "t-04", "TRADING", "CRYPTO", "Bitcoin", "BTC", "0.0010", "50000.00", desc="Buy trade"),
    fila("2026-02-10T12:00:00Z", "CARD_TRANSACTION", "-23.40", "t-05", nombre="SUPER BARRIO", desc="TR Card Transaction", mcc="5411"),
    fila("2026-03-01T08:00:00Z", "INTEREST_PAYMENT", "3.00", "t-06", tax="-0.57", desc="Interest payment"),
    fila("2026-03-02T08:00:00Z", "BENEFITS_SAVEBACK", "5.00", "t-07", clase="FUND", nombre="Indice Mundial (Acc)", simbolo="IE00TEST0001", desc="Your Saveback payment"),
    fila("2026-03-02T08:01:00Z", "BUY", "-5.00", "t-08", "TRADING", "FUND", "Indice Mundial (Acc)", "IE00TEST0001", "0.0400", "125.00", desc="Savings plan execution"),
]) + "\n"


def test_lee_csv_de_trade_republic(pagina):
    r = pagina.evaluate("""async (texto) => {
      const { leerCSV } = await import('/js/csv.js');
      const tr = await import('/js/perfiles/traderepublic.js');
      const filas = leerCSV(texto);
      const l = tr.leer(filas);
      return { reconoce: tr.reconoce(filas), n: l.movimientos.length, ops: l.operaciones.length, errores: l.errores,
        saldo: l.movimientos.reduce((s, m) => s + m.importe, 0), conceptos: l.movimientos.map((m) => m.concepto),
        compra: l.movimientos[1].importe, intereses: l.movimientos[5].importe, op: l.operaciones[0], mcc: l.movimientos[4].mcc };
    }""", CSV)
    assert r["reconoce"] and r["n"] == 8 and r["ops"] == 4 and r["errores"] == []
    # 1000 − 201 − 220 − 50 − 23,40 + 2,43 + 5 − 5 = 508,03 €
    assert r["saldo"] == 50803
    assert r["compra"] == -20100 and r["intereses"] == 243
    assert r["conceptos"][0] == "TRANSFERENCIA RECIBIDA" and r["conceptos"][4] == "TARJETA TRADE REPUBLIC"
    assert r["op"]["importe"] == 20000 and r["op"]["comision"] == 100 and r["op"]["participaciones"] == 2 and r["op"]["tipo"] == "compra"
    assert r["mcc"] == "5411"


def test_csv_con_comillas_y_punto_y_coma(pagina):
    texto = 'a;b\n"x;y";"di ""hola"""\n1;2'
    r = pagina.evaluate("async (t) => (await import('/js/csv.js')).leerCSV(t)", texto)
    assert r == [["a", "b"], ["x;y", 'di "hola"'], ["1", "2"]]


def importar_csv(pagina, texto=CSV):
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", files=[{"name": "Exportacion.csv", "mimeType": "text/csv", "buffer": texto.encode()}])
    pagina.locator(".n-nuevos").wait_for()


def test_importa_trade_republic_sin_duplicar_y_deshace(pagina):
    pagina.evaluate("async () => (await import('/js/clasificador.js')).sembrarCategorias()")
    importar_csv(pagina)
    expect(pagina.locator(".n-nuevos")).to_have_text("8")
    expect(pagina.locator("text=Saldo calculado: 508,03")).to_be_visible()
    expect(pagina.locator("#n-operaciones")).to_contain_text("4 operaciones de inversión en 2 activos")
    pagina.get_by_role("button", name="Importar 8 movimientos").click()
    pagina.wait_for_timeout(600)
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const ms = await db.todos('movimientos');
      const ultimo = ms.sort((a, b) => (a.fecha + a.seq > b.fecha + b.seq ? 1 : -1)).at(-1);
      const cat = (c) => ms.find((m) => m.concepto === c)?.categoria;
      return { ops: (await db.todos('operaciones')).length, saldo: ultimo.saldo, compra: cat('COMPRA DE VALORES'), intereses: cat('INTERESES'),
        saveback: cat('SAVEBACK'), tarjeta: ms.find((m) => m.mcc === '5411').sugerencia || ms.find((m) => m.mcc === '5411').categoria };
    }""")
    assert r["ops"] == 4 and r["saldo"] == 50803
    assert r["compra"] == "inversiones" and r["intereses"] == "otros-ingresos" and r["saveback"] == "otros-ingresos"
    assert r["tarjeta"] == "supermercado"  # por el código de comercio (MCC)
    # Reimportar el mismo fichero: nada nuevo.
    importar_csv(pagina)
    expect(pagina.locator(".n-nuevos")).to_have_text("0")
    # Deshacer la importación borra también las operaciones.
    ir_a(pagina, "importar")
    pagina.get_by_role("button", name="Deshacer").first.click()
    pagina.wait_for_timeout(400)
    n = pagina.evaluate("async () => { const db = await import('/js/db.js'); return [(await db.todos('movimientos')).length, (await db.todos('operaciones')).length]; }")
    assert n == [0, 0]


def test_cuenta_trade_republic_en_patrimonio(pagina):
    pagina.evaluate("async () => (await import('/js/clasificador.js')).sembrarCategorias()")
    importar_csv(pagina)
    pagina.get_by_role("button", name="Importar 8 movimientos").click()
    pagina.wait_for_timeout(600)
    r = pagina.evaluate("async () => (await (await import('/js/patrimonio.js')).cuentas()).map((c) => [c.nombre, c.actual])")
    assert ["Trade Republic", 50803] in r


def test_inversiones_posiciones_venta_y_tir(pagina):
    r = pagina.evaluate("""async () => {
      const inv = await import('/js/inversiones.js');
      const ops = [
        { fecha: '2025-01-10', isin: 'A', nombre: 'A', tipo: 'compra', participaciones: 10, importe: 100000, comision: 100, precio: 100 },
        { fecha: '2025-06-10', isin: 'A', nombre: 'A', tipo: 'compra', participaciones: 10, importe: 120000, comision: 0, precio: 120 },
        { fecha: '2025-09-10', isin: 'A', nombre: 'A', tipo: 'venta', participaciones: -5, importe: 65000, comision: 100, precio: 130 },
      ];
      const [p] = inv.posiciones(ops);
      const c = inv.cartera(ops, new Map([['A', { precio: 140, fecha: '2026-01-10' }]]));
      const t = inv.tir([['2025-01-01', -100000]], 110000, '2026-01-01');
      return { part: p.participaciones, coste: p.coste, realizado: p.realizado, valor: c.valor, fuente: c.posiciones[0].fuente, t,
        sinPrecio: inv.cartera(ops).posiciones[0].fuente, corto: inv.tir([['2026-01-01', -100]], 100, '2026-01-10') };
    }""")
    assert abs(r["part"] - 15) < 1e-9
    # Coste medio: (100.100 + 120.000) × 15/20 = 165.075
    assert r["coste"] == 165075
    assert r["realizado"] == 64900 - 55025
    assert r["valor"] == 210000 and r["fuente"] == "mercado" and r["sinPrecio"] == "compra"
    assert abs(r["t"] - 0.10) < 0.002
    assert r["corto"] is None


def test_evolucion_y_proyeccion(pagina):
    r = pagina.evaluate("""async () => {
      const inv = await import('/js/inversiones.js');
      const ops = [
        { fecha: '2026-01-01', isin: 'A', tipo: 'compra', participaciones: 1, importe: 10000, comision: 0, precio: 100 },
        { fecha: '2026-01-15', isin: 'A', tipo: 'compra', participaciones: 1, importe: 11000, comision: 0, precio: 110 },
      ];
      const hist = new Map([['A', [['2026-01-01', 100], ['2026-01-08', 105], ['2026-01-29', 120]]]]);
      const ev = inv.evolucion(ops, hist, '2026-02-01', 7);
      const pr = inv.proyeccion(0, 10000, 0, 2);
      return { ev: ev.map((p) => [p.fecha, p.valor, p.aportado]), pr, meses: inv.mesesHasta(100000, 0, 10000, 0), nunca: inv.mesesHasta(1e12, 0, 1, 0) };
    }""")
    assert r["ev"][0] == ["2026-01-01", 10000, 10000]
    assert r["ev"][1] == ["2026-01-08", 10500, 10000]
    assert r["ev"][2] == ["2026-01-15", 21000, 21000]
    assert r["ev"][-1] == ["2026-02-01", 24000, 21000]
    assert r["pr"] == [{"año": 1, "valor": 120000, "aportado": 120000}, {"año": 2, "valor": 240000, "aportado": 240000}]
    assert r["meses"] == 10 and r["nunca"] is None


PRECIOS = {"precios": {"IE00TEST0001": {"precio": 130.5, "fecha": "2026-11-01", "moneda": "EUR", "simbolo": "TEST.DE", "historico": [["2026-01-05", 100], ["2026-11-01", 130.5]]}}, "errores": {"BTC": "Sin datos de cotización"}}


def test_precios_se_guardan_y_no_se_repiten(pagina):
    llamadas = []

    def responder(ruta):
        llamadas.append(ruta.request.url)
        ruta.fulfill(status=200, content_type="application/json", body=json.dumps(PRECIOS))

    pagina.route("**/api/precios*", responder)
    r = pagina.evaluate("""async () => {
      const p = await import('/js/precios.js');
      const a = await p.actualizar(['IE00TEST0001', 'BTC'], '2026-01-01');
      const b = await p.actualizar(['IE00TEST0001'], '2026-01-01');
      const m = p.mapas(b.precios);
      return { ok: a.actualizado, err: a.errores, segunda: b.actualizado, precio: m.actuales.get('IE00TEST0001'), hist: m.historicos.get('IE00TEST0001').length };
    }""")
    assert r["ok"] and r["err"] == {"BTC": "Sin datos de cotización"}
    assert r["segunda"] is False and len(llamadas) == 1  # la segunda vez, dentro de la hora, no pide
    assert "ids=IE00TEST0001%2CBTC" in llamadas[0] and "desde=2026-01-01" in llamadas[0]
    assert r["precio"] == {"precio": 130.5, "fecha": "2026-11-01"} and r["hist"] == 2


def test_precios_sin_conexion_usa_lo_guardado(pagina):
    pagina.route("**/api/precios*", lambda ruta: ruta.abort())
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await db.guardar('precios', { id: 'IE00TEST0001', precio: 120, fecha: '2026-10-01', historico: [], pedido: 0, desde: '2026-01-01' });
      const p = await import('/js/precios.js');
      const a = await p.actualizar(['IE00TEST0001'], '2026-01-01');
      return { act: a.actualizado, hay: !!a.errores.general, precio: a.precios.get('IE00TEST0001').precio };
    }""")
    assert r == {"act": False, "hay": True, "precio": 120}


def test_migracion_esquema_4_a_5_conserva_datos(navegador, servidor):
    ctx = navegador.new_context(service_workers="block")
    p = ctx.new_page()
    p.goto(servidor + "/manifest.webmanifest")  # mismo origen, sin abrir la app
    p.evaluate("""() => new Promise((ok) => {
      const r = indexedDB.open('finanzas', 4);
      r.onupgradeneeded = () => { const bd = r.result; bd.createObjectStore('movimientos', { keyPath: 'id' }).createIndex('lote', 'lote'); bd.createObjectStore('ajustes', { keyPath: 'clave' }); };
      r.onsuccess = () => { const tx = r.result.transaction('movimientos', 'readwrite'); tx.objectStore('movimientos').put({ id: 'viejo', fecha: '2026-01-01', importe: -100 }); tx.oncomplete = () => { r.result.close(); ok(); }; };
    })""")
    p.goto(servidor + "/index.html")
    r = p.evaluate("""async () => {
      const db = await import('/js/db.js');
      const bd = await db.abrir();
      return { v: bd.version, ops: bd.objectStoreNames.contains('operaciones'), precios: bd.objectStoreNames.contains('precios'), mov: (await db.obtener('movimientos', 'viejo'))?.importe };
    }""")
    assert r == {"v": 6, "ops": True, "precios": True, "mov": -100}
    ctx.close()


def test_worker_de_precios():
    """El Worker con una fuente simulada: elige la cotización en euros, lee el histórico y valida la entrada."""
    guion = """
    const w = await import(process.argv[1]);
    const busqueda = { quotes: [{ symbol: 'TEST.L', quoteType: 'ETF' }, { symbol: 'TEST.DE', quoteType: 'ETF' }] };
    const grafico = { chart: { result: [{ meta: { currency: 'EUR', regularMarketPrice: 131.25, regularMarketTime: 1793577600 },
      timestamp: [1767600000, 1767686400], indicators: { quote: [{ close: [100.123456, null] }] } }] } };
    globalThis.caches = { default: { match: async () => null, put: async () => {} } };
    const pedidas = [];
    globalThis.fetch = async (url) => { pedidas.push(String(url)); return new Response(JSON.stringify(String(url).includes('search') ? busqueda : grafico)); };
    const r = await (await w.precios(new URL('https://x/api/precios?ids=ie00test0001,BTC&desde=2026-01-01'))).json();
    const mal = (await w.precios(new URL('https://x/api/precios?ids=1000;DROP'))).status;
    const muchos = (await w.precios(new URL('https://x/api/precios?ids=' + Array.from({ length: 21 }, (_, i) => 'AB' + String(i).padStart(2, '0') + 'C').join(',')))).status;
    console.log(JSON.stringify({ sim: w.elegirSimbolo(busqueda), r, mal, muchos, btc: pedidas.some((u) => u.includes('BTC-EUR')), soloIds: pedidas.every((u) => !/importe|particip/i.test(u)) }));
    """
    salida = subprocess.run(["node", "--input-type=module", "-e", guion, str(RAIZ / "worker" / "precios.js")], capture_output=True, text=True, timeout=30)
    assert salida.returncode == 0, salida.stderr
    r = json.loads(salida.stdout)
    assert r["sim"] == "TEST.DE"
    p = r["r"]["precios"]["IE00TEST0001"]
    assert p["precio"] == 131.25 and p["moneda"] == "EUR" and p["simbolo"] == "TEST.DE" and p["historico"] == [["2026-01-05", 100.1235]]
    assert "BTC" in r["r"]["precios"] and r["btc"]
    assert r["mal"] == 400 and r["muchos"] == 400 and r["soloIds"]
