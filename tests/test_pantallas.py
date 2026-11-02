"""Flujo completo: importar un extracto inventado, ver movimientos, buscar y deshacer."""
from conftest import ir_a
from ficheros import MOVS, ibercaja_raw


def subir(pagina, tmp_path):
    f = tmp_path / "extracto.xlsx"
    f.write_bytes(ibercaja_raw())
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", str(f))
    pagina.wait_for_selector(".n-nuevos")


def test_importar_ver_buscar_y_deshacer(pagina, tmp_path):
    subir(pagina, tmp_path)
    assert pagina.inner_text(".n-nuevos") == str(len(MOVS))
    assert pagina.inner_text(".n-repetidos") == "0"
    assert pagina.get_by_text("El saldo cuadra").is_visible()
    assert pagina.inner_text(".n-revisar") == "4"  # la nómina se categoriza sola
    pagina.get_by_role("button", name=f"Importar {len(MOVS)} movimientos").click()
    pagina.wait_for_url("**#/revisar")
    pagina.wait_for_selector(".movimiento")
    ir_a(pagina, "movimientos")
    from playwright.sync_api import expect
    expect(pagina.locator(".grupos .fila")).to_have_count(len(MOVS))
    # Más reciente arriba y gastos sin signo, ingresos con +.
    assert pagina.locator(".fila .imp").first.inner_text() == "20,63 €"
    assert pagina.get_by_text("+1.500,00 €").is_visible()

    pagina.get_by_role("button", name="Ingresos").click()
    assert pagina.locator(".fila").count() == 1
    pagina.get_by_role("button", name="Todos").click()
    pagina.get_by_label("Buscar movimientos").fill("telefonia")
    from playwright.sync_api import expect
    expect(pagina.locator(".fila")).to_have_count(1)

    # Reimportar: todo repetido.
    subir(pagina, tmp_path)
    assert pagina.inner_text(".n-nuevos") == "0"
    assert pagina.get_by_role("button", name="Nada nuevo que importar").is_disabled()

    # Deshacer el lote deja la base vacía.
    pagina.get_by_role("button", name="Cancelar").click()
    pagina.wait_for_selector("text=Deshacer")
    pagina.locator(".zona .fila").get_by_role("button", name="Deshacer").click()
    expect(pagina.locator(".zona .fila")).to_have_count(0)
    ir_a(pagina, "movimientos")
    pagina.wait_for_selector(".vacio")
    assert pagina.get_by_text("Aún no hay movimientos").is_visible()
    assert not pagina.errores


def test_fichero_no_reconocido(pagina, tmp_path):
    f = tmp_path / "otro.xlsx"
    from openpyxl import Workbook
    wb = Workbook(); wb.active["A1"] = "nada"; wb.save(f)
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", str(f))
    assert pagina.get_by_role("alert").inner_text().strip() == "No reconozco el banco de este fichero"
