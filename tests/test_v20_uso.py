"""v2.0 · uso: sin zoom, lote, deslizar, notas, recientes, unir comercios, categoría, semana, bienvenida, ejemplo, problemas e IA."""
import re

from playwright.sync_api import expect

from conftest import ir_a
from test_v08 import SEMBRAR


def test_sin_zoom_y_campos_de_16px(pagina):
    meta = pagina.get_attribute('meta[name="viewport"]', "content")
    assert "user-scalable=no" in meta and "maximum-scale=1" in meta
    assert pagina.evaluate("getComputedStyle(document.documentElement).touchAction") == "manipulation"
    pagina.evaluate(SEMBRAR)
    for ruta in ("movimientos", "ajustes/copia", "biblioteca", "ideas"):
        ir_a(pagina, ruta)
        tam = pagina.evaluate("[...document.querySelectorAll('input:not([type=checkbox]), textarea, select')].filter(e => e.offsetWidth).map(e => parseFloat(getComputedStyle(e).fontSize))")
        assert tam and min(tam) >= 16, (ruta, tam)


def test_acciones_en_lote(pagina):
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "movimientos")
    pagina.get_by_role("button", name="Seleccionar").click()
    pagina.get_by_role("button", name=re.compile("^Seleccionar Cafe Luna")).first.click()
    pagina.get_by_role("button", name="Seleccionar Tienda Rara").click()
    expect(pagina.locator(".cuenta-sel")).to_have_text("2 seleccionados")
    pagina.get_by_role("button", name="Categoría", exact=True).click()
    pagina.get_by_role("dialog").get_by_role("button", name="Otros", exact=True).last.click()
    expect(pagina.locator(".toast.visible")).to_contain_text("2 movimientos en Otros")
    n = pagina.evaluate("async () => (await (await import('/js/db.js')).todos('movimientos')).filter(m => m.categoria === 'otros').length")
    assert n == 2
    pagina.locator(".toast.visible").get_by_role("button", name="Deshacer").click()
    pagina.wait_for_timeout(300)
    n = pagina.evaluate("async () => (await (await import('/js/db.js')).todos('movimientos')).filter(m => m.categoria === 'otros').length")
    assert n == 0


DESLIZAR = """async (dx) => {
  const el = document.querySelector('.movimiento');
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + 40;
  const ev = (t, cx) => el.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', clientX: cx, clientY: y, bubbles: true }));
  ev('pointerdown', x);
  for (let i = 1; i <= 10; i++) ev('pointermove', x + dx * i / 10);
  ev('pointerup', x + dx);
}"""


def test_deslizar_en_revisar(pagina):
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "revisar")
    expect(pagina.locator(".comercio")).to_have_text("Cafe Luna")
    pagina.evaluate(DESLIZAR, -250)  # izquierda: saltar
    expect(pagina.locator(".comercio")).to_have_text("Bizum · Ana Perez")
    pagina.evaluate(DESLIZAR, 60)  # poco: vuelve a su sitio
    expect(pagina.locator(".comercio")).to_have_text("Bizum · Ana Perez")
    pagina.get_by_role("button", name="Otra categoría").click()
    pagina.get_by_role("dialog").get_by_role("button", name="Restaurantes").first.click()
    pagina.evaluate(DESLIZAR, 250)  # derecha: confirmar
    expect(pagina.locator(".comercio")).to_have_text("Tienda Rara")
    expect(pagina.locator(".toast.visible")).to_contain_text("2 movimientos en Restaurantes")


def test_notas_y_busqueda(pagina):
    pagina.evaluate(SEMBRAR)
    ir_a(pagina, "movimiento/b1")
    nota = pagina.get_by_label("Nota del movimiento")
    nota.fill("regalo de cumpleaños")
    nota.blur()
    expect(pagina.locator(".toast.visible")).to_contain_text("Nota guardada")
    ir_a(pagina, "movimientos")
    pagina.get_by_label("Buscar movimientos").fill("cumplea")
    expect(pagina.locator(".grupos .fila")).to_have_count(1)
    expect(pagina.locator(".grupos .fila .sub")).to_contain_text("regalo de cumpleaños")


def test_recientes_en_el_selector(pagina):
    pagina.evaluate(SEMBRAR)
    pagina.evaluate("""async () => { const db = await import('/js/db.js'); const m = await db.obtener('movimientos', 'b1'); await db.guardar('movimientos', { ...m, categoria: 'gimnasio', revisado: true }); }""")
    ir_a(pagina, "revisar")
    pagina.get_by_role("button", name="Otra categoría").click()
    expect(pagina.locator(".rejilla.recientes .op-cat").first).to_contain_text("Gimnasio")


def test_unir_comercios(pagina):
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await (await import('/js/clasificador.js')).sembrarCategorias();
      const c = await import('/js/comercios.js');
      const ms = [['l1', 'LIDL MURCIA THADER'], ['l2', 'LIDL RIBARROJA DEL'], ['l3', 'LIDL MURCIA THADER']].map(([id, d]) => {
        const k = c.normalizarComercio(d, 'TARJETA VISA'); return { id, fecha: '2026-10-10', importe: -1000, descripcion: d, concepto: 'TARJETA VISA', comercio: k.clave, nombre: k.nombre, categoria: 'supermercado', revisado: true };
      });
      await db.guardar('movimientos', ...ms);
    }""")
    ir_a(pagina, "biblioteca")
    pagina.get_by_text("1 posibles duplicados").click()
    pagina.get_by_role("button", name="Unir como Lidl").click()
    expect(pagina.locator(".toast.visible")).to_contain_text("Lidl: 3 movimientos unidos")
    r = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const cl = await import('/js/clasificador.js');
      const [n] = await cl.categorizarNuevos([{ id: 'n', fecha: '2026-10-20', importe: -900, descripcion: 'LIDL RIBARROJA DEL', concepto: 'TARJETA VISA' }]);
      return [[...new Set((await db.todos('movimientos')).map(m => m.comercio + '|' + m.nombre))], n.comercio, n.nombre];
    }""")
    assert r == [["LIDL|Lidl"], "LIDL", "Lidl"]


def test_detalle_de_categoria(pagina):
    pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      await (await import('/js/clasificador.js')).sembrarCategorias();
      const hoy = new Date().toISOString().slice(0, 7);
      await db.guardar('movimientos', { id: 'r1', fecha: hoy + '-02', importe: -3000, categoria: 'restaurante', nombre: 'Casa Pepe', revisado: true },
        { id: 'r2', fecha: hoy + '-03', importe: -2000, categoria: 'restaurante', nombre: 'Sushi', revisado: true });
      await db.guardar('presupuestos', { id: 'restaurante', importe: 10000 });
    }""")
    ir_a(pagina, "presupuesto")
    pagina.get_by_role("link", name="Ver Restaurantes").click()
    expect(pagina.locator("#gasto-cat")).to_have_text("50 €")
    expect(pagina.get_by_text("2 movimientos este mes")).to_be_visible()
    expect(pagina.locator(".grupos .fila, .lista .fila")).to_have_count(2)


def test_resumen_semanal(pagina):
    r = pagina.evaluate("""async () => {
      const a = await import('/js/analisis.js');
      const tipos = new Map([['bar', 'gasto'], ['supermercado', 'gasto']]);
      const movs = [];
      // 4 semanas anteriores con 70 € de bar; esta semana (26 oct–1 nov) 140 € de bar y 30 € de súper.
      for (const l of ['2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19']) movs.push({ fecha: l, importe: -7000, categoria: 'bar', comercio: 'BAR X', nombre: 'Bar X' });
      movs.push({ fecha: '2026-10-27', importe: -14000, categoria: 'bar', comercio: 'BAR X', nombre: 'Bar X' }, { fecha: '2026-10-29', importe: -3000, categoria: 'supermercado', comercio: 'MERCADONA', nombre: 'Mercadona' });
      const r = a.resumenSemana(movs, tipos, '2026-10-26', 31000);
      const vacia = a.resumenSemana(movs, tipos, '2026-08-03', 31000);
      return [r.total, r.media, r.pct, r.sube.id, r.top[0].comercio, r.diasDentro, vacia.vacia, a.ultimoLunes('2026-11-01'), a.ultimoLunes('2026-11-03'), a.rachaSemanas(movs, tipos, '2026-10-19', 31000)];
    }""")
    # Presupuesto diario ≈ 10 €: el martes (140 €) y el jueves (30 €) lo superan → 5 de 7.
    assert r == [17000, 7000, 143, "bar", "BAR X", 5, True, "2026-10-26", "2026-10-26", 4]


def test_bienvenida_y_datos_de_ejemplo(pagina):
    expect(pagina.get_by_role("heading", name="Tus datos se quedan aquí")).to_be_visible()
    pagina.get_by_role("button", name="Probar con datos de ejemplo").click()
    pagina.locator('body[data-ruta="#/inicio"]').wait_for(state="attached")
    expect(pagina.get_by_text("Estás viendo datos de ejemplo")).to_be_visible()
    n = pagina.evaluate("async () => (await (await import('/js/db.js')).todos('movimientos')).length")
    assert n > 100
    pagina.get_by_role("button", name="Borrar y empezar").click()
    pagina.wait_for_timeout(300)
    assert pagina.evaluate("async () => (await (await import('/js/db.js')).todos('movimientos')).length") == 0


def test_reportar_problema(pagina):
    ir_a(pagina, "ideas/problema")
    pagina.get_by_label("Describe el problema").fill("La gráfica no carga en Análisis")
    pagina.get_by_role("button", name="Reportar").click()
    expect(pagina.locator(".idea .sub")).to_contain_text("Problema")
    i = pagina.evaluate("async () => (await (await import('/js/db.js')).todos('ideas'))[0]")
    assert i["tipo"] == "problema" and i["version"] and i["dispositivo"]


def test_ia_prompt_anonimo_y_respuesta(pagina):
    r = pagina.evaluate("""async () => {
      const ia = await import('/js/ia.js');
      const cats = (await import('/js/categorias.js')).CATALOGO;
      const movs = [
        { fecha: '2026-10-05', importe: -5000, categoria: 'restaurante', descripcion: 'BIZUM CARGO ANA PEREZ . BENEF: ANA PEREZ' },
        { fecha: '2026-10-28', importe: 200000, categoria: 'sueldo', descripcion: 'EMPRESA SL NOMINA 00099998888777' },
      ];
      const p = ia.generarPrompt({ pregunta: 'ahorrar', movs, cats, presupuestos: [], recurrentes: [{ id: 'VODAFONE|123', nombre: 'Vodafone 0052828000', importe: -795, periodo: 'mensual' }, { id: 'BIZUM ENVIADO|ANA', nombre: 'Bizum · Ana Perez', importe: -1000, periodo: 'mensual' }], mes: '2026-10' });
      const resp = 'Aquí tienes mi análisis...\\n```json\\n{"tipo":"finanzas-ia","v":1,"presupuestos":{"restaurante":80,"inventada":5,"sueldo":9},"consejos":["Cocina en casa dos días más","x"]}\\n```\\nSuerte.';
      const leido = ia.leerRespuesta(resp, cats);
      let error = null; try { ia.leerRespuesta('sin bloque', cats); } catch (e) { error = e.message; }
      return [p, leido, error];
    }""")
    prompt, leido, error = r
    assert "Ana" not in prompt and "PEREZ" not in prompt and "2026-10" not in prompt and "00099998888777" not in prompt
    assert "restaurante · Restaurantes: 0 / 0 / 50" in prompt and "Vodafone" in prompt
    assert leido == {"presupuestos": [{"id": "restaurante", "importe": 8000}], "consejos": ["Cocina en casa dos días más"]}
    assert error == 'No encuentro el bloque "finanzas-ia" en la respuesta'
