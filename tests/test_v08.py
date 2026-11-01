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
    pagina.get_by_role("dialog", name="Elige categoría").get_by_role("button", name="Bar", exact=True).click()
    pagina.get_by_role("button", name="Confirmar 3").click()
    expect(pagina.locator(".comercio")).to_have_text("Bizum · Ana Perez")
    expect(pagina.locator(".toast.visible")).to_contain_text("3 movimientos en Bar")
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


def test_ajustes_menu_e_ideas(pagina):
    ir_a(pagina, "ajustes")
    expect(pagina.locator(".menu .fila")).to_have_count(14)
    pagina.get_by_role("link", name="Seguridad Sin PIN").click()
    expect(pagina.get_by_role("heading", name="Seguridad")).to_be_visible()
    ir_a(pagina, "inicio")
    pagina.get_by_role("link", name="Ideas y mejoras").click()
    pagina.get_by_label("Nueva idea").fill("Ver gastos por semana")
    pagina.get_by_role("button", name="Apuntar").click()
    expect(pagina.locator(".texto-idea")).to_have_text("Ver gastos por semana")
    pagina.get_by_label("Hecha: Ver gastos por semana").check()
    expect(pagina.locator(".idea.hecha")).to_have_count(1)
    ideas = pagina.evaluate("async () => (await (await import('/js/db.js')).volcar()).ideas.length")
    assert ideas == 1  # viaja en la copia de seguridad


def test_biblioteca_renombrar_y_categorizar(pagina):
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "biblioteca")
    pagina.get_by_role("button", name="Sin categoría").click()
    pagina.get_by_role("button", name="Editar Cafe Luna").click()
    pagina.get_by_label("Nombre del comercio").fill("Café Luna (oficina)")
    pagina.get_by_role("button", name="Categoría del comercio").click()
    pagina.get_by_role("dialog").get_by_role("button", name="Bar", exact=True).click()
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
