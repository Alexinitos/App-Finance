"""v2.7 · salud financiera (cálculo): indicador, componentes, alerta de resiliencia, palancas y evolución. Datos inventados."""
import json
import re
import subprocess

from test_v23 import APPJS, RAIZ

PERFILES = RAIZ / "tests" / "js" / "perfiles_salud.mjs"


def node(guion, *args):
    salida = subprocess.run(["node", "--input-type=module", "-e", guion, *map(str, args)], capture_output=True, text=True, timeout=60)
    assert salida.returncode == 0, salida.stderr
    return json.loads(salida.stdout)


CALCULAR = """
const [js, perfiles] = process.argv.slice(1);
const s = await import(js + '/salud.js');
const { PERFILES, HOY, TIPOS } = await import(perfiles);
const tipos = new Map(TIPOS);
const salida = {};
for (const [nombre, p] of Object.entries(PERFILES)) {
  const datos = { ...p, tipos, hoy: HOY };
  const e = s.entradas(datos);
  const r = s.puntuar(e);
  salida[nombre] = { e, r, palancas: s.palancas(e), evolucion: s.evolucion(datos, 5) };
}
salida.sinDatos = s.puntuar(s.entradas({ movs: PERFILES.holgado.movs.filter((m) => m.fecha >= '2026-09'), tipos, hoy: HOY }));
salida.tramo = [s.tramo(-1, [[0, 0], [1, 10]]), s.tramo(0.5, [[0, 0], [1, 10]]), s.tramo(5, [[0, 0], [1, 10]])];
console.log(JSON.stringify(salida));
"""


def calcular():
    return node(CALCULAR, APPJS, PERFILES)


def test_tres_perfiles_en_su_nivel():
    r = calcular()
    assert r["holgado"]["r"]["nivel"] == "bien", r["holgado"]["r"]
    assert r["justo"]["r"]["nivel"] == "atencion", r["justo"]["r"]
    assert r["fragil"]["r"]["nivel"] == "mal", r["fragil"]["r"]
    assert r["holgado"]["r"]["total"] > r["justo"]["r"]["total"] > r["fragil"]["r"]["total"]


def test_resiliencia_y_componentes():
    r = calcular()
    assert not r["holgado"]["r"]["resiliencia"]["baja"]
    fr = r["fragil"]
    assert fr["r"]["resiliencia"]["baja"]
    assert any("meses en rojo" in m for m in fr["r"]["resiliencia"]["motivos"])
    assert fr["e"]["mesesRojo"] >= 3 and fr["e"]["diasDescubierto"] == 7
    comp = {c["id"]: c for c in fr["r"]["componentes"]}
    assert comp["gastar"]["estado"] == "mal" and comp["colchon"]["estado"] == "mal"
    # Deuda sin marcar: no puntúa, se dice, y el indicador se calcula con 5 de 6.
    assert comp["deuda"]["estado"] == "falta" and fr["r"]["usados"] == 5 and fr["r"]["de"] == 6
    hol = {c["id"]: c for c in r["holgado"]["r"]["componentes"]}
    assert hol["deuda"]["puntos"] == 100 and r["holgado"]["r"]["usados"] == 6  # «No tengo deudas»
    assert hol["largo"]["estado"] == "bien" and hol["colchon"]["estado"] == "bien"


def test_sin_datos_lo_dice():
    r = calcular()
    assert r["sinDatos"] == {"sinDatos": "Aún no hay 3 meses para calcularlo", "meses": 2}
    assert r["tramo"] == [0, 5, 10]


def test_palancas_en_condicional_y_ordenadas():
    r = calcular()
    pal = r["justo"]["palancas"]
    assert pal and all(p["texto"].startswith("Si ") for p in pal)
    assert [p["puntos"] for p in pal] == sorted([p["puntos"] for p in pal], reverse=True)
    assert all(p["puntos"] >= 1 for p in pal)
    colchon = next(p for p in pal if p["id"] == "colchon")
    e = r["justo"]["e"]
    assert colchon["cifra"] == e["objetivoColchon"] * e["gastoColchon"] - e["efectivo"]
    for p in pal:  # nada de imperativos ni productos
        assert not any(w in p["texto"].lower() for w in ("deberías", "debes", "te recomendamos", "invierte en"))


def test_evolucion_mes_a_mes():
    r = calcular()
    ev = r["holgado"]["evolucion"]
    assert [x["mes"] for x in ev] == ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10"]
    assert ev[0]["total"] is None  # al cierre de junio solo había 2 meses (mayo y junio)
    assert all(isinstance(x["total"], int) for x in ev[1:])


# --- Pantalla (B-148, B-149): datos inventados con saldos y cargos fijos aprobados ---------------------------------
import pytest  # noqa: E402
from playwright.sync_api import expect  # noqa: E402

from conftest import ir_a  # noqa: E402

SEMBRAR = """async ({ meses, saldo, deuda }) => {
  const db = await import('/js/db.js');
  const cl = await import('/js/clasificador.js');
  await cl.sembrarCategorias();
  await cl.migrarGrupos();
  const { hoyISO } = await import('/js/ui.js');
  const { mesRelativo } = await import('/js/calculos.js');
  const mes = hoyISO().slice(0, 7);
  const ms = [];
  let n = 0;
  let s = saldo;
  const mov = (f, importe, concepto, descripcion, categoria) => { s += importe; ms.push({ id: 's' + n, fecha: f, importe, concepto, descripcion, comercio: descripcion, nombre: descripcion,
    categoria, revisado: true, banco: 'ibercaja', seq: n++, saldo: s }); };
  for (let d = meses; d >= 1; d--) {
    const mm = mesRelativo(mes, -d);
    mov(mm + '-01', -80000, 'RECIBO', 'INMOBILIARIA SOL', 'alquiler');
    if (deuda) mov(mm + '-03', -30000, 'RECIBO', 'PRESTAMO COCHE BANCO', 'otros');
    mov(mm + '-05', -6000, 'RECIBO', 'ELECTRICA INVENTADA', 'luz');
    mov(mm + '-12', -60000, 'COMPRA TARJETA', 'SUPER ' + d, 'supermercado');
    mov(mm + '-28', 200000, 'NOMINA', 'EMPRESA FICTICIA', 'sueldo');
  }
  await db.guardar('movimientos', ...ms);
  await db.guardar('ajustes', { clave: 'bienvenidaVista', valor: true });
  const rec = await import('/js/recurrentes.js');
  const tipos = new Map((await cl.categorias()).map((c) => [c.id, c.tipo]));
  for (const r of rec.detectar(ms, tipos)) await db.guardar('recurrentes', { id: r.id, estado: 'aprobado', nombre: r.nombre });
}"""


def sembrar(pagina, meses=4, saldo=300000, deuda=False):
    pagina.evaluate(SEMBRAR, {"meses": meses, "saldo": saldo, "deuda": deuda})


def test_pantalla_de_salud(pagina):
    sembrar(pagina)
    ir_a(pagina, "salud/inicio")
    expect(pagina.locator("#salud-total")).to_have_text(re.compile(r"^\d{1,3}$"))
    expect(pagina.locator("#salud-nivel")).to_have_text(re.compile("Bien|Atención|Mal"))
    expect(pagina.locator("#salud-componentes .sal-fila")).to_have_count(6)
    deuda = pagina.locator('[data-comp="deuda"]')
    expect(deuda).to_contain_text("Marcar")
    expect(pagina.locator(".sal-calculado")).to_have_text("Calculado con 5 de 6")
    # «Qué pasaría si»: cerrado, se abre, palancas en condicional con «+N».
    expect(pagina.locator(".sal-palancas")).to_be_hidden()
    pagina.locator(".sal-qps").click()
    expect(pagina.locator(".sal-palanca").first).to_contain_text("Si ")
    expect(pagina.locator(".sal-palanca .sal-mas").first).to_have_text(re.compile(r"^\+\d+$"))
    expect(pagina.get_by_text("Simulación con tus datos; no es asesoramiento financiero").first).to_be_visible()
    assert not pagina.errores


def test_simulador(pagina):
    sembrar(pagina)
    ir_a(pagina, "salud/inicio")
    total = int(pagina.locator("#salud-total").get_attribute("data-final") or pagina.evaluate("async () => (await (await import('/js/saludDatos.js')).salud()).r.total"))
    pagina.locator('[data-comp="colchon"]').click()
    rango = pagina.locator("#sim-rango")
    expect(rango).to_be_visible()
    expect(pagina.locator("#sim-total")).to_have_text(str(total))
    rango.evaluate("(el) => { el.value = el.max; el.dispatchEvent(new Event('input')); }")
    nuevo = int(pagina.locator("#sim-total").inner_text())
    assert nuevo > total
    expect(pagina.locator("#sim-dif")).to_contain_text(f"+{nuevo - total}")
    pagina.get_by_role("button", name="Restablecer").click()
    expect(pagina.locator("#sim-total")).to_have_text(str(total))
    pagina.get_by_role("button", name="Gasto", exact=True).click()
    expect(pagina.locator("#sim-rango")).to_have_attribute("aria-label", "Si gastaras al mes")
    pagina.get_by_role("button", name="Cerrar").click()
    assert not pagina.errores


def test_tus_deudas_con_deshacer(pagina):
    sembrar(pagina, deuda=True)
    ir_a(pagina, "salud/inicio")
    pagina.locator('[data-comp="deuda"]').click()
    expect(pagina.get_by_text("De tus cargos fijos, ¿cuáles son deuda?")).to_be_visible()
    pagina.get_by_label("PRESTAMO COCHE BANCO: tipo de deuda").select_option("prestamo")
    expect(pagina.locator("#cuotas-deuda")).to_contain_text("Cuotas de deuda: 300 €")
    pagina.locator("#guardar-deudas").click()
    expect(pagina.locator('[data-comp="deuda"]')).not_to_contain_text("Marcar")
    expect(pagina.locator(".sal-calculado")).to_have_text("Calculado con 6 de 6")
    guardado = pagina.evaluate("async () => (await (await import('/js/saludDatos.js')).ajustesSalud())")
    assert guardado["sinDeudas"] is False and list(guardado["deudas"].values()) == ["prestamo"]
    pagina.get_by_role("button", name="Deshacer").click()
    expect(pagina.locator('[data-comp="deuda"]')).to_contain_text("Marcar")
    # «No tengo deudas»
    pagina.locator('[data-comp="deuda"]').click()
    pagina.get_by_label("No tengo deudas").check()
    pagina.locator("#guardar-deudas").click()
    expect(pagina.locator('[data-comp="deuda"]')).to_contain_text("Sin deudas")
    assert not pagina.errores


def test_sin_datos_y_accesos(pagina):
    sembrar(pagina, meses=1)
    ir_a(pagina, "salud/analisis")
    expect(pagina.locator("#salud-sin-datos")).to_contain_text("Aún no hay 3 meses para calcularlo")
    expect(pagina.locator("#salud-sin-datos")).to_contain_text("Tienes 1 mes cerrado importado")
    expect(pagina.get_by_role("link", name="Importar meses anteriores")).to_have_attribute("href", "#/importar")
    expect(pagina.locator(".sal-volver")).to_contain_text("Análisis")
    ir_a(pagina, "inicio")
    pagina.wait_for_timeout(400)
    expect(pagina.locator("#pildora-salud")).to_be_hidden()  # sin datos, no hay píldora


def test_accesos_con_datos(pagina):
    sembrar(pagina, deuda=True)
    ir_a(pagina, "inicio")
    expect(pagina.locator("#pildora-salud")).to_be_visible()
    expect(pagina.locator("#pildora-salud")).to_have_attribute("aria-label", re.compile(r"Salud financiera: \d+"))
    ir_a(pagina, "analisis")
    expect(pagina.locator("#tarjeta-salud")).to_be_visible()
    expect(pagina.locator("#tarjeta-salud")).to_contain_text("Tu salud financiera")
    ir_a(pagina, "analisis/fijos")
    pagina.locator("#marcar-deudas").click()
    pagina.get_by_label("PRESTAMO COCHE BANCO: tipo de deuda").select_option("prestamo")
    pagina.locator("#guardar-deudas").click()
    expect(pagina.locator(".fila.fijo .marca.deuda")).to_have_count(1)
    expect(pagina.locator("#marcar-deudas")).to_contain_text("1")
    assert not pagina.errores


@pytest.mark.parametrize("tema", ["light", "dark"])
def test_barrido_de_salud(navegador, servidor, tema):
    for ancho in (320, 390, 1280):
        ctx = navegador.new_context(viewport={"width": ancho, "height": 800}, color_scheme=tema, service_workers="block")
        p = ctx.new_page()
        errores = []
        p.on("pageerror", lambda e: errores.append(str(e)))
        p.goto(servidor + "/index.html")
        sembrar(p, deuda=True)
        for ruta, accion in (("salud/inicio", None), ("salud/inicio", ".sal-qps"), ("salud/inicio", '[data-comp="colchon"]'), ("salud/inicio", '[data-comp="deuda"]'), ("inicio", None), ("analisis", None)):
            ir_a(p, ruta)
            if accion:
                p.locator(accion).click()
            p.wait_for_timeout(350)
            desborde = p.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            assert desborde <= 0, f"{tema} {ancho}px {ruta} {accion}: desborde de {desborde}px"
            p.keyboard.press("Escape")
        assert not errores, errores
        ctx.close()
