"""B-073: presupuesto de rendimiento. 3 años de datos simulados (≈ 6.600 movimientos) con la CPU 4 veces más lenta.
Mediana de 3 rondas. Presupuestos: arranque hasta ver Inicio y pantallas pesadas (Análisis; Ajustes › Aprendizaje, que mide el acierto hacia atrás; Salud financiera)."""
import statistics
import time

import pytest

ARRANQUE_MS = 400   # presupuesto de la app de Fitness
PESADA_MS = 500

GENERAR = """async (n) => {
  const db = await import('/js/db.js');
  await (await import('/js/clasificador.js')).sembrarCategorias();
  const coms = ['MERCADONA','LIDL','BOLT','BAR PEPE','CAFE LUNA','G20 SUPER JEAN','MAQUINAS VENDING','UBER','APPLE COM BILL','ZARA','RESTAURANTE X','ESTANCO Z'];
  const cats = ['supermercado','supermercado','taxis','bar',null,'supermercado','tiendas','taxis','apple','ropa','restaurante','tabaco'];
  const ms = []; const hoy = Date.now(); let saldo = 500000;
  for (let i = 0; i < n; i++) {
    const k = i % coms.length; const imp = i % 40 === 0 ? 210000 : -(100 + (i * 37) % 9000);
    saldo += imp; const f = new Date(hoy - Math.floor(i / 6) * 86400000).toISOString().slice(0, 10);
    ms.push({ id: 'p' + i, fecha: f, importe: imp, saldo, banco: 'ibercaja', seq: i, concepto: 'TARJETA VISA', descripcion: coms[k], comercio: coms[k], nombre: coms[k], categoria: imp > 0 ? 'sueldo' : cats[k], revisado: !!cats[k] || imp > 0 });
  }
  await db.guardar('movimientos', ...ms);
  await db.guardar('ajustes', { clave: 'bienvenidaVista', valor: true });
  await db.guardar('presupuestos', { id: 'supermercado', importe: 30000 }, { id: 'bar', importe: 8000 });
}"""


@pytest.mark.lento
def test_presupuesto_de_rendimiento(navegador, servidor):
    ctx = navegador.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    p = ctx.new_page()
    p.goto(servidor + "/index.html")
    p.wait_for_selector("#v")
    p.evaluate(GENERAR, 3 * 365 * 6)
    cdp = ctx.new_cdp_session(p)
    cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    arranques, pesadas, aprendizaje, salud, ano = [], [], [], [], []
    for _ in range(3):
        t = time.perf_counter()
        p.goto(servidor + "/index.html#/inicio")
        p.locator('body[data-ruta="#/inicio"]').wait_for(state="attached")
        arranques.append((time.perf_counter() - t) * 1000)
        t = time.perf_counter()
        p.goto(servidor + "/index.html#/analisis")
        p.locator('body[data-ruta="#/analisis"]').wait_for(state="attached")
        pesadas.append((time.perf_counter() - t) * 1000)
        t = time.perf_counter()
        p.goto(servidor + "/index.html#/ajustes/aprendizaje")
        p.locator('body[data-ruta="#/ajustes/aprendizaje"]').wait_for(state="attached")
        aprendizaje.append((time.perf_counter() - t) * 1000)
        t = time.perf_counter()
        p.goto(servidor + "/index.html#/salud")
        p.locator('body[data-ruta="#/salud"]').wait_for(state="attached")
        salud.append((time.perf_counter() - t) * 1000)
        t = time.perf_counter()
        p.goto(servidor + "/index.html#/analisis/ano")
        p.locator('body[data-ruta="#/analisis/ano"]').wait_for(state="attached")
        ano.append((time.perf_counter() - t) * 1000)
    a, b, c, d, e = statistics.median(arranques), statistics.median(pesadas), statistics.median(aprendizaje), statistics.median(salud), statistics.median(ano)
    print(f"\nArranque {a:.0f} ms (≤ {ARRANQUE_MS}) · Análisis {b:.0f} ms (≤ {PESADA_MS}) · Aprendizaje {c:.0f} ms (≤ {PESADA_MS}) · Salud {d:.0f} ms (≤ {PESADA_MS}) · Tu año {e:.0f} ms (≤ {PESADA_MS})")
    ctx.close()
    assert a <= ARRANQUE_MS and b <= PESADA_MS and c <= PESADA_MS and d <= PESADA_MS and e <= PESADA_MS
