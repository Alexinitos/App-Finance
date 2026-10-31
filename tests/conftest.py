import functools
import http.server
import pathlib
import threading

import pytest
from playwright.sync_api import sync_playwright

APP = pathlib.Path(__file__).resolve().parent.parent / "app"


@pytest.fixture(scope="session")
def servidor():
    """Sirve app/ por HTTP en localhost (contexto seguro: crypto.subtle e IndexedDB)."""
    class Silencioso(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    handler = functools.partial(Silencioso, directory=str(APP))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_port}"
    srv.shutdown()


@pytest.fixture(scope="session")
def navegador():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


@pytest.fixture
def pagina(navegador, servidor):
    ctx = navegador.new_context(service_workers="block")
    page = ctx.new_page()
    errores = []
    page.on("pageerror", lambda e: errores.append(str(e)))
    page.goto(servidor + "/index.html")
    page.errores = errores
    yield page
    ctx.close()


def ir_a(pagina, ruta):
    """Navega a #/ruta y espera a que la pantalla esté colocada (hay transiciones entre pantallas)."""
    base = pagina.url.split("#")[0]
    pagina.goto(base + "#/" + ruta)
    pagina.locator(f'body[data-ruta="#/{ruta}"]').wait_for(state="attached")
