"""Prueba mínima: la página carga y muestra la versión."""
import pathlib
from playwright.sync_api import sync_playwright

APP = pathlib.Path(__file__).resolve().parent.parent / "app" / "index.html"

def test_carga_y_version():
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page()
        errores = []
        page.on("pageerror", lambda e: errores.append(str(e)))
        page.goto(APP.as_uri())
        assert page.inner_text("#v") == "0.1.0"
        assert not errores
        b.close()
