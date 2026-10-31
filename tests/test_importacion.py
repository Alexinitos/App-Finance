import base64
import os
import pathlib

import pytest

from ficheros import MOVS, ibercaja_excel, ibercaja_raw

LEER = """async ([nombre, b64]) => {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const imp = await import('/js/importar.js');
  return imp.leerFichero(nombre, bin.buffer);
}"""


def leer(pagina, datos, nombre="extracto.xlsx"):
    return pagina.evaluate(LEER, [nombre, base64.b64encode(datos).decode()])


@pytest.mark.parametrize("generador", [ibercaja_raw, ibercaja_excel], ids=["banco", "guardado-en-excel"])
def test_lee_extracto_ibercaja(pagina, generador):
    r = leer(pagina, generador())
    assert r["banco"] == "ibercaja"
    assert r["errores"] == []
    movs = r["movimientos"]
    assert len(movs) == len(MOVS)
    # Orden cronológico: el primero es el más antiguo.
    assert movs[0]["fecha"] == "2026-10-27"
    assert movs[0]["importe"] == -100000  # "-1.000,00"
    assert movs[0]["saldo"] == 54462
    assert movs[2]["concepto"] == "NOMINA" and movs[2]["importe"] == 150000
    assert movs[-1]["descripcion"] == "SUPERMERCADO EJEMPLO 12" and movs[-1]["importe"] == -2063
    assert not pagina.errores


def test_formatos(pagina):
    r = pagina.evaluate("""async () => {
      const f = await import('/js/formatos.js');
      return [f.aCentimos('-3,60'), f.aCentimos('3204,69'), f.aCentimos('-1.100,5'), f.aCentimos(12.345),
              f.aCentimos('abc'), f.aFecha('1/2/2026'), f.aFecha(46325), f.aFecha('2026-01-01')];
    }""")
    assert r == [-360, 320469, -110050, 1235, None, "2026-02-01", "2026-10-30", None]


def test_duplicados_y_compras_iguales(pagina):
    datos = base64.b64encode(ibercaja_raw()).decode()
    r = pagina.evaluate("""async (b64) => {
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const imp = await import('/js/importar.js');
      const lec = await imp.leerFichero('a.xlsx', bin.buffer);
      const guardados = new Set();
      const primera = await imp.clasificar(lec, async id => guardados.has(id));
      primera.nuevos.forEach(m => guardados.add(m.id));
      const segunda = await imp.clasificar(lec, async id => guardados.has(id));
      return [primera.nuevos.length, primera.repetidos.length, segunda.nuevos.length, segunda.repetidos.length];
    }""", datos)
    # Las dos compras iguales del 30/10 tienen saldos distintos: ambas son nuevas.
    assert r == [len(MOVS), 0, 0, len(MOVS)]


def test_bd_lote_y_deshacer(pagina, servidor):
    datos = base64.b64encode(ibercaja_raw()).decode()
    script = """async (b64) => {
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const imp = await import('/js/importar.js');
      const db = await import('/js/db.js');
      const lec = await imp.leerFichero('a.xlsx', bin.buffer);
      const { nuevos } = await imp.clasificar(lec, async id => !!(await db.obtener('movimientos', id)));
      await db.guardarLote({ id: 'L1', fecha: '2026-10-31', banco: lec.banco, n: nuevos.length }, nuevos);
      return db.contar('movimientos');
    }"""
    assert pagina.evaluate(script, datos) == len(MOVS)
    pagina.reload()
    # Tras recargar, los datos siguen y reimportar no duplica.
    assert pagina.evaluate(script, datos) == len(MOVS)
    n = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await db.deshacerLote('L1');
      return [await db.contar('movimientos'), await db.contar('lotes')];
    }""")
    assert n == [0, 0]


REAL = os.environ.get("EXTRACTO_IBERCAJA")


@pytest.mark.skipif(not REAL, reason="Solo en local: EXTRACTO_IBERCAJA=<ruta al extracto real>")
def test_extracto_real(pagina):
    r = leer(pagina, pathlib.Path(REAL).read_bytes())
    movs = r["movimientos"]
    assert r["errores"] == [] and len(movs) == 261
    # Cada día cuadra: algún saldo del día = cierre del día anterior + suma de importes del día.
    # (Dentro del día el orden puede no coincidir; lo resuelve B-006.)
    dias = {}
    for m in movs:
        dias.setdefault(m["fecha"], []).append(m)
    fechas = sorted(dias)
    d0 = dias[fechas[0]]
    saldos0 = {m["saldo"] for m in d0}
    total0 = sum(m["importe"] for m in d0)
    cierre = next(m["saldo"] - m["importe"] for m in d0 if m["saldo"] - m["importe"] + total0 in saldos0)
    for f in fechas:
        esperado = cierre + sum(m["importe"] for m in dias[f])
        assert esperado in {m["saldo"] for m in dias[f]}, f
        cierre = esperado
