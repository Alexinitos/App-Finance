"""v0.4: cálculos del mes, presupuesto con avisos, Inicio, rutina, etiquetas, reembolsos y división."""
from conftest import ir_a
from playwright.sync_api import expect

CALC = "async (a) => { const c = await import('/js/calculos.js'); return c[a[0]](...a.slice(1)); }"


def calc(pagina, *args):
    return pagina.evaluate(CALC, list(args))


def test_totales_reembolsos_partes_y_traspasos(pagina):
    tipos = [["restaurante", "gasto"], ["supermercado", "gasto"], ["sueldo", "ingreso"], ["traspaso", "traspaso"], ["ahorros", "ahorro"]]
    movs = [
        {"fecha": "2026-10-02", "importe": -6000, "categoria": "restaurante"},
        {"fecha": "2026-10-03", "importe": 4000, "categoria": "restaurante"},  # reembolso: el gasto neto queda en 20 €
        {"fecha": "2026-10-04", "importe": -10000, "categoria": "supermercado",
         "partes": [{"categoria": "supermercado", "importe": -7000}, {"categoria": "restaurante", "importe": -3000}]},
        {"fecha": "2026-10-05", "importe": 300000, "categoria": "sueldo"},
        {"fecha": "2026-10-06", "importe": -50000, "categoria": "traspaso"},
        {"fecha": "2026-10-07", "importe": -20000, "categoria": "ahorros"},
        {"fecha": "2026-10-08", "importe": -1500, "categoria": None},
        {"fecha": "2026-11-01", "importe": -99999, "categoria": "restaurante"},
    ]
    r = pagina.evaluate("""async ([movs, tipos]) => {
      const c = await import('/js/calculos.js');
      const t = c.totales(movs, new Map(tipos), ...c.rangoMes('2026-10'));
      return [Object.fromEntries(t.gasto), t.ingresos, t.gastos, t.ahorrado, t.pendienteGasto, t.saldo];
    }""", [movs, tipos])
    assert r == [{"restaurante": 5000, "supermercado": 7000}, 300000, 13500, 20000, 1500, 286500]


def test_avisos_y_rangos(pagina):
    assert [calc(pagina, "aviso", g, 10000) for g in (7000, 7500, 9000, 10000, 10001)] == [0, 75, 90, 90, 100]
    assert calc(pagina, "rangoSemana", "2026-10-31") == ["2026-10-26", "2026-11-01"]
    assert calc(pagina, "mesRelativo", "2026-01", -1) == "2025-12"


def test_rutina(pagina):
    # Semanal los viernes: importado el viernes 23 → próximo aviso el viernes 30.
    r = calc(pagina, "estadoRutina", {"frecuencia": "semana", "dia": 4}, "2026-10-23", "2026-10-29")
    assert r["proxima"] == "2026-10-30" and r["toca"] is False and r["dias"] == 6
    assert calc(pagina, "estadoRutina", {"frecuencia": "semana", "dia": 4}, "2026-10-23", "2026-10-30")["toca"] is True
    assert calc(pagina, "estadoRutina", {"frecuencia": "quincena", "dia": 4}, "2026-10-23", "2026-10-30")["proxima"] == "2026-11-06"
    assert calc(pagina, "estadoRutina", None, None, "2026-10-31")["toca"] is True


SEMBRAR = """async () => {
  const db = await import('/js/db.js');
  const cl = await import('/js/clasificador.js');
  await cl.sembrarCategorias();
  const hoy = new Date(); const d = (n) => { const x = new Date(hoy - n * 86400000); return x.getFullYear() + '-' + String(x.getMonth()+1).padStart(2,'0') + '-' + String(x.getDate()).padStart(2,'0'); };
  const f = d(0);
  await db.guardar('movimientos',
    { id: 'a', fecha: f, importe: -9500, categoria: 'restaurante', nombre: 'Casa Pepe', descripcion: 'CASA PEPE', concepto: 'TARJETA VISA', revisado: true },
    { id: 'b', fecha: f, importe: -3000, categoria: 'supermercado', nombre: 'Mercadona', descripcion: 'MERCADONA', concepto: 'TARJETA VISA', revisado: true },
    { id: 'c', fecha: f, importe: 4000, categoria: 'otros-ingresos', nombre: 'Bizum · Ana', descripcion: 'BIZUM ABONO ANA', concepto: 'IBERCAJA PAY', revisado: true });
  await db.guardar('presupuestos', { id: 'g:comida', importe: 40000 });
}"""


def preparar(pagina):
    pagina.evaluate(SEMBRAR)


def ir(pagina, ruta):
    ir_a(pagina, ruta)


def test_presupuesto_avisos_y_edicion(pagina):
    """B-123/B-130: presupuesto por grupo; editar desde la hoja del grupo."""
    preparar(pagina)
    ir(pagina, "presupuesto")
    grupo = pagina.locator('.grupo-pres[data-grupo="comida"]')
    expect(grupo.locator(".linea1 b")).to_have_text("275 € quedan")  # 400 − 95 − 30
    expect(pagina.locator("#por-gastar")).to_have_text("275 €")
    grupo.get_by_role("button").first.click()
    grupo.get_by_role("link", name="Cambiar presupuesto").click()
    hoja = pagina.get_by_role("dialog", name="Presupuesto de Comida")
    hoja.get_by_label("Presupuesto al mes de Comida").fill("100")
    hoja.get_by_role("button", name="Guardar").click()
    expect(pagina.locator('.grupo-pres[data-grupo="comida"]')).to_have_class("grupo-pres pasado")
    expect(pagina.locator('.grupo-pres[data-grupo="comida"] .linea1 b')).to_have_text("25 € de más")
    assert not pagina.errores


def test_reembolso_reduce_el_gasto(pagina):
    preparar(pagina)
    ir(pagina, "movimiento/c")
    pagina.get_by_label("Reembolso de un gasto").select_option("a")
    expect(pagina.get_by_text("Devuelve parte de Casa Pepe")).to_be_visible()
    ir(pagina, "presupuesto")
    # 95 − 40 + 30 = 85 € de 400 €.
    expect(pagina.locator('.grupo-pres[data-grupo="comida"] .linea1 b')).to_have_text("315 € quedan")


def test_dividir_movimiento(pagina):
    preparar(pagina)
    ir(pagina, "movimiento/a")
    pagina.get_by_role("button", name="Dividir entre categorías").click()
    pagina.get_by_label("Importe de la parte 1").fill("60")
    pagina.get_by_label("Importe de la parte 1").press("Tab")
    expect(pagina.locator("#resto")).to_have_text("Faltan 35,00 €")
    pagina.get_by_label("Categoría de la parte 2").select_option("bar")
    pagina.get_by_label("Importe de la parte 2").fill("35")
    pagina.get_by_label("Importe de la parte 2").press("Tab")
    expect(pagina.locator("#resto")).to_have_text("Cuadra con el importe")
    pagina.get_by_role("button", name="Guardar división").click()
    expect(pagina.get_by_text("Restaurantes 60,00 € · Bares y cafés 35,00 €")).to_be_visible()


def test_etiquetas_y_total(pagina):
    preparar(pagina)
    for mid in ("a", "b"):
        ir(pagina, "movimiento/" + mid)
        pagina.get_by_label("Nueva etiqueta").fill("Viaje Roma")
        pagina.get_by_label("Nueva etiqueta").press("Enter")
        expect(pagina.get_by_role("button", name="Quitar etiqueta viaje-roma")).to_be_visible()
    ir(pagina, "movimientos")
    pagina.get_by_label("Buscar movimientos").fill("#viaje")
    expect(pagina.locator(".fila")).to_have_count(2)
    expect(pagina.locator(".total-etiqueta b")).to_have_text("125,00 €")


def test_inicio_anillos_y_rutina(pagina):
    """v2.4: Inicio ligero. Lo que te queda y, sin importaciones, el acceso a importar."""
    preparar(pagina)
    ir(pagina, "inicio")
    expect(pagina.locator("#disponible")).to_have_text("275 €")
    expect(pagina.locator(".ritmo")).to_contain_text("Ritmo del mes")
    expect(pagina.locator("#acceso-importar")).to_contain_text("Importar")
    ir(pagina, "rutina")
    pagina.get_by_role("button", name="2 semanas").click()
    pagina.get_by_role("button", name="lunes").click()
    ir(pagina, "inicio")
    expect(pagina.locator("#acceso-importar")).to_be_visible()
    assert not pagina.errores
