"""v0.6 Insights: cálculos y pestaña Análisis."""
from playwright.sync_api import expect

from test_presupuesto import ir

TIPOS = [["restaurante", "gasto"], ["supermercado", "gasto"], ["tiendas", "gasto"], ["sueldo", "ingreso"], ["ahorros", "ahorro"]]


def movs():
    out = []
    for mes, rest, sup in [("07", 10000, 20000), ("08", 12000, 20000), ("09", 8000, 26000), ("10", 15000, 20000)]:
        out += [
            {"id": f"r{mes}", "fecha": f"2026-{mes}-10", "importe": -rest, "categoria": "restaurante", "comercio": "CASA PEPE", "nombre": "Casa Pepe"},
            {"id": f"s{mes}", "fecha": f"2026-{mes}-11", "importe": -sup, "categoria": "supermercado", "comercio": "MERCADONA", "nombre": "Mercadona"},
            {"id": f"n{mes}", "fecha": f"2026-{mes}-28", "importe": 200000, "categoria": "sueldo", "comercio": "EMPRESA", "nombre": "Empresa"},
        ]
        for d in range(1, 9):  # 8 cafés de 1,50 € al mes
            out.append({"id": f"c{mes}{d}", "fecha": f"2026-{mes}-{d:02d}", "importe": -150, "categoria": "tiendas", "comercio": "MAQUINAS VENDING", "nombre": "Máquinas Vending"})
    return out


CALC = """async ([fn, movs, tipos, ...args]) => {
  const a = await import('/js/analisis.js');
  const r = a[fn](movs, new Map(tipos), ...args);
  return JSON.parse(JSON.stringify(r));
}"""


def test_comparativa(pagina):
    r = pagina.evaluate(CALC, ["comparativa", movs(), TIPOS, "2026-10"])
    assert r["meses"] == 3
    rest = next(f for f in r["filas"] if f["id"] == "restaurante")
    assert rest["ahora"] == 15000 and rest["media"] == 10000 and rest["pct"] == 50
    assert r["filas"][0]["id"] == "restaurante"  # mayor diferencia en euros


def test_tendencia_y_ahorro(pagina):
    t = pagina.evaluate(CALC, ["tendencia", movs(), TIPOS, "2026-10", 6])
    assert [p["valor"] for p in t] == [0, 0, 31200, 33200, 35200, 36200]
    assert [p["conDatos"] for p in t][:2] == [False, False]
    a = pagina.evaluate(CALC, ["tasaAhorro", movs(), TIPOS, "2026-10", 1])
    assert a[0]["ahorro"] == 200000 - 36200 and round(a[0]["tasa"], 3) == 0.819


def test_ritmo_hormiga_top(pagina):
    r = pagina.evaluate("""async (movs) => {
      const a = await import('/js/analisis.js');
      const tipos = new Map([['restaurante','gasto'],['supermercado','gasto'],['tiendas','gasto'],['sueldo','ingreso']]);
      const rit = a.ritmo(movs, tipos, '2026-10-15', [{ ids: ['s10'], importe: -20000, proxima: '2026-11-11' }, { ids: [], importe: -5000, proxima: '2026-10-20' }]);
      const hor = a.gastoHormiga(movs, '2026-10-31');
      const top = a.topComercios(movs, '2026-08-01', '2026-10-31');
      const subs = a.suscripcionesAlAño([{ nombre: 'Netflix', importe: -1299, periodo: 'mensual' }, { nombre: 'Seguro', importe: -30000, periodo: 'anual' }, { nombre: 'Nómina', importe: 200000, periodo: 'mensual' }]);
      return [rit.gastado, rit.proyeccion, hor.filas.map(f => [f.comercio, f.alAño]), top.porImporte[0].comercio, top.porVisitas[0].comercio, subs.total];
    }""", movs())
    # Día 15: gastado 15000+20000+1200 = 36200; variable 16200 → /15*16 = 17280; + fijo pendiente 5000.
    assert r[0] == 36200 and r[1] == 36200 + 17280 + 5000
    assert r[2] == [["MAQUINAS VENDING", 13800]]  # 23 cafés en los últimos 90 días (34,50 €) → 11,50 €/mes × 12
    assert r[3] == "MERCADONA" and r[4] == "MAQUINAS VENDING"
    assert r[5] == 1299 * 12 + 30000


def test_pestana_analisis(pagina):
    pagina.evaluate("""async (movs) => {
      const db = await import('/js/db.js');
      await (await import('/js/clasificador.js')).sembrarCategorias();
      await db.guardar('movimientos', ...movs.map((m) => ({ ...m, revisado: true })));
    }""", movs())
    pagina.get_by_role("link", name="Análisis").click()
    ir(pagina, "analisis/todos/2026-10")
    expect(pagina.locator('.fila.comp[data-cat="restaurante"] .variacion')).to_have_text("+50 %")
    expect(pagina.locator("#tasa-ahorro")).to_have_text("82 %")
    expect(pagina.locator("#hormiga-total")).to_have_text("138 €")
    pagina.get_by_label("Categoría de la tendencia").select_option("restaurante")
    expect(pagina.locator(".barras").nth(1)).to_have_attribute("aria-label", "Gasto de los últimos 12 meses")
    pagina.get_by_role("button", name="Visitas").click()
    expect(pagina.locator(".fila.top .nom").first).to_have_text("Máquinas Vending")
    assert not pagina.errores


def test_barra_sin_boton_mas_e_importar_desde_movimientos(pagina):
    nombres = pagina.locator(".barra a").all_inner_texts()
    assert [n.strip() for n in nombres] == ["Inicio", "Movimientos", "Análisis", "Presupuesto", "Patrimonio"]
    ir(pagina, "movimientos")
    pagina.get_by_role("link", name="Importar extracto").first.click()
    expect(pagina).to_have_url(__import__("re").compile("#/importar$"))
