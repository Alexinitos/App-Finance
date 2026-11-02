"""v2.2 · uso: análisis que ayudan a decidir, Separar en Revisar y pantallas nuevas (Inicio, Patrimonio, Análisis)."""
import json
import re

from playwright.sync_api import expect

from conftest import ir_a
from test_v22_datos import CSV, importar_csv

TIPOS = "new Map([['supermercado','gasto'],['restaurante','gasto'],['netflix','gasto'],['sueldo','ingreso'],['inversiones','ahorro'],['ahorros','ahorro']])"


def test_gastar_al_dia_y_fin_de_mes(pagina):
    r = pagina.evaluate("""async () => {
      const d = await import('/js/decidir.js');
      const tipos = %s;
      const movs = [
        { id: 'a', fecha: '2026-10-02', importe: -30000, categoria: 'supermercado' },
        { id: 'b', fecha: '2026-10-05', importe: -10000, categoria: 'restaurante' },
        { id: 'n', fecha: '2026-10-01', importe: 200000, categoria: 'sueldo' },
        { id: 's', fecha: '2026-09-10', importe: -60000, categoria: 'supermercado' },
      ];
      const pres = new Map([['supermercado', 60000], ['restaurante', 20000], ['netflix', 1300]]);
      const rec = [{ nombre: 'Netflix', categoria: 'netflix', importe: -1300, proxima: '2026-10-20', ids: [] }];
      const conPres = d.gastarAlDia({ movs, tipos, pres, recurrentes: rec, hoy: '2026-10-11' });
      const sinPres = d.gastarAlDia({ movs, tipos, pres: new Map([['ahorros', 50000]]), recurrentes: rec, hoy: '2026-10-11' });
      const nada = d.gastarAlDia({ movs: [], tipos, pres: new Map(), recurrentes: [], hoy: '2026-10-11' });
      const fdm = d.finDeMes({ movs, tipos, recurrentes: rec, hoy: '2026-10-11' });
      return { conPres, sinPres, nada, fdm };
    }""" % TIPOS)
    # 813 € de presupuesto − 400 gastados − 13 de Netflix pendiente = 400 € para 21 días → 19,04 € al día
    assert r["conPres"]["libre"] == 40000 and r["conPres"]["dias"] == 21 and r["conPres"]["porDia"] == 1904 and r["conPres"]["modo"] == "presupuesto"
    # Sin presupuesto de gasto: 2.000 de ingresos − 500 de ahorro − 400 − 13
    assert r["sinPres"]["libre"] == 108700 and r["sinPres"]["modo"] == "ingresos"
    assert r["nada"] is None
    assert r["fdm"]["gastado"] == 40000 and r["fdm"]["media"] == 60000 and r["fdm"]["fiable"] is True
    assert r["fdm"]["gasto"] > 40000 and r["fdm"]["ingresos"] == 200000


def test_avisos_de_suscripciones_y_gastos_raros(pagina):
    r = pagina.evaluate("""async () => {
      const d = await import('/js/decidir.js');
      const movs = [
        { id: 'n1', fecha: '2026-08-05', importe: -999, comercio: 'NETFLIX', nombre: 'Netflix' },
        { id: 'n2', fecha: '2026-09-05', importe: -999, comercio: 'NETFLIX', nombre: 'Netflix' },
        { id: 'n3', fecha: '2026-10-05', importe: -1299, comercio: 'NETFLIX', nombre: 'Netflix' },
        { id: 'n4', fecha: '2026-10-07', importe: -1299, comercio: 'NETFLIX', nombre: 'Netflix' },
        { id: 'g1', fecha: '2026-09-15', importe: -2000, comercio: 'GYM', nombre: 'Gym' },
        { id: 's1', fecha: '2026-07-01', importe: -1500, comercio: 'BAR', nombre: 'Bar' }, { id: 's2', fecha: '2026-08-01', importe: -1700, comercio: 'BAR', nombre: 'Bar' },
        { id: 's3', fecha: '2026-09-01', importe: -1600, comercio: 'BAR', nombre: 'Bar' }, { id: 's4', fecha: '2026-10-08', importe: -9000, comercio: 'BAR', nombre: 'Bar' },
      ];
      const aprobados = [
        { id: 'NETFLIX', nombre: 'Netflix', importe: -999, ultimoImporte: -1299, subida: 300, ultimaFecha: '2026-10-05', proxima: '2026-11-05', dias: 30 },
        { id: 'GYM', nombre: 'Gym', importe: -2000, ultimaFecha: '2026-09-15', proxima: '2026-10-15', dias: 30, subida: 0 },
      ];
      const todos = [...aprobados, { id: 'SPOTIFY', nombre: 'Spotify', importe: -1100, ids: ['x1'], periodo: 'mensual' }];
      movs.push({ id: 'x1', fecha: '2026-09-20', importe: -1100, comercio: 'SPOTIFY' });
      const av = d.avisosSuscripciones({ movs, aprobados, todos, hoy: '2026-10-28' });
      const raros = d.gastosRaros(movs, '2026-10-28');
      return { tipos: av.map((a) => a.tipo).sort(), subida: av.find((a) => a.tipo === 'subida'), raros: raros.map((x) => [x.tipo, x.mov.id]) };
    }""")
    assert r["tipos"] == ["doble", "nueva", "sin-cobro", "subida"]
    assert r["subida"]["antes"] == 999 and r["subida"]["importe"] == 1299
    assert ["caro", "s4"] in r["raros"]


def test_colchon_ahorro_real_y_mismo_mes(pagina):
    r = pagina.evaluate("""async () => {
      const d = await import('/js/decidir.js');
      const tipos = %s;
      const movs = [
        { id: 'a', fecha: '2026-09-03', importe: -135000, categoria: 'supermercado' },
        { id: 'n', fecha: '2026-10-01', importe: 250000, categoria: 'sueldo' },
        { id: 'g', fecha: '2026-10-03', importe: -100000, categoria: 'supermercado' },
        { id: 'i', fecha: '2026-10-05', importe: -46300, categoria: 'inversiones' },
        { id: 'v', fecha: '2025-10-03', importe: -80000, categoria: 'restaurante' },
      ];
      const cuentas = [{ tipo: 'cuenta', actual: 320000 }, { tipo: 'ahorro', actual: 1111000 }, { tipo: 'inversion', actual: 1000000 }];
      return { col: d.colchon(cuentas, movs, tipos, '2026-10-20'), ah: d.ahorroReal(movs, tipos, '2026-10'),
        mm: d.mismoMesAnterior(movs, tipos, '2026-10', '2026-10-31'), sinAnterior: d.mismoMesAnterior(movs, tipos, '2026-09', '2026-10-31') };
    }""" % TIPOS)
    # Efectivo 14.310 € (no cuenta la cartera); gasto medio de los meses completos con datos: 1.350 €
    assert r["col"]["efectivo"] == 1431000 and r["col"]["gastoMedio"] == 135000 and abs(r["col"]["meses"] - 10.6) < 0.01
    assert r["ah"]["ahorro"] == 150000 and r["ah"]["invertido"] == 46300 and r["ah"]["enCuenta"] == 103700 and abs(r["ah"]["tasa"] - 0.6) < 1e-9
    assert r["mm"]["gastos"] == 100000 and r["mm"]["gastosAntes"] == 80000 and r["mm"]["delta"] == 20000
    assert r["sinAnterior"] is None


SEMBRAR_ZARA = """async () => {
  const db = await import('/js/db.js');
  await (await import('/js/clasificador.js')).sembrarCategorias();
  const c = await import('/js/comercios.js');
  const m = (id, fecha, imp) => { const k = c.normalizarComercio('ZARA VAGUADA', 'TARJETA VISA'); return { id, fecha, importe: imp, descripcion: 'ZARA VAGUADA', concepto: 'TARJETA VISA', banco: 'ibercaja', seq: 0, comercio: k.clave, nombre: k.nombre, categoria: null }; };
  await db.guardar('movimientos', m('z1', '2026-10-24', -2599), m('z2', '2026-10-31', -3995));
}"""


def test_separar_por_cargo(pagina):
    pagina.evaluate(SEMBRAR_ZARA)
    ir_a(pagina, "revisar")
    pagina.get_by_role("button", name="Separar").click()
    pagina.get_by_role("button", name="Categoría del cargo 1").click()
    pagina.get_by_role("dialog").get_by_role("button", name=re.compile(r"^Ropa y accesorios")).last.click()
    pagina.get_by_role("button", name="Categoría del cargo 2").click()
    pagina.get_by_role("dialog").get_by_role("button", name="Otros", exact=True).last.click()
    pagina.get_by_role("button", name="Guardar y seguir").click()
    expect(pagina.locator(".toast.visible")).to_contain_text("Separado")
    pagina.wait_for_timeout(400)
    r = pagina.evaluate("async () => { const db = await import('/js/db.js'); return (await db.todos('movimientos')).sort((a, b) => a.id < b.id ? -1 : 1).map((m) => [m.id, m.categoria, m.revisado]); }")
    # Ordenados de más reciente a más antiguo en el grupo: el cargo 1 es el del 31.
    assert sorted(r) == [["z1", "otros", True], ["z2", "ropa", True]] or sorted(r) == [["z1", "ropa", True], ["z2", "otros", True]]
    pagina.locator(".toast.visible").get_by_role("button", name="Deshacer").click()
    pagina.wait_for_timeout(400)
    n = pagina.evaluate("async () => (await (await import('/js/db.js')).todos('movimientos')).filter((m) => !m.categoria).length")
    assert n == 2


def test_separar_un_cargo_en_partes(pagina):
    pagina.evaluate(SEMBRAR_ZARA)
    ir_a(pagina, "revisar")
    pagina.get_by_role("button", name="Separar").click()
    pagina.get_by_role("tab", name="Un cargo en partes").click()
    pagina.get_by_role("button", name="Categoría de la parte 1").click()
    pagina.get_by_role("dialog").get_by_role("button", name=re.compile(r"^Ropa y accesorios")).last.click()
    guardar = pagina.get_by_role("button", name="Guardar y seguir")
    expect(guardar).to_be_disabled()
    importe1 = pagina.get_by_label("Importe de la parte 1")
    total = importe1.input_value()
    importe1.fill("20")
    importe1.press("Tab")
    pagina.get_by_role("button", name="Categoría de la parte 2").click()
    pagina.get_by_role("dialog").get_by_role("button", name="Otros", exact=True).last.click()
    pagina.get_by_label("Importe de la parte 2").fill(str(round(float(total.replace(",", ".")) - 20, 2)).replace(".", ","))
    pagina.get_by_label("Importe de la parte 2").press("Tab")
    expect(pagina.locator("#queda")).to_have_text("0,00 €")
    expect(guardar).to_be_enabled()
    guardar.click()
    pagina.wait_for_timeout(500)
    r = pagina.evaluate("async () => (await (await import('/js/db.js')).todos('movimientos')).filter((m) => m.partes).map((m) => [m.importe, m.partes.map((p) => [p.categoria, p.importe])])")
    assert len(r) == 1
    importe, partes = r[0]
    assert partes[0] == ["ropa", -2000] and partes[1][0] == "otros" and partes[0][1] + partes[1][1] == importe


def test_inicio_nuevo(pagina):
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await (await import('/js/clasificador.js')).sembrarCategorias();
      const hoy = new Date().toISOString().slice(0, 10);
      await db.guardar('movimientos', { id: 'm1', fecha: hoy, importe: -2500, categoria: 'supermercado', revisado: true, banco: 'ibercaja', seq: 0, nombre: 'Súper', comercio: 'SUPER' },
        { id: 'm2', fecha: hoy, importe: -900, categoria: null, banco: 'ibercaja', seq: 1, nombre: 'Raro', comercio: 'RARO' },
        { id: 'm3', fecha: hoy, importe: -6000, categoria: 'restaurante', revisado: true, compartido: { personas: 3 }, banco: 'ibercaja', seq: 2, nombre: 'Cena', comercio: 'CENA' });
      await db.guardar('presupuestos', { id: 'supermercado', importe: 30000 }, { id: 'restaurante', importe: 10000 });
      await db.guardar('ajustes', { clave: 'bienvenidaVista', valor: true });
    }""")
    ir_a(pagina, "inicio")
    # Gastado: 25 + 9 (sin categoría) + 20 (tu parte de la cena) = 54 €; presupuesto 400 → quedan 346 €
    expect(pagina.locator("#gastado")).to_contain_text("54")
    expect(pagina.locator("#disponible")).to_have_text("346 €")
    expect(pagina.locator(".tramos span")).to_have_count(20)
    expect(pagina.locator("#acceso-revisar")).to_contain_text("1")
    expect(pagina.locator("#acceso-deben")).to_contain_text("40 €")
    expect(pagina.locator(".anillo-cat")).to_have_count(2)
    expect(pagina.locator("#al-dia")).to_contain_text("al día")
    assert not pagina.errores


PRECIOS = {"IE00TEST0001": 130.0, "BTC": 60000.0}


def responder_precios(ruta):
    from urllib.parse import parse_qs, urlparse
    ids = parse_qs(urlparse(ruta.request.url).query)["ids"][0].split(",")
    cuerpo = {"precios": {i: {"precio": PRECIOS[i], "fecha": "2026-10-31", "moneda": "EUR", "simbolo": i, "historico": [["2026-01-05", 100], ["2026-10-31", PRECIOS[i]]]} for i in ids if i in PRECIOS}, "errores": {}}
    ruta.fulfill(status=200, content_type="application/json", body=json.dumps(cuerpo))


def test_patrimonio_inversiones(pagina):
    pagina.route("**/api/precios*", responder_precios)
    pagina.evaluate("async () => (await import('/js/clasificador.js')).sembrarCategorias()")
    importar_csv(pagina, CSV)
    pagina.get_by_role("button", name="Importar 8 movimientos").click()
    pagina.wait_for_timeout(600)
    ir_a(pagina, "patrimonio")
    expect(pagina.get_by_role("tab", name="Inversiones")).to_have_attribute("aria-selected", "true")
    expect(pagina.locator(".posicion")).to_have_count(2)
    # Con los precios de mercado: 4,04 participaciones × 130 € + 0,001 BTC × 60.000 € = 585,20 €
    expect(pagina.locator("#valor-cartera")).to_have_text("585 €", timeout=8000)
    expect(pagina.locator("#estado-precios")).to_contain_text("Precios de mercado")
    # Total: efectivo de Trade Republic (508,03) + cartera (585,20)
    expect(pagina.locator("#total-patrimonio")).to_have_text("1.093 €")
    pagina.get_by_role("tab", name="Cuentas").click()
    expect(pagina.locator('.fila.cuenta[data-cuenta="cartera"]')).to_contain_text("585,20 €")
    assert not pagina.errores


def test_patrimonio_sin_precios_usa_la_ultima_compra(pagina):
    pagina.route("**/api/precios*", lambda ruta: ruta.fulfill(status=503, body="{}"))
    pagina.evaluate("async () => (await import('/js/clasificador.js')).sembrarCategorias()")
    importar_csv(pagina, CSV)
    pagina.get_by_role("button", name="Importar 8 movimientos").click()
    pagina.wait_for_timeout(600)
    ir_a(pagina, "patrimonio/inversiones")
    # 4,04 × 125 (última compra) + 0,001 × 50.000 = 555 €
    expect(pagina.locator("#valor-cartera")).to_have_text("555 €")
    expect(pagina.locator("#estado-precios")).to_contain_text("última compra")
    assert not pagina.errores


def test_analisis_muestra_lo_que_ayuda_a_decidir(pagina):
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await (await import('/js/clasificador.js')).sembrarCategorias();
      const hoy = new Date().toISOString().slice(0, 10);
      const mes = hoy.slice(0, 7);
      await db.guardar('movimientos',
        { id: 'n', fecha: mes + '-01', importe: 200000, categoria: 'sueldo', revisado: true, banco: 'ibercaja', nombre: 'Nómina' },
        { id: 'g', fecha: mes + '-01', importe: -5000, categoria: 'supermercado', revisado: true, banco: 'ibercaja', nombre: 'Súper' },
        { id: 'i', fecha: mes + '-01', importe: -40000, categoria: 'inversiones', revisado: true, banco: 'traderepublic', nombre: 'Compra' });
      await db.guardar('presupuestos', { id: 'supermercado', importe: 40000 });
    }""")
    ir_a(pagina, "analisis")
    expect(pagina.locator("#gastar-al-dia")).to_contain_text("al día")
    expect(pagina.locator("#ahorro")).to_contain_text("Invertido")
    expect(pagina.locator("#tasa-ahorro")).to_have_text("98 %")
    assert not pagina.errores
