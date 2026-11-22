"""v0.5: copias cifradas, PIN, ocultar importes, reglas, cargos fijos, patrimonio, previsión, arrastre y ordenador."""
from playwright.sync_api import expect

from test_presupuesto import SEMBRAR, ir


def test_copia_ida_y_vuelta(pagina, navegador, servidor):
    pagina.evaluate(SEMBRAR)
    texto = pagina.evaluate("""async () => {
      const c = await import('/js/copia.js');
      const db = await import('/js/db.js');
      await db.guardar('ajustes', { clave: 'pin', valor: { sal: '00', largo: 4, huella: 'x' } });
      const f = await c.crearCopia('secreta123');
      return f.text();
    }""")
    assert '"finanzas-copia"' in texto and "Casa Pepe" not in texto  # cifrada
    # Otro dispositivo (contexto nuevo): contraseña mal, luego bien.
    ctx = navegador.new_context(service_workers="block")
    p2 = ctx.new_page()
    p2.goto(servidor + "/index.html")
    r = p2.evaluate("""async (t) => {
      const c = await import('/js/copia.js');
      const db = await import('/js/db.js');
      let error = null;
      try { await c.restaurarCopia(t, 'mal', 'reemplazar'); } catch (e) { error = e.message; }
      const ok = await c.restaurarCopia(t, 'secreta123', 'reemplazar');
      const ms = await db.todos('movimientos');
      return [error, ok.n > 0, ms.map(m => m.nombre).sort(), (await db.todos('presupuestos')).length, !!(await db.obtener('ajustes', 'pin'))];
    }""", texto)
    assert r == ["Contraseña incorrecta", True, ["Bizum · Ana", "Casa Pepe", "Mercadona"], 1, False]
    # Fusionar no duplica ni pisa.
    n = p2.evaluate("""async (t) => (await (await import('/js/copia.js')).restaurarCopia(t, 'secreta123', 'fusionar')).n""", texto)
    assert n == 0
    ctx.close()


def test_copia_desde_ajustes(pagina):
    pagina.evaluate(SEMBRAR)
    ir(pagina, "inicio")
    expect(pagina.get_by_text("Haz una copia")).to_be_visible()
    ir(pagina, "ajustes/copia")
    pagina.get_by_label("Contraseña de la copia", exact=True).fill("abc12345")
    pagina.get_by_label("Repite la contraseña").fill("abc12345")
    with pagina.expect_download() as d:
        pagina.get_by_role("button", name="Hacer copia").click()
    assert d.value.suggested_filename.startswith("copia-finanzas-")
    expect(pagina.get_by_text("Copia descargada")).to_be_visible()
    ir(pagina, "inicio")
    expect(pagina.get_by_text("Haz una copia")).to_have_count(0)


def test_pin_y_ocultar(pagina):
    pagina.evaluate(SEMBRAR)
    ir(pagina, "ajustes/seguridad")
    pagina.get_by_role("button", name="Activar").click()
    pagina.get_by_label("Nuevo PIN").fill("2468")
    pagina.get_by_label("Repite el PIN").fill("2468")
    pagina.get_by_role("button", name="Guardar PIN").click()
    expect(pagina.get_by_text("Activado", exact=True)).to_be_visible()
    pagina.reload()
    dialogo = pagina.get_by_role("dialog", name="Introduce tu PIN")
    expect(dialogo).to_be_visible()
    for t in "1111":
        pagina.get_by_role("button", name=t, exact=True).click()
    expect(pagina.get_by_text("PIN incorrecto")).to_be_visible()
    pagina.keyboard.type("2468")
    expect(dialogo).to_have_count(0)
    ir(pagina, "inicio")
    pagina.get_by_role("button", name="Ocultar importes").click()
    expect(pagina.locator("#disponible")).to_have_text("•••• €")
    pagina.reload()
    expect(dialogo).to_be_visible()
    pagina.keyboard.type("2468")
    expect(dialogo).to_have_count(0)
    expect(pagina.locator("#disponible")).to_have_text("•••• €")
    pagina.get_by_role("button", name="Mostrar importes").click()
    expect(pagina.locator("#disponible")).to_have_text("275 €")


MOTOR = """async ([m, reglas, hist]) => {
  const k = await import('/js/categorizar.js');
  const r = k.categorizar(m, { reglas, historial: k.historialDe(hist), titular: null });
  return [r.categoria, r.confianza, r.motivo];
}"""


def test_reglas_por_importe_y_preguntar(pagina):
    reglas = [
        {"clave": "BOLT", "categoria": "taxis", "origen": "usuario"},
        {"clave": "BOLT", "categoria": "viajes-transporte", "origen": "usuario", "importeMin": 5000, "importeMax": None},
        {"clave": "AMAZON", "categoria": "otros", "origen": "usuario", "preguntar": True},
    ]
    hist = [{"comercio": "AMAZON", "categoria": "ropa", "revisado": True}]
    m = lambda d, imp: {"descripcion": d, "concepto": "TARJETA VISA", "importe": imp}
    assert pagina.evaluate(MOTOR, [m("BOLT.EU123456", -1200), reglas, hist]) == ["taxis", "alta", "regla"]
    assert pagina.evaluate(MOTOR, [m("BOLT.EU123456", -6500), reglas, hist]) == ["viajes-transporte", "alta", "regla"]
    assert pagina.evaluate(MOTOR, [m("AMAZON", -3000), reglas, hist]) == ["ropa", "media", "preguntar"]


DETECTAR = """async (movs) => (await import('/js/recurrentes.js')).detectar(movs).map(r => [r.id, r.periodo, r.importe, r.proxima, r.subida])"""


def test_detecta_cargos_fijos(pagina):
    movs = []
    for i, (f, imp) in enumerate([("2026-08-05", -2399), ("2026-09-05", -2399), ("2026-10-06", -2499)]):
        movs.append({"id": f"b{i}", "fecha": f, "importe": imp, "comercio": "BOUYGUES TELECOM", "concepto": "RECIBO", "descripcion": "BOUYGUES TELECOM 009999860000000000967235", "nombre": "Bouygues"})
    for i, f in enumerate(["2026-08-20", "2026-09-19", "2026-10-21"]):  # otra línea del mismo proveedor
        movs.append({"id": f"c{i}", "fecha": f, "importe": -1599, "comercio": "BOUYGUES TELECOM", "concepto": "RECIBO", "descripcion": "BOUYGUES TELECOM 009999860000000000813921", "nombre": "Bouygues"})
    for i, f in enumerate(["2026-08-01", "2026-09-01", "2026-10-01"]):
        movs.append({"id": f"p{i}", "fecha": f, "importe": -110000, "comercio": "TRANSFERENCIA ENVIADA", "concepto": "TRANSFERENCIA OTRA ENTIDAD", "descripcion": "PISO . BENEF: ANA CASERA", "nombre": "Transferencia · Ana"})
    for i, f in enumerate(["2026-08-03", "2026-08-30", "2026-10-15"]):  # bar: no es periódico
        movs.append({"id": f"x{i}", "fecha": f, "importe": -1200, "comercio": "BAR PEPE", "concepto": "TARJETA VISA", "descripcion": "BAR PEPE", "nombre": "Bar Pepe"})
    r = pagina.evaluate(DETECTAR, movs)
    assert r == [
        ["TRANSFERENCIA ENVIADA|ANA CASERA", "mensual", -110000, "2026-11-01", 0],
        ["BOUYGUES TELECOM|967235", "mensual", -2399, "2026-11-06", 100],  # subió 1 €
        ["BOUYGUES TELECOM|813921", "mensual", -1599, "2026-11-21", 0],
    ]


def test_cargos_fijos_en_pantalla_e_inicio(pagina):
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await (await import('/js/clasificador.js')).sembrarCategorias();
      const hoy = new Date(); const d = (n) => new Date(hoy - n * 86400000).toISOString().slice(0, 10);
      // Último cargo hace 27 días, cada 30: el próximo es dentro de 3 días.
      await db.guardar('movimientos', ...[87, 57, 27].map((n, i) => ({ id: 'v' + i, fecha: d(n), importe: -795, categoria: 'telefono',
        comercio: 'VODAFONE SERVICIOS', concepto: 'RECIBO TELEFONO', descripcion: 'VODAFONE SERVICIOS, 0052828000SDD000032278',
        nombre: 'Vodafone Servicios', revisado: true, banco: 'ibercaja', saldo: 100000 - 795 * i, seq: i })));
    }""")
    ir(pagina, "analisis/fijos")
    pagina.get_by_role("button", name="Sí, Vodafone Servicios es fijo").click()
    expect(pagina.locator(".fila.fijo")).to_have_count(1)
    expect(pagina.locator(".fila.fijo .imp")).to_have_text("7,95 €")
    # v2.4: el próximo cargo y el total al mes, en Análisis › Fijos.
    expect(pagina.locator("#fijos-total")).to_have_text("8 €")
    expect(pagina.locator("main")).to_contain_text("Próximo")
    expect(pagina.locator("main")).to_contain_text("Vodafone Servicios")


def test_prevision(pagina):
    r = pagina.evaluate("""async () => {
      const p = await import('/js/patrimonio.js');
      const lista = [{ origen: 'banco', actual: 100000 }, { origen: 'manual', actual: 500000 }];
      const rec = [{ proxima: '2026-10-25', importe: -2000 }, { proxima: '2026-10-28', importe: -110000 }, { proxima: '2026-10-30', importe: 320000 }, { proxima: '2026-11-02', importe: -999 }];
      const x = p.prevision(lista, rec, '2026-10-26');
      return [x.actual, x.fin, x.pendientes.length];
    }""")
    assert r == [100000, 310000, 2]


def test_inusuales(pagina):
    movs = [{"id": f"m{i}", "fecha": f"2026-09-{10 + i:02d}", "importe": -1000, "categoria": "supermercado", "comercio": "MERCADONA"} for i in range(4)]
    movs.append({"id": "grande", "fecha": "2026-10-20", "importe": -9000, "categoria": "supermercado", "comercio": "MERCADONA"})
    r = pagina.evaluate("""async (movs) => (await import('/js/recurrentes.js')).inusuales(movs, '2026-10-31').map(a => [a.id, a.tipo, a.normal])""", movs)
    assert r == [["inusual:grande", "comercio", 1000]]


def test_patrimonio_cuentas_y_objetivo(pagina):
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await db.guardar('movimientos', { id: 'i1', fecha: '2026-09-30', importe: -100, saldo: 320000, banco: 'ibercaja', seq: 0 },
        { id: 'i2', fecha: '2026-10-30', importe: -100, saldo: 300000, banco: 'ibercaja', seq: 1 });
    }""")
    ir(pagina, "patrimonio")
    pagina.get_by_role("button", name="+ Añadir cuenta (Trade Republic, Natixis…)").click()
    pagina.get_by_role("button", name="Trade Republic · inversión").click()
    pagina.get_by_role("button", name="Añadir cuenta", exact=True).click()
    pagina.get_by_role("button", name="Actualizar saldo de Trade Republic · inversión").click()
    pagina.get_by_label("Saldo de Trade Republic · inversión", exact=True).fill("28.600")
    pagina.get_by_role("button", name="Guardar saldo").click()
    expect(pagina.locator("#total-patrimonio")).to_have_text("31.600 €")
    pagina.get_by_role("button", name="+ Nuevo objetivo").click()
    pagina.get_by_label("Nombre del objetivo").fill("Entrada de vivienda")
    pagina.get_by_label("Importe objetivo").fill("40000")
    pagina.get_by_role("button", name="Crear objetivo").click()
    expect(pagina.locator(".objetivo")).to_contain_text("72 %")  # solo cuenta la inversión: 28.600 / 40.000
    expect(pagina.locator(".objetivo")).to_contain_text("Faltan 11.400 €")
    assert not pagina.errores


def test_arrastre(pagina):
    r = pagina.evaluate("""async () => {
      const c = await import('/js/calculos.js');
      const movs = [{ fecha: '2026-09-10', importe: -6000, categoria: 'restaurante' }, { fecha: '2026-10-02', importe: -1000, categoria: 'restaurante' }];
      const tipos = new Map([['restaurante', 'gasto']]);
      const { efectivo, arrastrado } = c.presupuestoEfectivo(new Map([['restaurante', 10000]]), movs, tipos, '2026-10', true);
      const sin = c.presupuestoEfectivo(new Map([['restaurante', 10000]]), movs, tipos, '2026-10', false).efectivo;
      return [efectivo.get('restaurante'), arrastrado.get('restaurante'), sin.get('restaurante')];
    }""")
    assert r == [14000, 4000, 10000]


def test_ordenador_barra_lateral(navegador, servidor):
    ctx = navegador.new_context(viewport={"width": 1280, "height": 800}, service_workers="block")
    p = ctx.new_page()
    p.goto(servidor + "/index.html#/inicio")
    p.wait_for_selector("#v")
    caja = p.locator(".barra").bounding_box()
    assert caja["x"] == 0 and caja["width"] == 220 and caja["height"] >= 780
    assert p.locator("main").bounding_box()["x"] >= 220
    ctx.close()
