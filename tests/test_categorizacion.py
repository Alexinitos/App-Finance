"""Normalización de comercios, motor por capas, aprendizaje y biblioteca desde Excel (datos inventados)."""
from conftest import ir_a
import io
import os
import pathlib

import pytest
from playwright.sync_api import expect
from openpyxl import Workbook

from ficheros import MOVS, ibercaja_raw


def normalizar(pagina, casos):
    return pagina.evaluate("""async (casos) => {
      const c = await import('/js/comercios.js');
      return casos.map(([d, con]) => c.normalizarComercio(d, con).clave);
    }""", casos)


def test_normaliza_comercios(pagina):
    casos = [
        ("G20 SUPER JEAN  439", "TARJETA VISA"),
        ("LES FONTAINES           PARIS        FR ", "TARJETA VISA"),
        ("BOLT.EUO2512191344", "TARJETA VISA"),
        ("APPLE.COMÑBILL", "TARJETA VISA"),
        ("MERCADONA MURCIA \\M", "TARJETA VISA"),
        ("SC-LE OULALA", "TARJETA VISA"),
        ("UBER   *TRIP", "TARJETA VISA"),
        ("SODEXO RIE EQHO 402", "TARJETA VISA"),
        ("FUSE126236316", "TARJETA VISA"),
        ("BIZUM CARGO ANA PEREZ PADEL . BENEF: ANA PEREZ", "IBERCAJA PAY"),
        ("PISO  . BENEF: JUAN NADIE", "TRANSFERENCIA OTRA ENTIDAD"),
    ]
    assert normalizar(pagina, casos) == [
        "G20 SUPER JEAN", "LES FONTAINES", "BOLT", "APPLE COM BILL", "MERCADONA MURCIA", "LE OULALA",
        "UBER", "SODEXO RIE EQHO", "FUSE", "BIZUM ENVIADO", "TRANSFERENCIA ENVIADA"]


MOTOR = """async ([movs, reglas, historial]) => {
  const k = await import('/js/categorizar.js');
  const h = k.historialDe(historial);
  const ctx = { reglas, historial: h, titular: k.detectarTitular(movs.concat(historial)) };
  return movs.map(m => { const r = k.categorizar(m, ctx); return [r.categoria, r.confianza, r.motivo]; });
}"""


def mov(desc, concepto="TARJETA VISA", importe=-1000):
    return {"descripcion": desc, "concepto": concepto, "importe": importe}


def test_motor_por_capas(pagina):
    movs = [
        mov("MERCADONA C ARIBAU"),                                   # biblioteca común
        mov("BAR DEL BARRIO 12"),                                     # regla del usuario
        mov("EMPRESA SALAIRE", "NOMINA", 300000),                     # concepto
        mov("AHORRO  . BENEF: PEPA RUIZ LOPEZ", "TRANSFERENCIA OTRA ENTIDAD", -50000),   # traspaso propio
        mov("OCT  . BENEF: PEPA RUIZ LOPEZ", "TRANSFERENCIA OTRA ENTIDAD", -20000),
        mov(". ORDEN: PEPA RUIZ LOPEZ", "TRANSFERENCIA OTRA ENTIDAD", 10000),
        mov("PISO  . BENEF: JUAN NADIE", "TRANSFERENCIA OTRA ENTIDAD", -90000),           # pista
        mov("CAFE DE LA ESQUINA"),                                    # palabra del nombre (v2.6: fuente, no último recurso)
        mov("COMERCIO RARO"),                                          # nada
        mov("PANADERIA LUZ"),                                          # historial confirmado manda
    ]
    reglas = [{"clave": "BAR DEL BARRIO", "categoria": "bar", "origen": "usuario"}]
    historial = [{"comercio": "PANADERIA LUZ", "categoria": "supermercado", "revisado": True, "concepto": "TARJETA VISA"}]
    r = pagina.evaluate(MOTOR, [movs, reglas, historial])
    assert r == [
        ["supermercado", "alta", "comun"],
        ["bar", "alta", "regla"],
        ["sueldo", "alta", "concepto"],
        ["ahorros", "alta", "traspaso"],
        ["traspaso", "alta", "traspaso"],
        ["traspaso", "alta", "traspaso"],
        ["alquiler", "baja", "pista"],
        ["bar", "media", "nombre"],
        [None, None, "ninguno"],
        ["supermercado", "alta", "historial"],
    ]


def test_aprende_al_confirmar(pagina, tmp_path):
    f = tmp_path / "e.xlsx"
    f.write_bytes(ibercaja_raw())
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", str(f))
    pagina.wait_for_selector(".n-revisar")
    pagina.get_by_role("button", name=f"Importar {len(MOVS)} movimientos").click()
    pagina.wait_for_selector(".movimiento")
    # Primero el comercio más repetido (2 compras iguales).
    assert pagina.inner_text(".comercio") == "Supermercado Ejemplo"
    assert pagina.inner_text(".cuenta") == "1 de 3"
    pagina.get_by_role("button", name="Otra categoría").click()
    pagina.get_by_role("dialog", name="Otra categoría").get_by_role("button", name="Supermercado").click()
    assert pagina.get_by_role("group", name="Recordar").get_by_role("button", name="Siempre").get_attribute("aria-pressed") == "true"
    pagina.get_by_role("button", name="Confirmar 2").click()
    expect(pagina.locator(".toast.visible")).to_contain_text("2 movimientos en Supermercado")
    # Las dos compras iguales van en un grupo: quedan 2 grupos (teléfono y Bizum).
    expect(pagina.locator(".cuenta")).to_have_text("2 de 3")
    estado = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const ms = await db.todos('movimientos');
      return [ms.filter(m => m.categoria === 'supermercado').length, (await db.todos('reglas')).length];
    }""")
    assert estado == [2, 1]
    assert not pagina.errores


def excel_biblioteca():
    wb = Workbook()
    wb.active.title = "Lista"
    ws = wb.create_sheet("Base de Mapeo")
    ws.append(["Descripción", "Categoria"])
    for fila in [("SUPERMERCADO EJEMPLO 12", "Supermercado"), ("TELEFONIA INVENTADA", "Telefono"),
                 ("BIZUM CARGO ANA PEREZ CENA . BENEF: ANA PEREZ", "comida fuera de casa"), ("CERVECERA X", "Cerveza")]:
        ws.append(list(fila))
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_biblioteca_desde_excel(pagina, tmp_path):
    ex = tmp_path / "Finanzas.xlsm"
    ex.write_bytes(excel_biblioteca())
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", str(ex))
    pagina.wait_for_selector(".n-biblioteca")
    assert pagina.inner_text(".n-biblioteca") == "3"  # el Bizum se omite
    pagina.get_by_role("button", name="Añadir 3 comercios").click()
    pagina.wait_for_selector("text=3 comercios en tu biblioteca")
    f = tmp_path / "e.xlsx"
    f.write_bytes(ibercaja_raw())
    pagina.get_by_role("link", name="Revisar pendientes")  # existe
    ir_a(pagina, "inicio"); ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", str(f))
    pagina.wait_for_selector(".n-revisar")
    assert pagina.inner_text(".n-revisar") == "1"  # solo el Bizum


REAL = os.environ.get("EXTRACTO_IBERCAJA")
EXCEL = os.environ.get("EXCEL_FINANZAS")


@pytest.mark.skipif(not (REAL and EXCEL), reason="Solo en local con EXTRACTO_IBERCAJA y EXCEL_FINANZAS")
def test_cobertura_real(pagina):
    """B-016 (provisional): sin etiquetas reales de ago-oct se mide cobertura, no acierto."""
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", EXCEL)
    pagina.get_by_role("button", name=__import__("re").compile("^Añadir")).click()
    pagina.wait_for_selector("text=comercios en tu biblioteca")
    ir_a(pagina, "inicio"); ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", REAL)
    pagina.wait_for_selector(".n-revisar")
    pendientes = int(pagina.inner_text(".n-revisar"))
    print(f"\nAsignados solos: {261 - pendientes} de 261 ({(261 - pendientes) / 261:.0%})")
    assert pendientes <= 160


def test_revisar_muestra_detalles(pagina, tmp_path):
    f = tmp_path / "e.xlsx"
    f.write_bytes(ibercaja_raw())
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", str(f))
    pagina.get_by_role("button", name=f"Importar {len(MOVS)} movimientos").click()
    pagina.wait_for_selector(".movimiento")
    pagina.get_by_text("Mostrar detalles").click()
    det = pagina.locator(".detalles")
    expect(det).to_contain_text("Tipo en el banco")
    expect(det).to_contain_text("Saldo después")
    expect(det).to_contain_text("Otras veces1 · media 20,63 €")
