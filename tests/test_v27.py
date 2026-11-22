"""v2.7 · salud financiera (cálculo): indicador, componentes, alerta de resiliencia, palancas y evolución. Datos inventados."""
import json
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
    assert r["sinDatos"] == {"sinDatos": "Aún no hay 3 meses para calcularlo"}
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
