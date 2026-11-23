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
