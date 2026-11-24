# Plan v2.9 · Tu año

Backlog pendiente al empezar (25-11-2026): solo quedaban tickets de prioridad baja. Entran en la v2.9 los que no necesitan una decisión tuya ni un servidor:

| Ticket | Qué | Cómo |
|---|---|---|
| B-040 | Resumen del año | `resumenAno.js` (cálculo puro) y `pantallas/ano.js` en Análisis (`#/analisis/ano[/AAAA]`, acceso «Tu año» en la lista de análisis). Gasto, ingresos, lo que te quedó y tasa de ahorro; mes a mes; mes más caro y más tranquilo (solo meses cerrados, con dos como mínimo); en qué se fue por grupo y % en fijos; dónde más; frente al mismo periodo del año anterior solo si ese periodo tiene datos en los mismos meses. |
| B-039 | Inflación personal | Sección «Lo que ha subido» del resumen: cada cargo fijo de hoy frente al mismo cargo de hace un año (±45 días), ponderado por lo que pagas al año. Solo fijos con un año de historia; sin eso, se dice. **Sin IPC**: compararlo con el IPC necesitaría traer datos de fuera (cambia la regla de red). Queda como pregunta. |
| B-082 | Inicio configurable | `inicioConfig.js` y Ajustes › Inicio: mostrar u ocultar y ordenar Ritmo del mes, Esta semana, Próximos cargos (fijos de los próximos 7 días) y Patrimonio, y la píldora de salud. «Te quedan» siempre arriba y los pendientes abajo. Por defecto, como antes (las dos tarjetas nuevas ocultas). |
| B-041 | Tickets y facturas | Esquema 6: almacén `adjuntos` (índice `movimiento`). Fotos reducidas (lado ≤ 1.600 px, JPEG 0,82, sin metadatos) y PDF ≤ 5 MB, hasta 10 por movimiento. En el detalle del movimiento; ver, compartir y borrar con Deshacer; clip en la lista. Van en la copia cifrada (límite de copia 300 MB). Los de un apunte de Apple Pay siguen con el movimiento real al casarse. |

Fuera (necesitan algo de ti): B-016 (revisar agosto a octubre), B-032 (Natixis), B-037 (sincronización: servidor).
