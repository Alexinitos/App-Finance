"""v2.6 · clasificación: banco de datos difíciles (inventados), biblioteca al día, palabra del nombre, comercios
parecidos, umbral calibrado con la medición y dónde se equivoca más."""
import json
import re
import subprocess

from playwright.sync_api import expect

from conftest import ir_a
from test_v23 import APPJS, RAIZ

DIFICILES = RAIZ / "tests" / "js" / "datos_dificiles.mjs"


def node(guion, *args):
    salida = subprocess.run(["node", "--input-type=module", "-e", guion, *map(str, args)], capture_output=True, text=True, timeout=60)
    assert salida.returncode == 0, salida.stderr
    return json.loads(salida.stdout)


def test_banco_de_datos_dificiles():
    """B-145: con el algoritmo de la v2.5 salía 68,8 % asignado solo y 80,6 % de primera propuesta acertada."""
    guion = """
    const [js, datos] = process.argv.slice(1);
    const { generar } = await import(datos);
    const { normalizarComercio } = await import(js + '/comercios.js');
    const md = await import(js + '/medir.js');
    const salida = [];
    for (const semilla of [11, 23, 37]) {
      const movs = generar({ semilla }).map((m) => ({ ...m, comercio: normalizarComercio(m.descripcion, m.concepto).clave }));
      const r = md.medir(movs);
      const cal = md.conUmbral(r, r.umbralSugerido);
      salida.push({ cob: r.cobertura, ac: r.acierto, prop: r.aciertoPropuesta, cobCal: cal.cobertura, acCal: cal.acierto, fuentes: Object.keys(r.porFuente) });
    }
    console.log(JSON.stringify(salida));
    """
    for r in node(guion, APPJS, DIFICILES):
        assert r["cob"] >= 0.75 and r["ac"] >= 0.95 and r["prop"] >= 0.81
        assert r["cobCal"] > r["cob"] and r["acCal"] >= 0.95  # el umbral calibrado asigna más sin bajar del 95 %
        assert "parecido" in r["fuentes"]


def test_parecido_biblioteca_y_nombre():
    guion = """
    const k = await import(process.argv[1] + '/categorizar.js');
    const historial = new Map([['BAR LAHOZ', new Map([['bar', 3]])], ['PARKING ROYO', new Map([['coche', 2]])]]);
    const p1 = k.parecido('BAR LAHOZ ZARAGOZA', historial);
    const p2 = k.parecido('PELUQUERIA MARTIN', historial);
    const ctx = { reglas: [], historial: new Map() };
    const mov = (d) => k.categorizar({ descripcion: d, concepto: 'COMPRA TARJETA', importe: -1000, fecha: '2026-11-01' }, ctx);
    const conHist = k.categorizar({ descripcion: 'BAR LAHOZ HUESCA', concepto: 'COMPRA TARJETA', importe: -500, fecha: '2026-11-01' }, { reglas: [], historial });
    console.log(JSON.stringify({ p1: p1 && [p1.clave, p1.sim >= 0.6], p2, farmacia: [mov('FARMACIA CENTRAL').categoria, mov('FARMACIA CENTRAL').motivo],
      ikea: mov('IKEA ZARAGOZA').categoria, sanitas: mov('SANITAS SEGUROS').categoria, gasolinera: mov('GASOLINERA SOL').fuentes,
      conHist: [conHist.categoria, conHist.motivo] }));
    """
    r = node(guion, APPJS)
    assert r["p1"] == ["BAR LAHOZ", True]
    assert r["p2"] is None
    assert r["farmacia"] == ["salud", "comun"]
    assert r["ikea"] == "mantenimiento" and r["sanitas"] == "seguros"
    assert r["gasolinera"] == {"nombre": "coche"}
    assert r["conHist"] == ["bar", "parecido"]


def test_calibrar_y_confusiones_en_ajustes(pagina):
    movs = node("const { generar } = await import(process.argv[1]); console.log(JSON.stringify(generar({ meses: 8 })));", DIFICILES)
    r = pagina.evaluate("""async (movs) => {
      const { normalizarComercio } = await import('/js/comercios.js');
      const db = await import('/js/db.js');
      const cl = await import('/js/clasificador.js');
      await cl.sembrarCategorias();
      await cl.migrarGrupos();
      await db.guardar('movimientos', ...movs.map((m) => ({ ...m, comercio: normalizarComercio(m.descripcion, m.concepto).clave })));
      const pocas = Array.from({ length: 20 }, () => [0.9, true]);
      const muchas = Array.from({ length: 60 }, (_, i) => [0.62 + (i % 10) / 30, true]);
      const { ap } = await cl.calibrar();
      return { medido: ap.umbralMedido, umbral: ap.umbral, a: cl.elegirUmbral(pocas, 0.7), b: cl.elegirUmbral(muchas, 0.9) };
    }""", movs)
    assert r["medido"] is not None and r["umbral"] == r["medido"]  # sin confirmaciones propias registradas, manda la medición
    assert r["a"] == 0.7 and r["b"] == 0.6
    ir_a(pagina, "ajustes/aprendizaje")
    expect(pagina.locator("#umbral")).to_have_text(f"{round(r['umbral'] * 100)} %")
    pagina.locator("#confusiones summary").click()
    expect(pagina.locator("#confusiones .fila").first).to_contain_text("→")
    expect(pagina.locator("#confusiones .fila").first).to_contain_text(re.compile(r"\d+×"))
    assert not pagina.errores
