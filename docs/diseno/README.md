# Diseño de referencia (copia del lienzo)

Copia de los tableros elegidos del lienzo «Finanzas: rediseño (2 opciones por pantalla)», para que Claude Code los pueda abrir sin acceso al lienzo. Datos inventados. No se publica (solo se publica `app/`).

- `*.html`: el tablero tal cual (abrir en el navegador o con Playwright). Los de motions se mueven en bucle: son la referencia de tiempos y curvas.
- `*.png`: captura del mismo tablero.

| Archivo | Qué es | Ticket |
|---|---|---|
| `salud_pantalla`, `_oscuro` | Pantalla `#/salud`, versión sencilla | B-148 |
| `salud_abierto`, `_oscuro` | «Qué pasaría si» desplegado | B-149 |
| `salud_alerta` | Alerta «Resiliencia baja» | B-148 |
| `salud_inicio_analisis`, `salud_analisis` | Accesos: píldora en Inicio y tarjeta en Análisis | B-148 |
| `salud_simulador` | Hoja del simulador | B-149 |
| `salud_deudas`, `salud_fijos_deuda` | Hoja «Tus deudas» y marca en Análisis › Fijos | B-148 |
| `salud_sin_datos` | Sin 3 meses cerrados | B-148 |
| `motions_estado` | Los 12 motions de la v2.4 y cómo están en la v2.6 | v2.8 |
| `motions_nuevos`, `_oscuro` | 11 motions nuevos (13–23), en bucle | v2.8 |
| `motions_coreografia` | Orden y tiempos al entrar en Inicio y en Salud | v2.8 |

Si el lienzo cambia, esta copia se vuelve a generar desde la conversación de diseño. Manda el lienzo.
