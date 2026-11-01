"""v2.0 · datos: fusión de copias por fecha de cambio y lápidas, copias con esquema, cabeceras y service worker."""
import pathlib

APP = pathlib.Path(__file__).resolve().parent.parent / "app"


def test_fusion_gana_lo_mas_reciente_y_respeta_borrados(pagina, navegador, servidor):
    # Dispositivo A: dos movimientos; copia inicial que se lleva a B.
    copia_inicial = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const c = await import('/js/copia.js');
      await db.guardar('movimientos', { id: 'x', fecha: '2026-10-01', importe: -100, categoria: 'bar' }, { id: 'y', fecha: '2026-10-02', importe: -200, categoria: 'bar' });
      return (await c.crearCopia('clave123')).text();
    }""")
    ctx = navegador.new_context(service_workers="block")
    b = ctx.new_page()
    b.goto(servidor + "/index.html")
    b.evaluate("async (t) => (await import('/js/copia.js')).restaurarCopia(t, 'clave123', 'reemplazar')", copia_inicial)
    # B borra «y»; después A cambia «x».
    copia_b = b.evaluate("""async () => {
      const db = await import('/js/db.js');
      await db.borrar('movimientos', 'y');
      await new Promise(r => setTimeout(r, 20));
      return (await (await import('/js/copia.js')).crearCopia('clave123')).text();
    }""")
    pagina.wait_for_timeout(30)
    copia_a = pagina.evaluate("""async () => {
      const db = await import('/js/db.js');
      const x = await db.obtener('movimientos', 'x');
      await db.guardar('movimientos', { ...x, categoria: 'restaurante' });
      return (await (await import('/js/copia.js')).crearCopia('clave123')).text();
    }""")
    estado = "async () => { const db = await import('/js/db.js'); return (await db.todos('movimientos')).map(m => m.id + ':' + m.categoria).sort(); }"
    # Fusionar B en A: «y» se borra (lápida más reciente), «x» conserva el cambio de A.
    pagina.evaluate("async (t) => (await import('/js/copia.js')).restaurarCopia(t, 'clave123', 'fusionar')", copia_b)
    assert pagina.evaluate(estado) == ["x:restaurante"]
    # Fusionar A en B: «x» se actualiza y «y» no resucita.
    b.evaluate("async (t) => (await import('/js/copia.js')).restaurarCopia(t, 'clave123', 'fusionar')", copia_a)
    assert b.evaluate(estado) == ["x:restaurante"]
    ctx.close()


def test_copias_con_esquema(pagina):
    r = pagina.evaluate("""async () => {
      const c = await import('/js/copia.js');
      // Copia con el formato de la v0.7 (sin número de esquema).
      const vieja = await c.cifrar({ app: 'finanzas', version: '0.7.0', creada: '2026-10-31T10:00:00Z',
        datos: { movimientos: [{ id: 'v', fecha: '2026-10-01', importe: -500 }], ajustes: [{ clave: 'tema', valor: 'oscuro' }], raro: [1] } }, 'abc123');
      const ok = await c.restaurarCopia(vieja, 'abc123', 'reemplazar');
      const futura = await c.cifrar({ app: 'finanzas', version: '9.0.0', esquema: 99, creada: 'x', datos: {} }, 'abc123');
      let error = null;
      try { await c.restaurarCopia(futura, 'abc123', 'reemplazar'); } catch (e) { error = e.message; }
      let error2 = null;
      try { await c.restaurarCopia('{"tipo":"finanzas-copia","v":1}', 'abc123', 'reemplazar'); } catch (e) { error2 = e.message; }
      const db = await import('/js/db.js');
      return [ok.n, (await db.todos('movimientos')).length, error, error2];
    }""")
    assert r == [2, 1, "Esta copia es de una versión más nueva: actualiza la app", "No es una copia de esta app"]


def test_service_worker_con_cabeceras_reales_y_sin_conexion(navegador, servidor):
    ctx = navegador.new_context()
    p = ctx.new_page()
    respuesta = p.goto(servidor + "/index.html")
    assert "connect-src 'self'" in respuesta.headers["content-security-policy"]
    p.wait_for_selector("#v")
    p.evaluate("navigator.serviceWorker.ready")
    p.wait_for_timeout(800)
    assert p.evaluate("async () => (await caches.keys()).length") == 1
    ctx.set_offline(True)
    p.reload()
    p.wait_for_selector("#v")
    ctx.close()


def test_cabeceras_declaradas():
    h = (APP / "_headers").read_text()
    for c in ["Content-Security-Policy", "connect-src 'self'", "frame-ancestors 'none'", "X-Content-Type-Options: nosniff", "Referrer-Policy", "Permissions-Policy"]:
        assert c in h
