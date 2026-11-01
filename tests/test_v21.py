"""v2.1 · aprendizaje: modelo que aprende solo, probabilidades, autoajuste, gastos compartidos y devoluciones."""
from playwright.sync_api import expect

from conftest import ir_a

# Movimientos confirmados inventados para entrenar el modelo.
ENTRENAR = """async () => {
  const db = await import('/js/db.js');
  await (await import('/js/clasificador.js')).sembrarCategorias();
  const c = await import('/js/comercios.js');
  const lista = [];
  const dia = (i) => '2026-' + String(7 + Math.floor(i / 28)).padStart(2, '0') + '-' + String(1 + (i % 28)).padStart(2, '0');
  for (let i = 0; i < 40; i++) {
    const [desc, cat, imp] = i % 2 ? ['PANADERIA SOL ' + (i % 5), 'supermercado', -300 - i] : ['TABERNA EL PUERTO ' + (i % 3), 'restaurante', -2500 - i * 10];
    lista.push({ id: 'e' + i, fecha: dia(i), importe: imp, descripcion: desc, concepto: 'TARJETA VISA', banco: 'ibercaja', seq: 0, categoria: cat, revisado: true });
  }
  await db.guardar('movimientos', ...lista.map((x) => { const k = c.normalizarComercio(x.descripcion, x.concepto); return { ...x, comercio: k.clave, nombre: k.nombre }; }));
}"""


def test_modelo_aprende_y_ordena_por_probabilidad(pagina):
    pagina.evaluate(ENTRENAR)
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const mod = await import('/js/modelo.js');
      const movs = await db.todos('movimientos');
      const modelo = mod.entrenar(movs);
      const c = await import('/js/comercios.js');
      const nuevo = (d, imp) => { const k = c.normalizarComercio(d, 'TARJETA VISA'); return { fecha: '2026-10-20', importe: imp, descripcion: d, concepto: 'TARJETA VISA', comercio: k.clave }; };
      const a = mod.predecir(modelo, nuevo('TABERNA EL PUERTO 9', -3000));
      const b = mod.predecir(modelo, nuevo('PANADERIA SOL 7', -320));
      const suma = a.reduce((s, x) => s + x[1], 0);
      return { n: modelo.n, a: a[0][0], pa: a[0][1], b: b[0][0], ordenado: a[0][1] >= a[1][1], suma, ev: mod.evaluar(movs) };
    }""")
    assert r["n"] == 40
    assert r["a"] == "restaurante" and r["pa"] > 0.9 and r["ordenado"]
    assert r["b"] == "supermercado"
    assert abs(r["suma"] - 1) < 1e-9
    assert r["ev"] and r["ev"]["acierto"] >= 0.9


def test_umbral_y_factores_se_ajustan_solos(pagina):
    r = pagina.evaluate("""async () => {
      const cl = await import('/js/clasificador.js');
      const cz = await import('/js/categorizar.js');
      // Por encima de 0,8 todo acierta; por debajo, la mitad: el umbral baja hasta donde se mantiene el 95 %.
      const muestras = [];
      for (let i = 0; i < 30; i++) muestras.push([0.82 + (i % 10) / 100, true]);
      for (let i = 0; i < 30; i++) muestras.push([0.6 + (i % 10) / 100, i % 2 === 0]);
      const pocas = cl.calcularUmbral([[0.9, true], [0.7, false]]);
      const u = cl.calcularUmbral(muestras);
      // Una fuente que falla mucho pesa menos; una que acierta, algo más.
      const malo = cz.factorFuente({ x: { a: 5, t: 40 } }, 'x');
      const bueno = cz.factorFuente({ x: { a: 40, t: 40 } }, 'x');
      const nuevo = cz.factorFuente({}, 'x');
      return { pocas, u, malo, bueno, nuevo };
    }""")
    assert r["pocas"] == 0.85  # sin datos suficientes, el valor por defecto
    assert r["u"] == 0.7  # el menor umbral que deja fuera los casos dudosos
    assert r["malo"] < 0.6 < 1 < r["bueno"] <= 1.12
    assert r["nuevo"] == 1


def test_aprender_registra_aciertos_por_fuente(pagina):
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const cl = await import('/js/clasificador.js');
      await cl.aprender([{ prob: 0.9, sugerencia: 'bar', fuentes: { historial: 'bar', modelo: 'restaurante' } }], 'bar');
      await cl.aprender([{ prob: 0.7, sugerencia: 'bar', fuentes: { historial: 'bar' } }], 'otros');
      return (await db.obtener('ajustes', 'aprendizaje')).valor;
    }""")
    assert r["fuentes"]["historial"] == {"a": 1, "t": 2}
    assert r["fuentes"]["modelo"] == {"a": 0, "t": 1}
    assert r["muestras"] == [[0.9, True], [0.7, False]]


def test_revisar_muestra_porcentajes(pagina):
    pagina.evaluate(ENTRENAR)
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const c = await import('/js/comercios.js');
      const k = c.normalizarComercio('TABERNA DEL MAR', 'TARJETA VISA');
      await db.guardar('movimientos', { id: 'n1', fecha: '2026-10-29', importe: -2700, descripcion: 'TABERNA DEL MAR', concepto: 'TARJETA VISA', banco: 'ibercaja', seq: 0, comercio: k.clave, nombre: k.nombre, categoria: null });
      await (await import('/js/clasificador.js')).recategorizarPendientes();
    }""")
    ir_a(pagina, "revisar")
    expect(pagina.locator(".opciones-cat .op-barra .pct").first).to_contain_text("%")
    pct = [int(t.strip(" %")) for t in pagina.locator(".opciones-cat .op-barra .pct").all_inner_texts()]
    assert len(pct) >= 2 and pct == sorted(pct, reverse=True)
    # El modelo aporta Restaurante (lo aprendió de «Taberna El Puerto») aunque el comercio sea nuevo.
    assert "restaurante" in pagina.locator(".opciones-cat .op-barra:has(.pct)").evaluate_all("bs => bs.map(b => b.dataset.id)")


def test_gasto_compartido_cuenta_solo_tu_parte(pagina):
    r = pagina.evaluate("""async () => {
      const cal = await import('/js/calculos.js');
      const co = await import('/js/compartidos.js');
      const tipos = new Map([['restaurante', 'gasto'], ['reembolsos', 'ingreso']]);
      const cena = { id: 'g', fecha: '2026-10-10', importe: -9000, categoria: 'restaurante', compartido: { personas: 3 } };
      const dev = { id: 'd', fecha: '2026-10-11', importe: 3000, categoria: 'restaurante', reembolsa: 'g' };
      const t = cal.totales([cena, dev], tipos, '2026-10-01', '2026-10-31');
      const fija = { ...cena, compartido: { miParte: 2000 } };
      return { gasto: t.gasto.get('restaurante'), ingresos: t.ingresos, parte: co.miParte(cena), deben: co.teDeben(cena, [cena, dev]),
        debenFija: co.teDeben(fija, [fija]), pend: co.pendientesDeCobro([cena, dev], '2026-10-20').map((x) => x.debe) };
    }""")
    assert r["gasto"] == 3000 and r["ingresos"] == 0
    assert r["parte"] == 3000 and r["deben"] == 3000
    assert r["debenFija"] == 7000
    assert r["pend"] == [3000]


def test_sugerir_devolucion(pagina):
    r = pagina.evaluate("""async () => {
      const co = await import('/js/compartidos.js');
      const ingreso = { id: 'i', fecha: '2026-10-12', importe: 2250, comercio: 'BIZUM RECIBIDO' };
      const movs = [
        { id: 'cena', fecha: '2026-10-10', importe: -9000, categoria: 'restaurante', comercio: 'TABERNA' },
        { id: 'viejo', fecha: '2026-09-01', importe: -4500, categoria: 'restaurante', comercio: 'OTRO' },
        { id: 'raro', fecha: '2026-10-11', importe: -3100, categoria: 'ocio', comercio: 'CINE' },
        ingreso,
      ];
      const s = co.sugerirDevolucion(ingreso, movs);
      const nada = co.sugerirDevolucion({ ...ingreso, importe: 1234 }, movs);
      const gasto = co.sugerirDevolucion({ ...ingreso, comercio: 'MERCADONA' }, movs);
      return { id: s?.gasto.id, personas: s?.personas, nada, gasto };
    }""")
    assert r == {"id": "cena", "personas": 4, "nada": None, "gasto": None}


def test_revisar_enlaza_bizum_con_cena(pagina):
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await (await import('/js/clasificador.js')).sembrarCategorias();
      const c = await import('/js/comercios.js');
      const m = (id, fecha, desc, con, imp, extra = {}) => { const k = c.normalizarComercio(desc, con); return { id, fecha, importe: imp, descripcion: desc, concepto: con, banco: 'ibercaja', seq: 0, comercio: k.clave, nombre: k.nombre, ...extra }; };
      await db.guardar('movimientos',
        m('cena', '2026-10-10', 'TABERNA EL PUERTO', 'TARJETA VISA', -6000, { categoria: 'restaurante', revisado: true }),
        m('biz', '2026-10-11', 'BIZUM ABONO LUIS GOMEZ CENA . ORDEN: LUIS GOMEZ', 'IBERCAJA PAY', 2000, { categoria: null }));
    }""")
    ir_a(pagina, "revisar")
    tarjeta = pagina.locator("#sugerencia-dev")
    expect(tarjeta).to_contain_text("Taberna")
    tarjeta.get_by_role("button", name="Sí, entre 3").click()
    expect(pagina.locator(".toast.visible")).to_contain_text("Enlazado")
    pagina.wait_for_timeout(300)
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const [g, b] = [await db.obtener('movimientos', 'cena'), await db.obtener('movimientos', 'biz')];
      return [g.compartido, b.reembolsa, b.categoria];
    }""")
    assert r == [{"personas": 3}, "cena", "restaurante"]
    # La cena aparece en «Te deben» con lo que falta (20 €).
    ir_a(pagina, "analisis/2026-10")
    expect(pagina.locator("#te-deben")).to_contain_text("20")


def test_movimiento_compartido(pagina):
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await (await import('/js/clasificador.js')).sembrarCategorias();
      await db.guardar('movimientos', { id: 'g1', fecha: '2026-10-10', importe: -9000, descripcion: 'TABERNA', concepto: 'TARJETA VISA', comercio: 'TABERNA', nombre: 'Taberna', categoria: 'restaurante', revisado: true, banco: 'ibercaja', seq: 0 });
    }""")
    ir_a(pagina, "movimiento/g1")
    pagina.get_by_role("switch", name="Gasto compartido").check()
    expect(pagina.locator("#personas")).to_have_text("2 personas")
    pagina.get_by_role("button", name="Una persona más").click()
    expect(pagina.locator("#personas")).to_have_text("3 personas")
    expect(pagina.locator("#mi-parte")).to_contain_text("30")
    expect(pagina.locator("#te-deben")).to_contain_text("60")
    r = pagina.evaluate("async () => (await (await import('/js/db.js')).obtener('movimientos', 'g1')).compartido")
    assert r == {"personas": 3}
