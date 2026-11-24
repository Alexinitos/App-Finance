"""v2.4 · categorías en dos niveles, ingresos y ahorro en Presupuesto, dietas, cuenta de origen, mes de cuenta,
equilibrio, «llama la atención», Revisar con otra categoría y estilo pulido. Datos inventados."""
import pytest
from playwright.sync_api import expect

from conftest import ir_a

# Catálogo de la v2.3 (grupos en texto) con un nombre cambiado por el usuario y presupuestos por categoría.
ANTIGUO = """async () => {
  const db = await import('/js/db.js');
  for (const a of ['categorias', 'presupuestos', 'ajustes']) await db.vaciar(a);
  const v = (id, nombre, grupo, tipo) => ({ id, nombre, grupo, tipo, icono: 'M0 0', fondo: '#E3F5EA', tinta: '#1B7A36', orden: 0, oculta: false });
  await db.guardar('categorias', v('supermercado', 'Supermercado', 'Comida', 'gasto'), v('bar', 'Bar', 'Ocio', 'gasto'),
    v('restaurante', 'Comer fuera', 'Comida', 'gasto'), v('netflix', 'Netflix', 'Suscripciones', 'gasto'), v('sueldo', 'Sueldo', 'Ingresos', 'ingreso'),
    v('ahorros', 'Ahorros', 'Ahorro', 'ahorro'), v('traspaso', 'Traspaso entre cuentas', 'Ahorro', 'traspaso'), v('u-padel', 'Pádel', 'Personal', 'gasto'));
  await db.guardar('presupuestos', { id: 'supermercado', importe: 30000 }, { id: 'bar', importe: 6000 }, { id: 'netflix', importe: 1300 });
}"""


def test_migracion_a_grupos(pagina):
    """B-122: cada categoría pasa a su grupo, se renombra solo lo que no tocó el usuario, salen las nuevas y el presupuesto se suma por grupo."""
    ir_a(pagina, "ajustes")  # la app ya ha arrancado (y sembrado lo suyo)
    pagina.evaluate(ANTIGUO)
    r = pagina.evaluate("""async () => {
      const cl = await import('/js/clasificador.js');
      const db = await import('/js/db.js');
      await cl.migrarGrupos();
      await cl.migrarGrupos(); // idempotente
      const cats = await cl.categorias();
      const de = (id) => cats.find((c) => c.id === id);
      const pres = Object.fromEntries((await db.todos('presupuestos')).map((p) => [p.id, p.importe]));
      return { bar: [de('bar').grupo, de('bar').nombre, de('bar').grupoNombre], rest: de('restaurante').nombre, netflix: [de('netflix').grupo, de('netflix').nombre],
        padel: de('u-padel').grupo, traspaso: de('traspaso').grupo, nuevas: ['salud', 'formacion', 'seguros', 'regalos'].map((id) => !!de(id)),
        pres, color: de('bar').tinta, n: cats.length };
    }""")
    assert r["bar"] == ["comida", "Bares y cafés", "Comida"]
    assert r["rest"] == "Comer fuera"  # renombrada por el usuario: no se toca
    assert r["netflix"] == ["ocio", "Ocio digital"]
    assert r["padel"] == "personal" and r["traspaso"] == "fuera"
    assert r["nuevas"] == [True, True, True, True]
    assert r["pres"]["g:comida"] == 36000 and r["pres"]["g:ocio"] == 1300
    assert r["pres"]["supermercado"] == 30000  # lo anterior se conserva
    assert r["color"] == "var(--c-naranja-t)"  # el color lo da el grupo
    assert r["n"] == 12


def test_dietas_no_cuentan_y_se_unen_al_reembolso(pagina):
    """B-125: una dieta no es gasto tuyo; su reembolso no es ingreso; queda en camino hasta unirse."""
    r = pagina.evaluate("""async () => {
      const c = await import('/js/calculos.js');
      const tipos = new Map([['restaurante', 'gasto'], ['reembolsos', 'ingreso']]);
      const movs = [
        { id: 'd1', fecha: '2026-11-03', importe: -4250, categoria: 'restaurante', dieta: true },
        { id: 'd2', fecha: '2026-11-05', importe: -4250, categoria: 'restaurante', dieta: true },
        { id: 'g', fecha: '2026-11-05', importe: -1000, categoria: 'restaurante' },
      ];
      const antes = c.totales(movs, tipos, '2026-11-01', '2026-11-30');
      const pend = c.dietasPendientes(movs);
      movs.push({ id: 'r', fecha: '2026-11-20', importe: 8500, categoria: 'reembolsos', dietas: ['d1', 'd2'] });
      const despues = c.totales(movs, tipos, '2026-11-01', '2026-11-30');
      return [antes.gastos, pend.total, c.dietasPendientes(movs).total, despues.ingresos];
    }""")
    assert r == [1000, 8500, 0, 0]


def test_cuenta_de_origen_y_regla_por_tarjeta(pagina):
    """B-126/B-127: el mismo comercio en dos cuentas; la dieta se propone por la cuenta y una regla puede valer solo para una."""
    r = pagina.evaluate("""async () => {
      const k = await import('/js/categorizar.js');
      const m = (id, banco, extra = {}) => ({ id, fecha: '2026-10-0' + id.slice(-1), importe: -3000, descripcion: 'CASA LUCIO', concepto: 'TARJETA VISA', banco, comercio: 'CASA LUCIO', ...extra });
      const hechos = [m('a1', 'traderepublic', { categoria: 'restaurante', revisado: true, dieta: true }), m('a2', 'traderepublic', { categoria: 'restaurante', revisado: true, dieta: true }),
        m('b1', 'ibercaja', { categoria: 'restaurante', revisado: true }), m('b2', 'ibercaja', { categoria: 'restaurante', revisado: true })];
      const ctx = { reglas: [{ origen: 'usuario', clave: 'CASA LUCIO', categoria: 'comida-empresa', cuenta: 'traderepublic' }], ...k.memoriaDe(hechos) };
      const tr = k.aplicar(m('n1', 'traderepublic'), k.categorizar(m('n1', 'traderepublic'), ctx));
      const ib = k.aplicar(m('n2', 'ibercaja'), k.categorizar(m('n2', 'ibercaja'), ctx));
      return [tr.categoria, tr.dietaSugerida, ib.categoria, ib.dietaSugerida];
    }""")
    assert r == ["comida-empresa", True, "restaurante", False]


def test_mes_de_cuenta(pagina):
    """B-128: la nómina del 28 cuenta en el mes siguiente; «hacerlo siempre» lo aplica a las siguientes."""
    r = pagina.evaluate("""async () => {
      const c = await import('/js/calculos.js');
      const cl = await import('/js/clasificador.js');
      const tipos = new Map([['sueldo', 'ingreso']]);
      const nom = { id: 'n', fecha: '2026-11-28', importe: 185000, categoria: 'sueldo', mesCuenta: '2026-12' };
      const nov = c.totales([nom], tipos, '2026-11-01', '2026-11-30').ingresos;
      const dic = c.totales([nom], tipos, '2026-12-01', '2026-12-31').ingresos;
      const regla = [{ comercio: 'EMPRESA', desdeDia: 25 }];
      const a = cl.ajustarMes({ fecha: '2026-12-27', comercio: 'EMPRESA' }, regla).mesCuenta;
      const b = cl.ajustarMes({ fecha: '2026-12-10', comercio: 'EMPRESA' }, regla).mesCuenta;
      return [nov, dic, a, b, c.fechaCuenta({ fecha: '2026-12-02', mesCuenta: '2026-11' })];
    }""")
    assert r == [0, 185000, "2027-01", None, "2026-11-30"]


def test_equilibrio_y_llama_la_atencion(pagina):
    """B-129/B-135: equilibrio frente al presupuesto repartido; cuándo gastas solo con datos suficientes."""
    r = pagina.evaluate("""async () => {
      const p = await import('/js/perspectivas.js');
      const eq = p.equilibrio(160000, 124000, '2026-11-22');
      const sin = p.equilibrio(0, 124000, '2026-11-22');
      const tipos = new Map([['bar', 'gasto']]);
      const movs = [];
      for (let i = 0; i < 30; i++) { const d = new Date(Date.UTC(2026, 9, 2 + i)); const f = d.toISOString().slice(0, 10); const dow = (d.getUTCDay() + 6) % 7;
        movs.push({ id: 'x' + i, fecha: f, importe: dow >= 4 && dow <= 5 ? -5000 : -500, categoria: 'bar' }); }
      const cg = p.cuandoGastas(movs, tipos, '2026-11-22');
      const pocos = p.cuandoGastas(movs.slice(0, 5), tipos, '2026-11-22');
      const lla = p.llamaLaAtencion({ cuando: cg, cesta: null, comprometido: { puntuacion: 0.1 } });
      return [eq.esperado, eq.diferencia, sin, cg.top, cg.pct > 70, pocos, lla];
    }""")
    assert r[0] == 117333 and r[1] == 124000 - 117333
    assert r[2] is None
    assert r[3] == [4, 5] and r[4] is True
    assert r[5] is None  # sin datos suficientes no se inventa
    assert r[6] == ["cuando"]


SEMBRAR = """async () => {
  const db = await import('/js/db.js');
  await (await import('/js/clasificador.js')).sembrarCategorias();
  const hoy = new Date(); const f = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + String(hoy.getDate()).padStart(2, '0');
  await db.guardar('movimientos',
    { id: 'tr1', fecha: f, importe: -4250, descripcion: 'CASA LUCIO', concepto: 'TARJETA VISA', banco: 'traderepublic', comercio: 'CASA LUCIO', nombre: 'Casa Lucio', categoria: null, sugerencia: 'restaurante', confianza: 'media', seq: 0 },
    { id: 'n1', fecha: f, importe: 185000, descripcion: 'NOMINA', concepto: 'NOMINA', banco: 'ibercaja', categoria: 'sueldo', revisado: true, nombre: 'Nómina', seq: 1 });
  await db.guardar('presupuestos', { id: 'g:comida', importe: 30000 }, { id: 'g:ahorro', importe: 40000 });
  await db.guardar('ajustes', { clave: 'bienvenidaVista', valor: true });
}"""


def test_revisar_dieta_y_recordar_esta_tarjeta(pagina):
    """B-125/B-127 en Revisar: marcar dieta y recordar solo con esta tarjeta."""
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "revisar")
    expect(pagina.locator(".cuenta-chip")).to_have_text("Trade Republic")
    pagina.locator('.op-barra[data-id="restaurante"]').click()
    pagina.get_by_role("switch", name="Dietas empresa").check()
    pagina.get_by_role("group", name="Recordar").get_by_role("button", name="Esta tarjeta").click()
    pagina.get_by_role("button", name="Confirmar").click()
    expect(pagina.locator(".toast.visible")).to_contain_text("Restaurantes")
    pagina.wait_for_timeout(300)
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const m = await db.obtener('movimientos', 'tr1');
      return [m.dieta, m.categoria, (await db.todos('reglas')).map((x) => [x.id, x.cuenta])];
    }""")
    assert r == [True, "restaurante", [["u:CASA LUCIO@traderepublic", "traderepublic"]]]
    # En Presupuesto la dieta no cuenta y sale «Dietas en camino».
    ir_a(pagina, "presupuesto")
    expect(pagina.locator('.grupo-pres[data-grupo="comida"] .linea1 b')).to_have_text("300 € quedan")
    expect(pagina.locator("main")).to_contain_text("Dietas en camino")
    expect(pagina.locator("#flujo")).to_contain_text("1.850 €")
    assert not pagina.errores


def test_revisar_crear_subcategoria(pagina):
    """B-134: desde «Otra categoría» se crea una subcategoría nueva y se usa."""
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "revisar")
    pagina.get_by_role("button", name="Otra categoría").click()
    hoja = pagina.get_by_role("dialog", name="Otra categoría")
    hoja.get_by_label("Buscar categoría").fill("Comida con clientes")
    hoja.get_by_role("button", name="Crear «Comida con clientes»").click()
    nueva = pagina.get_by_role("dialog", name="Nueva subcategoría")
    nueva.get_by_role("button", name="Comida").click()
    nueva.get_by_role("button", name="Crear y usar").click()
    pagina.get_by_role("button", name="Confirmar").click()
    pagina.wait_for_timeout(300)
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const c = (await db.todos('categorias')).find((x) => x.nombre === 'Comida con clientes');
      return [c.grupo, c.tipo, (await db.obtener('movimientos', 'tr1')).categoria === c.id];
    }""")
    assert r == ["comida", "gasto", True]


def test_detalle_cuenta_en_otro_mes(pagina):
    """B-128 en el detalle: la nómina pasa a contar en el mes siguiente."""
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "movimiento/n1")
    sig = pagina.get_by_role("group", name="Mes en que cuenta").get_by_role("button").nth(2)
    nombre = sig.inner_text()
    sig.click()
    expect(pagina.locator("#cuenta-en")).to_have_text(f"Cuenta en {nombre.lower()}")
    assert not pagina.errores


def test_categorias_editar_y_borrar_con_destino(pagina):
    """B-124: renombrar una subcategoría y borrarla pasando sus movimientos a otra, con Deshacer."""
    pagina.evaluate(SEMBRAR)
    pagina.evaluate("""async () => (await import('/js/db.js')).guardar('movimientos',
      { id: 'b1', fecha: '2026-11-01', importe: -300, categoria: 'tabaco', revisado: true, nombre: 'Estanco', seq: 9 })""")
    ir_a(pagina, "categorias")
    pagina.locator('.grupo-cat[data-grupo="personal"] .cab-grupo').click()
    pagina.get_by_role("button", name="Tabaco", exact=True).click()
    hoja = pagina.get_by_role("dialog", name="Editar subcategoría")
    hoja.get_by_label("Nombre").fill("Estanco")
    hoja.get_by_role("button", name="Guardar").click()
    expect(pagina.get_by_role("button", name="Estanco", exact=True)).to_be_visible()
    pagina.get_by_role("button", name="Estanco", exact=True).click()
    pagina.get_by_role("dialog", name="Editar subcategoría").get_by_role("button", name="Borrar subcategoría").click()
    pagina.get_by_role("dialog", name="Elegir destino").get_by_role("button", name="Otros Otros").click()
    expect(pagina.locator(".toast.visible")).to_contain_text("Borrada")
    r = pagina.evaluate("""async () => { const db = await import('/js/db.js'); return [(await db.obtener('movimientos', 'b1')).categoria, !!(await db.obtener('categorias', 'tabaco'))]; }""")
    assert r == ["otros", False]


def test_apunte_de_apple_pay(pagina):
    """B-119: el enlace del atajo guarda el pago al momento y abre su detalle con la marca."""
    pagina.evaluate("async () => (await import('/js/clasificador.js')).sembrarCategorias()")
    base = pagina.url.split("#")[0]
    pagina.goto(base + "#/apunte?importe=12,50%20€&comercio=Mercadona&fecha=2026-11-21%2013:42")
    expect(pagina.locator(".marca.momento")).to_contain_text("esperando al banco")
    n = pagina.evaluate("async () => (await (await import('/js/db.js')).todos('movimientos')).filter((m) => m.provisional && m.importe === -1250).length")
    assert n == 1


@pytest.mark.parametrize("ancho", [320, 390, 1280])
@pytest.mark.parametrize("tema", ["light", "dark"])
def test_barrido_sin_desbordes(navegador, servidor, ancho, tema):
    """Lista de cierre: pantallas principales a 320, 390 y 1.280 px, en claro y oscuro, sin errores ni desbordes."""
    ctx = navegador.new_context(viewport={"width": ancho, "height": 844}, service_workers="block", color_scheme=tema)
    p = ctx.new_page()
    errores = []
    p.on("pageerror", lambda e: errores.append(str(e)))
    p.goto(servidor + "/index.html")
    p.evaluate("async () => { const e = await import('/js/ejemplo.js'); await e.cargarEjemplo(); const db = await import('/js/db.js'); await db.guardar('ajustes', { clave: 'bienvenidaVista', valor: true }); }")
    for ruta in ["inicio", "movimientos", "revisar", "analisis", "analisis/semana", "analisis/fijos", "presupuesto", "patrimonio", "ajustes", "categorias", "movimiento/ej0", "analisis/ano", "ajustes/inicio"]:
        ir_a(p, ruta)
        fuera = p.evaluate("""() => [...document.querySelectorAll('main *')].filter((e) => { const r = e.getBoundingClientRect();
          return r.width && r.right > innerWidth + 1 && !e.closest('.pildoras, .seg, .tira-dias, .chips'); }).map((e) => e.className).slice(0, 3)""")
        assert not fuera, (ruta, ancho, tema, fuera)
    assert not errores, errores
    ctx.close()
