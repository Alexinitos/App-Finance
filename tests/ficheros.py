"""Extractos de prueba INVENTADOS (nunca datos reales).

ibercaja_raw() imita el XML exacto que genera Ibercaja: prefijo x:, celdas sin
atributo r, todo como texto (t="str"), rutas absolutas en las relaciones y BOM.
ibercaja_excel() imita el mismo extracto abierto y guardado en Excel (cadenas
compartidas, importes numéricos y fechas como número de serie).
"""
import datetime as dt
import io
import zipfile
from xml.sax.saxutils import escape

# Más reciente primero, como el banco. Saldo coherente: saldo = anterior + importe.
MOVS = [
    ("30/10/2026", "TARJETA VISA", "SUPERMERCADO EJEMPLO 12", "-20,63", "1979,37"),
    ("30/10/2026", "TARJETA VISA", "SUPERMERCADO EJEMPLO 12", "-20,63", "2000,00"),
    ("29/10/2026", "NOMINA", "EMPRESA FICTICIA SA", "1500,00", "2020,63"),
    ("28/10/2026", "RECIBO", "TELEFONIA INVENTADA", "-23,99", "520,63"),
    ("27/10/2026", "IBERCAJA PAY", "BIZUM ENVIADO", "-1.000,00", "544,62"),
]


def _c(v, t="str"):
    return f'<x:c s="1" t="{t}"><x:v>{escape(str(v))}</x:v></x:c>'


def ibercaja_raw():
    filas = ['<x:row r="1" ht="120" customHeight="1" />',
             '<x:row r="3"><x:c s="2" t="str"><x:v>Consulta Movimientos de la Cuenta:</x:v></x:c>'
             '<x:c r="G3" s="5" t="str"><x:v>0000****0000</x:v></x:c></x:row>',
             '<x:row r="7">' + "".join(_c(h) for h in ["Nº Orden", "Fecha Operacion", "Fecha Valor", "Concepto",
                                                        "Descripción", "Referencia", "Importe", "Saldo"]) + "</x:row>"]
    for i, (f, con, des, imp, sal) in enumerate(MOVS, start=1):
        filas.append(f'<x:row r="{7 + i}">' + _c(i, "n") + _c(f) + _c(f) + _c(con) + _c(des) + _c("0")
                     + _c(imp) + _c(sal) + "</x:row>")
    ns = 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
    hoja = f'<?xml version="1.0" encoding="utf-8"?><x:worksheet {ns}><x:sheetData>{"".join(filas)}</x:sheetData></x:worksheet>'
    libro = (f'<?xml version="1.0" encoding="utf-8"?><x:workbook {ns}><x:sheets><x:sheet name="Movimientos de cuenta" '
             'sheetId="1" r:id="R1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" />'
             '</x:sheets></x:workbook>')
    rels = ('﻿<?xml version="1.0" encoding="utf-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
            'Target="/xl/worksheets/sheet1.xml" Id="R1" /></Relationships>')
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("xl/workbook.xml", libro)
        z.writestr("xl/worksheets/sheet1.xml", hoja)
        z.writestr(zipfile.ZipInfo("_rels/.rels"), "<Relationships/>")  # guardado sin comprimir
        z.writestr("xl/_rels/workbook.xml.rels", rels.encode("utf-8"))
    return buf.getvalue()


def ibercaja_excel():
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws["A3"] = "Consulta Movimientos de la Cuenta:"
    ws.append([])
    for _ in range(3):
        ws.append([])
    ws.cell(7, 1, "Nº Orden")
    for j, h in enumerate(["Fecha Operacion", "Fecha Valor", "Concepto", "Descripción", "Referencia", "Importe", "Saldo"], 2):
        ws.cell(7, j, h)
    for i, (f, con, des, imp, sal) in enumerate(MOVS, start=1):
        d = dt.datetime.strptime(f, "%d/%m/%Y")
        num = lambda s: float(s.replace(".", "").replace(",", "."))
        for j, v in enumerate([i, d, d, con, des, "0", num(imp), num(sal)], 1):
            ws.cell(7 + i, j, v)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
