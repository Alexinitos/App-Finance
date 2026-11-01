"""v0.7: tema oscuro, icono de la app, avisos con deshacer, selector de categorías y lista de movimientos."""
import json
import pathlib

from playwright.sync_api import expect

from conftest import ir_a
from ficheros import MOVS, ibercaja_raw

APP = pathlib.Path(__file__).resolve().parent.parent / "app"


def test_iconos_y_manifiesto():
    man = json.loads((APP / "manifest.webmanifest").read_text())
    for i in man["icons"]:
        assert (APP / i["src"]).exists()
    assert any(i.get("purpose") == "maskable" for i in man["icons"])
    html = (APP / "index.html").read_text()
    assert 'rel="apple-touch-icon"' in html and (APP / "iconos/apple-touch-icon.png").exists()
    sw = (APP / "sw.js").read_text()
    for p in (APP / "iconos").glob("*.png"):
        assert f"'iconos/{p.name}'" in sw


def test_tema_oscuro(pagina):
    ir_a(pagina, "ajustes/apariencia")
    pagina.get_by_role("button", name="Oscuro").click()
    fondo = pagina.evaluate("getComputedStyle(document.body).backgroundColor")
    assert fondo == "rgb(11, 13, 16)" and pagina.evaluate("document.documentElement.classList.contains('oscuro')")
    pagina.wait_for_timeout(300)  # la preferencia se guarda justo después de aplicarse
    pagina.reload()
    pagina.locator('body[data-ruta="#/ajustes/apariencia"]').wait_for(state="attached")
    expect(pagina.locator("html")).to_have_class(__import__("re").compile("oscuro"))
    assert pagina.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(11, 13, 16)"
    pagina.get_by_role("button", name="Claro").click()
    assert pagina.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(242, 242, 247)"


def test_tema_automatico_sigue_al_sistema(navegador, servidor):
    ctx = navegador.new_context(color_scheme="dark", service_workers="block")
    p = ctx.new_page()
    p.goto(servidor + "/index.html")
    p.wait_for_selector("#v")
    assert p.evaluate("document.documentElement.classList.contains('oscuro')")
    assert p.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(11, 13, 16)"
    ctx.close()


def importar(pagina, tmp_path):
    f = tmp_path / "e.xlsx"
    f.write_bytes(ibercaja_raw())
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", str(f))
    pagina.get_by_role("button", name=f"Importar {len(MOVS)} movimientos").click()
    pagina.wait_for_selector(".movimiento")


def test_deshacer_en_revisar(pagina, tmp_path):
    importar(pagina, tmp_path)
    pagina.get_by_role("button", name="Otra categoría").click()
    hoja = pagina.get_by_role("dialog", name="Elige categoría")
    hoja.get_by_label("Buscar categoría").fill("super")
    hoja.get_by_role("button", name="Supermercado").click()
    pagina.get_by_role("button", name="Confirmar 2").click()
    aviso = pagina.locator(".toast.visible")
    expect(aviso).to_contain_text("2 movimientos en Supermercado")
    aviso.get_by_role("button", name="Deshacer").click()
    expect(pagina.locator(".cuenta")).to_have_text("1 de 3")
    estado = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const ms = await db.todos('movimientos');
      return [ms.filter(m => m.categoria === 'supermercado').length, (await db.todos('reglas')).length];
    }""")
    assert estado == [0, 0]


def test_filtro_por_categoria_y_total_del_dia(pagina, tmp_path):
    importar(pagina, tmp_path)
    ir_a(pagina, "movimientos")
    expect(pagina.locator(".dia-cab").first).to_contain_text("41,26 €")  # dos compras de 20,63 € el mismo día
    pagina.get_by_role("button", name="Filtrar por categoría").click()
    pagina.get_by_role("dialog", name="Filtrar por categoría").get_by_role("button", name="Sueldo").first.click()
    expect(pagina.locator(".grupos .fila")).to_have_count(1)
    pagina.get_by_role("button", name="Filtrar por categoría").click()
    pagina.get_by_role("button", name="Todas las categorías").click()
    expect(pagina.locator(".grupos .fila")).to_have_count(len(MOVS))


def test_ver_mas(pagina):
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const ms = Array.from({ length: 450 }, (_, i) => ({ id: 'x' + i, fecha: '2026-10-' + String(1 + (i % 28)).padStart(2, '0'), importe: -100, descripcion: 'X', concepto: 'TARJETA VISA', nombre: 'X', categoria: 'otros', revisado: true, seq: i }));
      await db.guardar('movimientos', ...ms);
    }""")
    ir_a(pagina, "movimientos")
    expect(pagina.locator(".grupos .fila")).to_have_count(200)
    pagina.get_by_role("button", name="Ver más (250 restantes)").click()
    expect(pagina.locator(".grupos .fila")).to_have_count(400)
