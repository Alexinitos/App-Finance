"""v2.9 «Tu año»: resumen del año (B-040), subida de los fijos (B-039), Inicio configurable (B-082) y tickets y
facturas (B-041). Datos inventados (tests/js/datos_ano.mjs)."""
import base64
import json
import subprocess

from conftest import ir_a
from test_v23 import APPJS, RAIZ

DATOS = RAIZ / "tests" / "js" / "datos_ano.mjs"
HOY = "2026-11-20"
EJEMPLO = "async () => { await (await import('/js/ejemplo.js')).cargarEjemplo(); }"


def node(guion, *args):
    salida = subprocess.run(["node", "--input-type=module", "-e", guion, *map(str, args)], capture_output=True, text=True, timeout=60)
    assert salida.returncode == 0, salida.stderr
    return json.loads(salida.stdout)


CALCULAR = """
const [js, datos] = process.argv.slice(1);
const r = await import(js + '/resumenAno.js');
const { CATALOGO, GRUPOS_BASE } = await import(js + '/categorias.js');
const d = await import(datos);
const movs = d.generar();
const tipos = new Map(CATALOGO.map((c) => [c.id, c.tipo]));
const base = { movs, tipos, cats: CATALOGO, grupos: GRUPOS_BASE, hoy: d.HOY };
console.log(JSON.stringify({
  movs,
  a2026: r.resumenAño({ ...base, año: '2026' }),
  a2025: r.resumenAño({ ...base, año: '2025' }),
  a2024: r.resumenAño({ ...base, año: '2024' }),
  inflacion: r.inflacionFijos(movs, tipos, d.HOY),
  sinHistoria: r.inflacionFijos(movs.filter((m) => m.fecha >= '2026-06-01'), tipos, d.HOY),
  años: r.añosConDatos(movs),
}));
"""


def calcular():
    return node(CALCULAR, APPJS, DATOS)


def test_resumen_del_año():
    r = calcular()
    a = r["a2026"]
    assert not a["completo"] and a["meses"] == 11 and a["hasta"] == HOY
    assert a["ingresos"] == 11 * 210000 - 210000  # noviembre aún no ha cobrado (día 28)
    assert a["gastos"] > 0 and a["tasaAhorro"] == round((a["ingresos"] - a["gastos"]) / a["ingresos"] * 100)
    assert a["masCaro"]["mes"] == 8, "agosto lleva el vuelo"
    assert a["porMes"][11] is None, "diciembre aún no ha llegado"
    assert a["porGrupos"][0]["id"] == "casa"
    assert a["topImporte"][0]["nombre"] == "Mercadona"
    assert a["anterior"]["año"] == "2025" and a["anterior"]["pct"] > 0
    assert r["a2025"]["completo"] and r["a2025"]["anterior"] is None, "2024 no tiene datos: no se compara"
    assert r["a2024"]["sinDatos"]
    assert r["años"] == ["2026", "2025"]


def test_subida_de_los_fijos():
    r = calcular()
    inf = r["inflacion"]
    assert inf["comparados"] == 3 and inf["iguales"] == 1
    nombres = [x["nombre"] for x in inf["subidas"]]
    assert nombres == ["Alquiler", "Netflix"], "ordenadas por lo que suben al año"
    alq = inf["subidas"][0]
    assert (alq["antes"], alq["ahora"], alq["alAño"]) == (85000, 88000, 36000)
    assert inf["pct"] == 3.5
    assert r["sinHistoria"] is None, "sin un año de historia no se inventa nada"


def sembrar(p, movs):
    p.evaluate("""async (movs) => {
      const db = await import('/js/db.js');
      await db.guardar('movimientos', ...movs);
      await db.guardar('ajustes', { clave: 'bienvenidaVista', valor: true });
    }""", movs)


def contexto(navegador, servidor, ancho=390):
    ctx = navegador.new_context(viewport={"width": ancho, "height": 844}, service_workers="block")
    p = ctx.new_page()
    p.clock.set_system_time(HOY + "T10:00:00")
    p.errores = []
    p.on("pageerror", lambda e: p.errores.append(str(e)))
    p.goto(servidor + "/index.html")
    return ctx, p


def test_pantalla_tu_año(navegador, servidor):
    ctx, p = contexto(navegador, servidor)
    sembrar(p, calcular()["movs"])
    ir_a(p, "analisis")
    p.locator('a[href="#/analisis/ano"]').click()
    p.locator('body[data-ruta="#/analisis/ano"]').wait_for(state="attached")
    assert p.locator("#ano-gastos").inner_text().replace(" ", " ").strip().endswith("€")
    assert "que en 2025" in p.locator("#ano-frente").inner_text()
    assert "agosto" in p.locator("#ano-extremos").inner_text()
    assert p.locator("#inflacion-pct").inner_text() == "+3,5 %"
    assert p.locator("#inflacion .fila2").count() == 2
    # Otro año desde el segmentado.
    p.get_by_role("button", name="2025").click()
    p.locator('body[data-ruta="#/analisis/ano/2025"]').wait_for(state="attached")
    assert p.locator("#ano-frente").count() == 0
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not p.errores
    ctx.close()


def test_tu_año_sin_historia(navegador, servidor):
    ctx, p = contexto(navegador, servidor)
    p.evaluate(EJEMPLO)
    ir_a(p, "analisis/ano")
    assert "Aún no hay un año" in p.locator("#inflacion").inner_text()
    assert p.locator("#ano-frente").count() == 0, "sin el año anterior no se compara"
    assert not p.errores
    ctx.close()


def test_inicio_configurable(navegador, servidor):
    ctx, p = contexto(navegador, servidor)
    sembrar(p, calcular()["movs"])
    ir_a(p, "inicio")
    assert p.locator("#tarjeta-proximos").count() == 0 and p.locator("#tarjeta-patrimonio").count() == 0, "ocultas por defecto"
    ir_a(p, "ajustes/inicio")
    p.get_by_role("switch", name="Mostrar Patrimonio").check()
    p.locator('body[data-ruta="#/ajustes/inicio"] [data-tarjeta="patrimonio"] input:checked').wait_for()
    p.get_by_role("switch", name="Mostrar Próximos cargos").check()
    p.wait_for_timeout(150)
    p.get_by_role("button", name="Subir Patrimonio").click()
    p.wait_for_timeout(150)
    p.get_by_role("button", name="Subir Patrimonio").click()
    p.wait_for_timeout(150)
    p.get_by_role("button", name="Subir Patrimonio").click()
    p.wait_for_timeout(150)
    assert p.get_by_role("button", name="Subir Patrimonio").is_disabled(), "ya es la primera"
    p.get_by_role("switch", name="Mostrar Esta semana").uncheck()
    p.wait_for_timeout(150)
    p.get_by_role("switch", name="Mostrar Píldora de salud").uncheck()
    p.wait_for_timeout(150)
    cfg = p.evaluate("async () => (await (await import('/js/db.js')).obtener('ajustes', 'inicio')).valor")
    assert cfg["orden"][0] == "patrimonio" and "semana" in cfg["ocultas"] and "salud" in cfg["ocultas"]
    ir_a(p, "inicio")
    orden = p.evaluate("[...document.querySelectorAll('#pantalla > section, #pantalla > a.t')].map((e) => e.id || e.className)")
    assert orden.index("tarjeta-patrimonio") < next(i for i, x in enumerate(orden) if "ritmo" in x), orden
    assert p.locator("a.semana2").count() == 0
    p.wait_for_timeout(300)
    assert p.locator("#pildora-salud").is_hidden()
    assert p.locator("#tarjeta-proximos").count() == 1
    assert not p.errores
    ctx.close()


def test_normalizar_configuracion_rara():
    r = node("""
const js = process.argv[1];
const ic = await import(js + '/inicioConfig.js');
console.log(JSON.stringify([ic.normalizar(null), ic.normalizar({ orden: ['semana', 'x', 'semana'], ocultas: ['y'] }), ic.mover(ic.normalizar(null), 'ritmo', -1)]));
""", APPJS)
    assert r[0]["ocultas"] == ["proximos", "patrimonio"]
    assert r[1]["orden"][0] == "semana" and len(r[1]["orden"]) == 5 and set(r[1]["ocultas"]) == {"proximos", "patrimonio"}
    assert r[2]["orden"][0] == "ritmo", "no se sale de la lista"


PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC")


def test_tickets_y_facturas(navegador, servidor):
    ctx, p = contexto(navegador, servidor)
    p.evaluate(EJEMPLO)
    mid = p.evaluate("async () => (await (await import('/js/db.js')).todos('movimientos')).find((m) => m.importe < 0 && m.categoria).id")
    ir_a(p, "movimiento/" + mid)
    p.locator("#anadir-adjunto").wait_for()
    p.locator('#adjuntos input[type="file"]').set_input_files([
        {"name": "ticket.png", "mimeType": "image/png", "buffer": PNG},
        {"name": "factura.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4\n% inventado\n"},
        {"name": "notas.txt", "mimeType": "text/plain", "buffer": b"hola"},
    ])
    p.locator("#adjuntos .miniatura:not(.anadir)").nth(1).wait_for()
    assert p.locator("#adjuntos .miniatura:not(.anadir)").count() == 2, "el .txt no entra"
    guardados = p.evaluate("async () => (await (await import('/js/db.js')).todos('adjuntos')).map((a) => [a.tipo, a.datos.slice(0, 22), a.movimiento])")
    assert sorted(g[0] for g in guardados) == ["imagen", "pdf"]
    assert any(g[1].startswith("data:image/jpeg") for g in guardados), "la foto se guarda reducida en JPEG"
    assert all(g[2] == mid for g in guardados)
    # En la lista, la marca del clip.
    ir_a(p, "movimientos")
    assert p.locator(f'a[href="#/movimiento/{mid}"] .marca.clip').count() == 1
    # Borrar con Deshacer.
    ir_a(p, "movimiento/" + mid)
    p.locator("#adjuntos .miniatura.pdf").click()
    p.locator("#borrar-adjunto").click()
    p.get_by_role("button", name="Deshacer").click()
    p.wait_for_timeout(300)
    assert p.evaluate("async () => (await (await import('/js/db.js')).todos('adjuntos')).length") == 2
    # Van en la copia y vuelven al restaurar.
    n = p.evaluate("""async () => {
      const db = await import('/js/db.js');
      const copia = await import('/js/copia.js');
      const f = await copia.crearCopia('clave-de-prueba-1');
      const texto = await f.text();
      await db.vaciar('adjuntos');
      await copia.restaurarCopia(texto, 'clave-de-prueba-1', 'fusionar');
      return (await db.todos('adjuntos')).length;
    }""")
    assert n == 2
    assert not p.errores
    ctx.close()


def test_migracion_del_esquema_5_al_6(navegador, servidor):
    """Una base del esquema 5 (v2.8) con datos sube al 6 sin perder nada y gana el almacén de adjuntos."""
    ctx = navegador.new_context(service_workers="block")
    p = ctx.new_page()
    p.goto(servidor + "/manifest.webmanifest")  # mismo origen, sin abrir la app
    p.evaluate("""() => new Promise((ok, mal) => {
      const r = indexedDB.open('finanzas', 5);
      r.onupgradeneeded = () => { const bd = r.result; bd.createObjectStore('movimientos', { keyPath: 'id' }).createIndex('lote', 'lote'); bd.createObjectStore('ajustes', { keyPath: 'clave' }); };
      r.onsuccess = () => { const tx = r.result.transaction('movimientos', 'readwrite'); tx.objectStore('movimientos').put({ id: 'm1', fecha: '2026-01-02', importe: -500 }); tx.oncomplete = () => { r.result.close(); ok(); }; };
      r.onerror = () => mal(r.error);
    })""")
    p.goto(servidor + "/index.html")
    r = p.evaluate("""async () => { const db = await import('/js/db.js'); const bd = await db.abrir();
      return { v: bd.version, adj: bd.objectStoreNames.contains('adjuntos'), m: (await db.obtener('movimientos', 'm1'))?.importe, con: [...await db.clavesIndice('adjuntos', 'movimiento')] }; }""")
    assert r == {"v": 6, "adj": True, "m": -500, "con": []}
    ctx.close()
