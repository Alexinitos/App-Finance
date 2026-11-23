"""v2.8 «Más viva»: motions con las reglas del plan (docs/plan_v2.8_motions.md). Datos de ejemplo inventados."""
import pytest
from playwright.sync_api import expect

from conftest import ir_a

EJEMPLO = "async () => { await (await import('/js/ejemplo.js')).cargarEjemplo(); }"

# Animaciones vivas o recién terminadas de la pantalla (no la barra ni las transiciones CSS de los toques).
ANIMS = """() => document.getAnimations().filter((a) => !(a instanceof CSSTransition) && a.effect?.target && document.getElementById('pantalla').contains(a.effect.target))
  .map((a) => ({ props: [...new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k).filter((x) => !['offset', 'easing', 'composite', 'computedOffset'].includes(x))))], estado: a.playState }))"""


def contexto(navegador, servidor, **kw):
    ctx = navegador.new_context(viewport={"width": 390, "height": 844}, service_workers="block", **kw)
    p = ctx.new_page()
    p.errores = []
    p.on("pageerror", lambda e: p.errores.append(str(e)))
    p.goto(servidor + "/index.html")
    p.evaluate(EJEMPLO)
    return ctx, p


def test_cascada_la_primera_vez_y_quieta_al_volver(navegador, servidor):
    ctx, p = contexto(navegador, servidor)
    ir_a(p, "presupuesto")
    p.wait_for_timeout(50)
    primera = p.evaluate(ANIMS)
    assert primera, "la primera visita tiene entrada"
    assert any("transform" in a["props"] for a in primera)
    ir_a(p, "inicio")
    ir_a(p, "presupuesto")
    p.wait_for_timeout(50)
    assert p.evaluate(ANIMS) == [], "al volver en la misma sesión, quieta"
    assert not p.errores
    ctx.close()


def test_reducir_movimiento_solo_fundidos(navegador, servidor):
    ctx, p = contexto(navegador, servidor, reduced_motion="reduce")
    for ruta in ("presupuesto", "movimientos", "analisis"):
        ir_a(p, ruta)
        p.wait_for_timeout(50)
        for a in p.evaluate(ANIMS):
            assert "transform" not in a["props"], (ruta, a)
    assert p.evaluate("document.documentElement.dataset.dir") == "reducir"
    assert not p.errores
    ctx.close()


def test_direccion_de_la_transicion(navegador, servidor):
    ctx, p = contexto(navegador, servidor)
    ir_a(p, "inicio")
    ir_a(p, "ajustes")
    assert p.evaluate("document.documentElement.dataset.dir") == "ida"
    ir_a(p, "ajustes/aprendizaje")
    assert p.evaluate("document.documentElement.dataset.dir") == "ida"
    ir_a(p, "ajustes")
    assert p.evaluate("document.documentElement.dataset.dir") == "vuelta"
    ir_a(p, "movimientos")
    ir_a(p, "analisis")
    assert p.evaluate("document.documentElement.dataset.dir") == "pestaña"
    # La barra no forma parte de la transición: solo #pantalla tiene nombre.
    assert p.evaluate("getComputedStyle(document.getElementById('pantalla')).viewTransitionName") == "pantalla"
    ctx.close()


def test_barras_crecen_desde_cero(navegador, servidor):
    ctx, p = contexto(navegador, servidor)
    ir_a(p, "presupuesto")
    p.wait_for_timeout(30)
    barras = p.evaluate("""() => document.getAnimations().filter((a) => a.effect?.target?.parentElement?.classList.contains('barra-fina'))
      .map((a) => a.effect.getKeyframes()[0].transform)""")
    assert barras and all(t == "scaleX(0)" for t in barras)
    ctx.close()


def test_un_toque_corta_la_entrada(navegador, servidor):
    ctx, p = contexto(navegador, servidor)
    ir_a(p, "movimientos")
    p.wait_for_timeout(20)
    assert any(a["estado"] == "running" for a in p.evaluate(ANIMS))
    p.mouse.down()
    p.mouse.up()
    assert not any(a["estado"] == "running" for a in p.evaluate(ANIMS))
    ctx.close()


def test_cifra_que_cambia(navegador, servidor):
    """B-153: la primera vez del día cuenta desde 0; después, quieta si no cambió y odómetro si cambió."""
    ctx, p = contexto(navegador, servidor)
    ir_a(p, "presupuesto")
    p.evaluate("async () => (await import('/js/db.js')).guardar('presupuestos', { id: 'g:comida', importe: 50000 })")
    ir_a(p, "inicio")
    ir_a(p, "presupuesto")
    p.wait_for_timeout(700)
    pg = p.locator("#por-gastar .num-vivo")
    texto = pg.get_attribute("aria-label")
    # Cambia el presupuesto: ruedan los dígitos (odómetro) y la etiqueta dice la cifra nueva.
    p.evaluate("async () => { await (await import('/js/db.js')).guardar('presupuestos', { id: 'g:comida', importe: 90000 }); (await import('/js/ui.js')).refrescar(); }")
    p.wait_for_function("(t) => document.querySelector('#por-gastar .num-vivo')?.getAttribute('aria-label') !== t", arg=texto)
    p.wait_for_timeout(100)
    assert p.locator("#por-gastar .odo").count() == 1
    nuevo = p.locator("#por-gastar .num-vivo").get_attribute("aria-label")
    assert nuevo != texto
    # Misma cifra otra vez: quieta (sin odómetro ni recuento).
    ir_a(p, "inicio")
    ir_a(p, "presupuesto")
    p.wait_for_timeout(100)
    assert p.locator("#por-gastar .odo").count() == 0
    assert p.locator("#por-gastar .num-vivo").inner_text() == nuevo
    assert not p.errores
    ctx.close()


def test_anillo_y_marcador(navegador, servidor):
    ctx, p = contexto(navegador, servidor)
    ir_a(p, "salud/inicio")
    p.wait_for_timeout(30)
    props = p.evaluate("""() => document.getAnimations().map((a) => [a.effect?.target?.dataset ? Object.keys(a.effect.target.dataset).join(',') : '', a.effect.getKeyframes()[0]])""")
    if p.locator("#salud-sin-datos").count():
        pytest.skip("los datos de ejemplo no tienen 3 meses cerrados")
    assert any("marcador" in k for k, _ in props)
    if p.locator(".sal-evol path").count():  # la línea solo existe con 2 o más meses calculados
        assert any("trazo" in k for k, _ in props)
    ctx.close()


def test_pila_de_revisar_y_categoria_puesta(pagina):
    """B-154 y B-156: la siguiente asoma detrás y sube; al elegir categoría, el icono se llena y aparece la etiqueta."""
    from test_v08 import SEMBRAR
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "revisar")
    detras = pagina.locator(".pila .movimiento.detras")
    expect(detras).to_have_count(1)
    siguiente = detras.inner_text().strip()
    assert siguiente and siguiente != pagina.locator(".comercio").inner_text().strip()
    expect(pagina.locator(".cat-puesta")).to_be_hidden()
    pagina.get_by_role("button", name="Otra categoría").click()
    pagina.get_by_role("dialog").get_by_role("button", name="Restaurantes").first.click()
    expect(pagina.locator(".cat-puesta")).to_have_text("Restaurantes")
    pagina.get_by_role("button", name="Saltar").click()
    expect(pagina.locator(".comercio")).to_have_text(siguiente)  # la de detrás pasa delante
    subida = pagina.evaluate("""() => document.getAnimations().some((a) => a.effect?.target?.matches?.('.pila .movimiento:not(.detras):not(.saliente)')
      && String(a.effect.getKeyframes()[0].transform).includes('scale(0.93)'))""")
    assert subida
    expect(pagina.locator(".pila .saliente")).to_have_count(0, timeout=2000)  # la que se va desaparece
    assert not pagina.errores


def test_borrar_regla_y_deshacer(pagina):
    """B-157: la regla se va y se pliega; Deshacer la devuelve con los mismos datos."""
    pagina.evaluate("""async () => {
      await (await import('/js/clasificador.js')).sembrarCategorias();
      await (await import('/js/db.js')).guardar('reglas', { id: 'u:BAR PEPE', clave: 'BAR PEPE', categoria: 'bar', origen: 'usuario', preguntar: true, importeMin: 100, importeMax: 900 });
    }""")
    antes = pagina.evaluate("async () => (await import('/js/db.js')).obtener('reglas', 'u:BAR PEPE')")
    ir_a(pagina, "reglas")
    pagina.get_by_role("button", name="Borrar regla de BAR PEPE").click()
    expect(pagina.locator(".regla")).to_have_count(0)
    assert pagina.evaluate("async () => (await import('/js/db.js')).obtener('reglas', 'u:BAR PEPE')") is None
    pagina.get_by_role("button", name="Deshacer").click()
    expect(pagina.locator(".regla")).to_have_count(1)
    despues = pagina.evaluate("async () => (await import('/js/db.js')).obtener('reglas', 'u:BAR PEPE')")
    for k in ("clave", "categoria", "origen", "preguntar", "importeMin", "importeMax"):
        assert despues[k] == antes[k]
    assert not pagina.errores


def test_titulo_que_se_encoge(navegador, servidor):
    ctx, p = contexto(navegador, servidor)
    ir_a(p, "movimientos")
    p.wait_for_timeout(100)
    barra = p.locator(".titulo-compacto")
    expect(barra).to_have_text("Movimientos")
    expect(barra).not_to_have_class("titulo-compacto visible")
    p.mouse.wheel(0, 600)
    expect(barra).to_have_class("titulo-compacto visible")
    p.mouse.wheel(0, -2000)
    expect(barra).not_to_have_class("titulo-compacto visible")
    ctx.close()


def test_progreso_por_fichero(pagina):
    """B-160: una línea por fichero; la importada se llena y acaba en ✓; la que no se reconoce se tacha."""
    from ficheros import ibercaja_excel
    pagina.evaluate("async () => (await import('/js/clasificador.js')).sembrarCategorias()")
    ir_a(pagina, "importar")
    pagina.set_input_files("#fichero", files=[
        {"name": "extracto.xlsx", "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "buffer": ibercaja_excel()},
        {"name": "raro.csv", "mimeType": "text/csv", "buffer": b"a,b\n1,2\n"},
    ])
    lineas = pagina.locator("#prog-ficheros .prog-linea")
    expect(lineas).to_have_count(2)
    expect(lineas.nth(0)).to_have_attribute("data-estado", "actual")
    pagina.get_by_role("button", name="Importar").click()
    expect(lineas.nth(0)).to_have_attribute("data-estado", "hecho")
    expect(lineas.nth(1)).to_have_attribute("data-estado", "error")
    assert not pagina.errores


def test_hito_una_sola_vez(pagina):
    """B-161: el hito se ve una vez (se guarda en ajustes.hitosVistos)."""
    r = pagina.evaluate("""async () => {
      const v = await import('/js/vida.js');
      const a = await v.hito('prueba', 'Hecho');
      const b = await v.hito('prueba', 'Hecho');
      return { a, b, n: document.querySelectorAll('.hito').length };
    }""")
    assert r == {"a": True, "b": False, "n": 1}
    expect(pagina.locator(".hito")).to_have_count(0, timeout=4000)


def test_carga_que_respira(pagina):
    """B-162: si los precios tardan más de 300 ms, las cifras laten; al llegar, paran."""
    from test_v22_datos import CSV, importar_csv
    retenidas = []
    pagina.route("**/api/precios*", lambda ruta: retenidas.append(ruta))  # sin responder todavía
    pagina.evaluate("async () => (await import('/js/clasificador.js')).sembrarCategorias()")
    importar_csv(pagina, CSV)
    pagina.get_by_role("button", name="Importar 8 movimientos").click()
    pagina.wait_for_timeout(600)
    ir_a(pagina, "patrimonio")
    expect(pagina.locator(".respira").first).to_be_visible(timeout=3000)
    for ruta in retenidas:
        ruta.fulfill(status=200, content_type="application/json", body='{"precios":{},"errores":{}}')
    expect(pagina.locator(".respira")).to_have_count(0, timeout=6000)


def test_recategorizar_no_pisa_lo_confirmado(pagina):
    """B-163: guardarSiNoCambia solo guarda lo que nadie ha cambiado desde que se leyó (la carrera del arranque)."""
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      // Primero, que termine la recategorización del arranque (si no, ella misma cambia m2 y no se guarda).
      for (let i = 0; i < 100 && !(await db.obtener('ajustes', 'recategorizado')); i++) await new Promise((ok) => setTimeout(ok, 20));
      await db.guardar('movimientos', { id: 'm1', fecha: '2026-10-01', importe: -100, categoria: null, revisado: false }, { id: 'm2', fecha: '2026-10-02', importe: -200, categoria: null, revisado: false });
      const leidos = await db.todos('movimientos');
      await new Promise((ok) => setTimeout(ok, 5));
      // Mientras tanto, el usuario confirma m1.
      await db.guardar('movimientos', { ...leidos.find((m) => m.id === 'm1'), categoria: 'bar', revisado: true });
      const n = await db.guardarSiNoCambia('movimientos', leidos.map((m) => ({ ...m, sugerencia: 'otros' })), new Map(leidos.map((m) => [m.id, m])));
      return { n, m1: await db.obtener('movimientos', 'm1'), m2: await db.obtener('movimientos', 'm2') };
    }""")
    assert r["n"] == 1
    assert r["m1"]["categoria"] == "bar" and r["m1"]["revisado"] is True
    assert r["m2"]["sugerencia"] == "otros"


def test_pantalla_lenta_sin_animar(navegador, servidor):
    """Regla 3: si la pantalla tardó más de 100 ms en prepararse, aparece sin animar."""
    ctx, p = contexto(navegador, servidor)
    cdp = ctx.new_cdp_session(p)
    cdp.send("Emulation.setCPUThrottlingRate", {"rate": 40})
    ir_a(p, "analisis")
    p.wait_for_timeout(50)
    cdp.send("Emulation.setCPUThrottlingRate", {"rate": 1})
    assert [a for a in p.evaluate(ANIMS) if "transform" in a["props"]] == []
    ctx.close()


def test_aceptar_tres_seguidas_rapido(pagina):
    """B-154: aceptar 3 seguidas deprisa no deja tarjetas descolocadas ni copias que se quedan."""
    from test_v08 import SEMBRAR
    pagina.evaluate(SEMBRAR)
    pagina.evaluate("""async () => { const db = await import('/js/db.js');
      const ms = await db.todos('movimientos'); await db.guardar('movimientos', ...ms.map((m) => ({ ...m, sugerencia: 'otros' }))); }""")
    ir_a(pagina, "revisar")
    for _ in range(3):
        ok = pagina.locator(".botones-revisar .boton:not(.secundario)")
        if ok.count() and ok.is_enabled():
            ok.click()  # confirmar
        else:
            pagina.get_by_role("button", name="Saltar").click()
    pagina.wait_for_timeout(700)
    assert pagina.locator(".pila .saliente").count() == 0
    assert pagina.locator(".pila .movimiento:not(.detras)").count() <= 1
    caja = pagina.locator(".pila .movimiento:not(.detras)").first.bounding_box()
    pila = pagina.locator(".pila").bounding_box()
    assert abs(caja["x"] - pila["x"]) < 2 and abs(caja["y"] - pila["y"]) < 2  # en su sitio, sin transform pendiente
    assert not pagina.errores
