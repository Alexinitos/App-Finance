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
