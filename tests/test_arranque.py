"""La app arranca sin errores, muestra la versión y el service worker cachea ficheros que existen."""
import pathlib
import re

APP = pathlib.Path(__file__).resolve().parent.parent / "app"


def test_carga_y_version(pagina):
    pagina.wait_for_selector("#v")
    version = (APP / "js" / "version.js").read_text()
    assert pagina.inner_text("#v") in version
    assert not pagina.errores


def test_cache_del_service_worker():
    sw = (APP / "sw.js").read_text()
    version = re.search(r"VERSION = '([\d.]+)'", (APP / "js" / "version.js").read_text()).group(1)
    assert f"finanzas-v{version}" in sw, "Sube CACHE en sw.js al cambiar de versión"
    listados = set(re.findall(r"'((?:js/)[^']+\.js)'", sw))
    reales = {str(p.relative_to(APP)) for p in (APP / "js").rglob("*.js")}
    assert listados == reales, f"Faltan o sobran en sw.js: {listados ^ reales}"
    for fuente in (APP / "fuentes").glob("*.woff"):
        assert f"'fuentes/{fuente.name}'" in sw, "La letra tiene que estar en la caché"
