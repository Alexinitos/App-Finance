def ordenar(pagina, movs):
    return pagina.evaluate("""async (movs) => (await import('/js/saldos.js')).ordenarPorSaldo(movs)""", movs)


def m(fecha, importe, saldo):
    return {"fecha": fecha, "importe": importe, "saldo": saldo}


def test_reordena_dentro_del_dia(pagina):
    # El banco lista el 2 de octubre en orden incorrecto.
    r = ordenar(pagina, [m("2026-10-01", -100, 900), m("2026-10-02", -50, 800), m("2026-10-02", -50, 850),
                         m("2026-10-03", 200, 1000)])
    assert r["cuadra"] is True
    assert [x["saldo"] for x in r["movimientos"]] == [900, 850, 800, 1000]
    assert [x["seq"] for x in r["movimientos"]] == [0, 1, 2, 3]
    assert r["apertura"] == 1000 and r["cierre"] == 1000


def test_primer_dia_desordenado(pagina):
    r = ordenar(pagina, [m("2026-10-01", -30, 940), m("2026-10-01", -30, 970), m("2026-10-02", 60, 1000)])
    assert r["cuadra"] is True and r["apertura"] == 1000
    assert [x["saldo"] for x in r["movimientos"]] == [970, 940, 1000]


def test_detecta_dia_que_no_cuadra(pagina):
    r = ordenar(pagina, [m("2026-10-01", -100, 900), m("2026-10-02", -50, 700), m("2026-10-03", 100, 800)])
    assert r["cuadra"] is False and r["diasSinCuadrar"] == ["2026-10-02"]
