"""v2.5 · asistente «Crea tu primer presupuesto» (B-136) y estado de cada banco en Importar (B-117). Datos inventados."""
import pytest
from playwright.sync_api import expect

from conftest import ir_a

# 3 meses cerrados antes del actual: sueldo 2.000 €, alquiler 800 € y luz 60 € (recibos), Ocio digital 12,99 €,
# súper 300 € (en comercios distintos para que no parezca fijo) y 200 € a ahorro.
HISTORIAL = """async () => {
  const db = await import('/js/db.js');
  const cl = await import('/js/clasificador.js');
  await cl.sembrarCategorias();
  await cl.migrarGrupos();
  const { hoyISO } = await import('/js/ui.js');
  const { mesRelativo } = await import('/js/calculos.js');
  const mes = hoyISO().slice(0, 7);
  const ms = [];
  let n = 0;
  const mov = (f, importe, concepto, descripcion, categoria) => ms.push({ id: 'h' + n, fecha: f, importe, concepto, descripcion, comercio: descripcion, nombre: descripcion,
    categoria, revisado: true, banco: 'ibercaja', seq: n++ });
  for (const d of [3, 2, 1]) {
    const mm = mesRelativo(mes, -d);
    mov(mm + '-01', -80000, 'RECIBO', 'INMOBILIARIA SOL', 'alquiler');
    mov(mm + '-05', -6000, 'RECIBO', 'ELECTRICA INVENTADA', 'luz');
    mov(mm + '-08', -1299, 'COMPRA TARJETA', 'SERIES INVENTADAS', 'netflix');
    for (const k of [1, 2, 3]) mov(mm + '-1' + k, -10000, 'COMPRA TARJETA', 'SUPER ' + d + k, 'supermercado');
    mov(mm + '-20', -20000, 'TRASPASO', 'A MI CUENTA DE AHORRO ' + d, 'ahorros');
    mov(mm + '-28', 200000, 'NOMINA', 'EMPRESA FICTICIA', 'sueldo');
  }
  await db.guardar('movimientos', ...ms);
  await db.guardar('ajustes', { clave: 'bienvenidaVista', valor: true });
}"""

SIN_DATOS = """async () => {
  const cl = await import('/js/clasificador.js');
  await cl.sembrarCategorias();
  await cl.migrarGrupos();
}"""

PRESUPUESTOS = """async () => Object.fromEntries((await (await import('/js/db.js')).todos('presupuestos')).map((p) => [p.id, p.importe]))"""


def siguiente(pagina):
    pagina.locator("#siguiente").click()


def test_asistente_con_historial_y_deshacer(pagina):
    pagina.evaluate(HISTORIAL)
    ir_a(pagina, "asistente/presupuesto")
    # 1) Ingresos: rellenos con la media.
    expect(pagina.locator(".titulo-paso")).to_have_text("¿Cuánto ingresas al mes?")
    expect(pagina.get_by_label("Ingresos al mes")).to_have_value("2000")
    expect(pagina.get_by_text("Tu media de los 3 últimos meses cerrados")).to_be_visible()
    siguiente(pagina)
    # 2) Ahorro: media 200 €, y el 20 % del ingreso con un toque.
    expect(pagina.get_by_label("Ahorro al mes")).to_have_value("200")
    pagina.get_by_role("button", name="20 %").click()
    expect(pagina.get_by_label("Ahorro al mes")).to_have_value("400")
    siguiente(pagina)
    # 3) Fijos detectados: alquiler, luz y ocio digital.
    expect(pagina.locator("#lista-fijos .fila2")).to_have_count(3)
    expect(pagina.locator("#total-fijos")).to_have_text("873 €")
    siguiente(pagina)
    # 4) El resto por grupos: 2.000 − 400 − 872,99.
    expect(pagina.locator("#disponible")).to_contain_text("727")
    expect(pagina.locator("#sin-repartir")).to_have_text("Sin repartir: 427 €")
    pagina.get_by_label("Día a día de Comida").fill("2000")
    expect(pagina.locator("#sin-repartir")).to_have_text("Te pasas 1.273 € de lo disponible")
    expect(pagina.locator("#sin-repartir")).to_have_class("rojo")
    expect(pagina.locator("#siguiente")).to_be_enabled()  # avisa, pero no bloquea
    pagina.locator("#usar-medias").click()
    expect(pagina.get_by_label("Día a día de Comida")).to_have_value("300")
    siguiente(pagina)
    # 5) Resumen y crear.
    expect(pagina.locator("#resumen")).to_contain_text("Casa")
    pagina.locator("#crear").click()
    pagina.wait_for_url(lambda u: u.endswith("#/presupuesto"))
    assert pagina.evaluate(PRESUPUESTOS) == {"g:casa": 86000, "g:comida": 30000, "g:ocio": 1299, "g:ahorro": 40000, "g:ingresos": 200000}
    pagina.get_by_role("button", name="Deshacer").click()
    pagina.wait_for_timeout(400)
    assert pagina.evaluate(PRESUPUESTOS) == {}
    assert not pagina.errores


def test_asistente_sin_historial(pagina):
    pagina.evaluate(SIN_DATOS)
    ir_a(pagina, "asistente/presupuesto")
    expect(pagina.get_by_text("Así te relleno las respuestas.")).to_be_visible()
    expect(pagina.get_by_role("link", name="Importar mi extracto")).to_have_attribute("href", "#/importar")
    pagina.get_by_role("button", name="Seguir sin importar").click()
    expect(pagina.locator("#sin-datos")).to_have_text("Aún no hay meses para calcularlo.")
    expect(pagina.get_by_label("Ingresos al mes")).to_have_value("")
    pagina.get_by_label("Ingresos al mes").fill("1500")
    siguiente(pagina)
    expect(pagina.get_by_label("Ahorro al mes")).to_have_value("")
    pagina.get_by_role("button", name="Saltar").click()
    expect(pagina.get_by_text("Aún no hay meses para detectarlos.")).to_be_visible()
    siguiente(pagina)
    expect(pagina.locator("#disponible")).to_contain_text("1.500")
    expect(pagina.locator("#usar-medias")).to_have_count(0)
    pagina.get_by_label("Día a día de Comida").fill("500")
    siguiente(pagina)
    pagina.get_by_role("button", name="‹ Atrás").click()  # Atrás conserva lo escrito
    expect(pagina.get_by_label("Día a día de Comida")).to_have_value("500")
    siguiente(pagina)
    pagina.locator("#crear").click()
    pagina.wait_for_url(lambda u: u.endswith("#/presupuesto"))
    assert pagina.evaluate(PRESUPUESTOS) == {"g:comida": 50000, "g:ingresos": 150000}
    assert not pagina.errores


def test_rehacer_pregunta_antes_de_pisar(pagina):
    pagina.evaluate(HISTORIAL)
    pagina.evaluate("async () => (await import('/js/db.js')).guardar('presupuestos', { id: 'g:comida', importe: 10000 }, { id: 'g:otros', importe: 5000 })")
    ir_a(pagina, "categorias")
    pagina.locator("#rehacer-presupuesto").click()
    for _ in range(4):
        siguiente(pagina)
    pagina.locator("#crear").click()
    expect(pagina.get_by_text("¿Lo sustituyo por este?")).to_be_visible()
    pagina.get_by_role("button", name="Mantener el que tengo").click()
    assert pagina.evaluate(PRESUPUESTOS) == {"g:comida": 10000, "g:otros": 5000}
    pagina.locator("#crear").click()
    pagina.locator("#sustituir").click()
    pagina.wait_for_url(lambda u: u.endswith("#/presupuesto"))
    nuevo = pagina.evaluate(PRESUPUESTOS)
    assert "g:otros" not in nuevo and nuevo["g:comida"] == 30000 and nuevo["g:ahorro"] == 20000
    pagina.get_by_role("button", name="Deshacer").click()
    pagina.wait_for_timeout(400)
    assert pagina.evaluate(PRESUPUESTOS) == {"g:comida": 10000, "g:otros": 5000}
    assert not pagina.errores


def test_entradas_al_asistente(pagina):
    pagina.evaluate(SIN_DATOS)
    ir_a(pagina, "presupuesto")
    expect(pagina.locator("#abrir-asistente")).to_have_attribute("href", "#/asistente/presupuesto")
    expect(pagina.get_by_role("button", name="Usar mis medias")).to_have_count(0)
    ir_a(pagina, "bienvenida")
    expect(pagina.locator("#crear-presupuesto")).to_have_text("Crea tu primer presupuesto")
    pagina.get_by_role("button", name="Ahora no").click()
    expect(pagina.locator("#crear-presupuesto")).to_have_count(0)
    ir_a(pagina, "inicio")
    ir_a(pagina, "bienvenida")
    expect(pagina.locator("#crear-presupuesto")).to_have_count(0)
    assert not pagina.errores


@pytest.mark.parametrize("tema", ["light", "dark"])
def test_barrido_del_asistente(navegador, servidor, tema):
    for ancho in (320, 390, 1280):
        ctx = navegador.new_context(viewport={"width": ancho, "height": 800}, color_scheme=tema, service_workers="block")
        p = ctx.new_page()
        errores = []
        p.on("pageerror", lambda e: errores.append(str(e)))
        p.goto(servidor + "/index.html")
        p.evaluate(HISTORIAL)
        ir_a(p, "asistente/presupuesto")
        for paso in range(5):
            p.wait_for_timeout(150)
            desborde = p.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            assert desborde <= 0, f"{tema} {ancho}px paso {paso + 1}: desborde de {desborde}px"
            pequenos = p.evaluate("""() => [...document.querySelectorAll('.asistente button, .asistente a, .asistente input')]
              .filter((e) => e.offsetParent && !e.closest(".info") && (e.closest('label') || e).getBoundingClientRect().height < 36).map((e) => e.textContent || e.getAttribute('aria-label'))""")
            assert not pequenos, f"{tema} {ancho}px paso {paso + 1}: controles pequeños {pequenos}"
            if paso < 4:
                p.locator("#siguiente").click()
        assert not errores, errores
        ctx.close()


def test_estado_de_cada_banco_en_importar(pagina):
    """B-117: último movimiento y días sin importar por banco; la fila abre el selector de ese banco."""
    from ficheros import ibercaja_excel
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await (await import('/js/clasificador.js')).sembrarCategorias();
      const { hoyISO } = await import('/js/ui.js');
      const { sumarDias } = await import('/js/calculos.js');
      const hoy = hoyISO();
      await db.guardar('movimientos',
        { id: 'a', fecha: sumarDias(hoy, -10), importe: -500, banco: 'ibercaja', seq: 0, descripcion: 'X' },
        { id: 'b', fecha: sumarDias(hoy, -1), importe: -700, banco: 'traderepublic', seq: 0, descripcion: 'Y' },
        { id: 'c', fecha: hoy, importe: -900, banco: 'provisional', provisional: true, seq: 0, descripcion: 'Z' });
      await db.guardar('lotes', { id: 'L1', creado: sumarDias(hoy, -9) + 'T10:00:00Z', banco: 'ibercaja', n: 1 });
    }""")
    ir_a(pagina, "importar")
    filas = pagina.locator("#estado-bancos .fila2")
    expect(filas).to_have_count(2)
    expect(filas.nth(0)).to_contain_text("Ibercaja")
    expect(filas.nth(0)).to_contain_text("hace 10 días")
    expect(filas.nth(0).locator(".aviso-dias")).to_have_count(1)
    expect(filas.nth(1)).to_contain_text("Trade Republic")
    expect(filas.nth(1)).to_contain_text("Último movimiento: ayer")
    expect(filas.nth(1).locator(".aviso-dias")).to_have_count(0)
    expect(pagina.locator("#fichero-ibercaja")).to_have_attribute("accept", ".xlsx,.xlsm")
    assert filas.nth(0).get_attribute("for") == "fichero-ibercaja"
    pagina.set_input_files("#fichero-ibercaja", files=[{"name": "extracto.xlsx", "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "buffer": ibercaja_excel()}])
    expect(pagina.locator(".n-nuevos")).to_be_visible()
    assert not pagina.errores


def test_estado_bancos_puro():
    import json
    import subprocess
    from test_v23 import APPJS
    guion = """
    const b = await import(process.argv[1]);
    console.log(JSON.stringify(b.estadoBancos([
      { banco: 'ibercaja', fecha: '2026-11-01' }, { banco: 'ibercaja', fecha: '2026-11-12' },
      { banco: 'provisional', provisional: true, fecha: '2026-11-21' }, { banco: 'otro', fecha: '2026-11-20' }],
      [{ banco: 'ibercaja', creado: '2026-11-13T09:00:00Z' }], '2026-11-22')));
    """
    r = json.loads(subprocess.run(["node", "--input-type=module", "-e", guion, str(APPJS / "bancos.js")], capture_output=True, text=True, timeout=30).stdout)
    assert r == [{"banco": "ibercaja", "nombre": "Ibercaja", "ultimo": "2026-11-12", "dias": 10, "importado": "2026-11-13"}]


def test_inicio_sin_presupuesto_lleva_al_asistente(pagina):
    pagina.evaluate(HISTORIAL)
    ir_a(pagina, "inicio")
    expect(pagina.get_by_role("link", name="Crea tu presupuesto")).to_have_attribute("href", "#/asistente/presupuesto")
