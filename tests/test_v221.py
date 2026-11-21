"""v2.2.1 · Worker de precios activado: configuración de wrangler y enrutado de worker/index.js."""
import json
import pathlib
import re
import subprocess

RAIZ = pathlib.Path(__file__).resolve().parent.parent


def test_wrangler_activa_el_worker():
    texto = re.sub(r"^\s*//.*$", "", (RAIZ / "wrangler.jsonc").read_text(), flags=re.M)
    conf = json.loads(texto)
    assert conf["main"] == "worker/index.js"
    assert conf["assets"] == {"directory": "./app", "binding": "ASSETS"}
    assert "run_worker_first" not in conf["assets"]  # los ficheros de app/ (y sus cabeceras de _headers) van primero


def test_worker_enruta_precios_y_ficheros():
    """/api/precios lo atiende el Worker (solo GET); cualquier otra ruta va a los ficheros."""
    guion = """
    const w = (await import(process.argv[1])).default;
    globalThis.caches = { default: { match: async () => null, put: async () => {} } };
    globalThis.fetch = async () => new Response('{}', { status: 503 });
    const env = { ASSETS: { fetch: async (req) => new Response('fichero ' + new URL(req.url).pathname) } };
    const get = await w.fetch(new Request('https://x/api/precios?ids=1000;DROP'), env);
    const post = await w.fetch(new Request('https://x/api/precios?ids=BTC', { method: 'POST' }), env);
    const otro = await w.fetch(new Request('https://x/api/otra'), env);
    console.log(JSON.stringify({ get: get.status, tipo: get.headers.get('content-type'), post: post.status, otro: await otro.text() }));
    """
    salida = subprocess.run(["node", "--input-type=module", "-e", guion, str(RAIZ / "worker" / "index.js")], capture_output=True, text=True, timeout=30)
    assert salida.returncode == 0, salida.stderr
    r = json.loads(salida.stdout)
    assert r == {"get": 400, "tipo": "application/json; charset=utf-8", "post": 405, "otro": "fichero /api/otra"}
