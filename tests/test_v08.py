"""v0.8: revisar por grupos, saltar al final, Ajustes en menú, ideas y biblioteca de comercios."""
from playwright.sync_api import expect

from conftest import ir_a

SEMBRAR = """async () => {
  const db = await import('/js/db.js');
  await (await import('/js/clasificador.js')).sembrarCategorias();
  const m = (id, fecha, desc, imp, extra = {}) => ({ id, fecha, importe: imp, descripcion: desc, concepto: 'TARJETA VISA', banco: 'ibercaja', seq: 0, ...extra });
  const c = await import('/js/comercios.js');
  const lista = [
    m('a1', '2026-10-01', 'CAFE LUNA 12', -250), m('a2', '2026-10-05', 'CAFE LUNA 12', -300), m('a3', '2026-10-09', 'CAFE LUNA 12', -250),
    m('b1', '2026-10-03', 'TIENDA RARA', -1000),
    m('z1', '2026-10-04', 'BIZUM CARGO ANA PEREZ CENA . BENEF: ANA PEREZ', -2000, { concepto: 'IBERCAJA PAY' }),
    m('z2', '2026-10-06', 'BIZUM CARGO ANA PEREZ CENA . BENEF: ANA PEREZ', -2000, { concepto: 'IBERCAJA PAY' }),
  ].map((x) => { const k = c.normalizarComercio(x.descripcion, x.concepto); return { ...x, comercio: k.clave, nombre: k.nombre, categoria: null }; });
  await db.guardar('movimientos', ...lista);
}"""


def test_grupos_saltar_y_aceptar(pagina):
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "revisar")
    # 3 grupos: Cafe Luna (3), Bizum a Ana con el mismo texto (2), Tienda Rara (1).
    expect(pagina.locator(".cuenta")).to_have_text("1 de 3")
    expect(pagina.locator(".comercio")).to_have_text("Cafe Luna")
    expect(pagina.get_by_role("button", name="Confirmar 3")).to_be_visible()
    # Sin sumar: cada cargo con su fecha.
    expect(pagina.locator(".movimiento .cargo")).to_have_text(["2,50 €", "3,00 €", "2,50 €"])
    # Saltar lo manda al final.
    pagina.get_by_role("button", name="Saltar").click()
    expect(pagina.locator(".comercio")).to_have_text("Bizum · Ana Perez")
    pagina.get_by_role("button", name="Saltar").click()
    expect(pagina.locator(".comercio")).to_have_text("Tienda Rara")
    pagina.get_by_role("button", name="Saltar").click()
    expect(pagina.locator(".comercio")).to_have_text("Cafe Luna")
    # Aceptar pasa al siguiente al momento y guarda los 3.
    pagina.get_by_role("button", name="Otra categoría").click()
    pagina.get_by_role("dialog", name="Otra categoría").get_by_role("button", name="Bares y cafés").first.click()
    pagina.get_by_role("button", name="Confirmar 3").click()
    expect(pagina.locator(".comercio")).to_have_text("Bizum · Ana Perez")
    expect(pagina.locator(".toast.visible")).to_contain_text("3 movimientos en Bares y cafés")
    n = pagina.evaluate("async () => (await (await import('/js/db.js')).todos('movimientos')).filter(m => m.categoria === 'bar').length")
    assert n == 3


def test_atajos_de_teclado(pagina):
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "revisar")
    expect(pagina.locator(".comercio")).to_have_text("Cafe Luna")
    pagina.keyboard.press("s")
    expect(pagina.locator(".comercio")).to_have_text("Bizum · Ana Perez")
    pagina.keyboard.press("1")
    pagina.keyboard.press("Enter")
    expect(pagina.locator(".comercio")).to_have_text("Tienda Rara")


def test_ajustes_menu(pagina):
    """v2.4: Ajustes en tres bloques (tus datos, seguridad, app); Ideas sale de la app (está en Bitácora)."""
    ir_a(pagina, "ajustes")
    expect(pagina.locator(".menu .fila2")).to_have_count(12)  # v2.9: + Inicio (B-082)
    pagina.get_by_role("link", name="Bloqueo con PIN No").click()
    expect(pagina.get_by_role("heading", name="Seguridad")).to_be_visible()


def test_biblioteca_renombrar_y_categorizar(pagina):
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "biblioteca")
    pagina.get_by_role("button", name="Sin categoría").click()
    pagina.get_by_role("button", name="Editar Cafe Luna").click()
    pagina.get_by_label("Nombre del comercio").fill("Café Luna (oficina)")
    pagina.get_by_role("button", name="Categoría del comercio").click()
    pagina.get_by_role("dialog").get_by_role("button", name="Bares y cafés", exact=True).click()
    pagina.get_by_role("button", name="Guardar").click()
    expect(pagina.locator(".toast.visible")).to_contain_text("3 movimientos actualizados")
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const ms = (await db.todos('movimientos')).filter(m => m.comercio === 'CAFE LUNA');
      return [ms.map(m => m.nombre + '|' + m.categoria), !!(await db.obtener('reglas', 'u:CAFE LUNA'))];
    }""")
    assert r == [["Café Luna (oficina)|bar"] * 3, True]
    # Un movimiento nuevo del mismo comercio llega ya con el nombre y la categoría.
    nuevo = pagina.evaluate("""async () => {
      const cl = await import('/js/clasificador.js');
      const [m] = await cl.categorizarNuevos([{ id: 'n', fecha: '2026-10-20', importe: -300, descripcion: 'CAFE LUNA 12', concepto: 'TARJETA VISA' }]);
      return [m.nombre, m.categoria];
    }""")
    assert nuevo == ["Café Luna (oficina)", "bar"]


def test_biblioteca_comun_ampliada(pagina):
    r = pagina.evaluate("""async () => {
      const k = await import('/js/categorizar.js');
      const ctx = { reglas: [], historial: new Map(), titular: null };
      const c = (d) => k.categorizar({ descripcion: d, concepto: 'TARJETA VISA', importe: -1000 }, ctx);
      return ['PLENOIL 123', 'VIVAGYM MADRID', 'MASSIMO DUTTI 45', 'DISNEY PLUS', 'OCTOPUS ENERGY'].map(d => c(d).categoria);
    }""")
    assert r == ["coche", "gimnasio", "ropa", "entretenimiento", "luz"]
