# Revisión de rendimiento y funcionamiento — v0.6.0 (31-10-2026)

## Rendimiento (Chromium, 390×844, datos sintéticos)

| Medida | 2.000 movimientos | 10.000 movimientos (≈ 5 años) |
|---|---|---|
| Arranque hasta ver Inicio | 0,26 s | 0,83 s → **0,35 s** tras el arreglo |
| Movimientos / Presupuesto / Patrimonio | < 0,1 s | < 0,1 s |
| Análisis | 0,10 s | 0,34 s |
| Revisar | 0,08 s | 0,19 s |
| Búsqueda en Movimientos | 0,21 s | 0,32 s |
| Recategorizar todos los pendientes | 32 ms | 264–345 ms |
| Detectar cargos fijos y gastos inusuales | 12 ms | 81 ms |

Arreglos hechos en la revisión:
- El arranque recategorizaba todos los pendientes cada vez (≈ 0,3 s con 10.000). Ahora solo lo hace al cambiar de versión; las reglas nuevas ya recategorizan al crearse.
- La búsqueda filtraba en cada tecla; ahora espera 120 ms tras la última.

## Funcionamiento

- 41 pruebas automáticas en verde (+2 locales con el extracto y el Excel reales).
- Barrido de las 14 pantallas a 390 px y 1.280 px con datos reales: sin errores de JavaScript, sin desbordamiento horizontal y todos los controles con nombre accesible.
- Sin conexión: el service worker guarda los 38 ficheros de la v0.6.0; la app abre y navega con la red cortada.
- Copia de seguridad: ida y vuelta probada entre dos dispositivos (contraseña incorrecta rechazada; fusionar no duplica).

## Pendiente o a vigilar

- Con más de 500 movimientos en un filtro, la lista muestra los 500 más recientes (rendimiento); falta "cargar más".
- El PIN es una pantalla de privacidad: la base de datos del navegador no va cifrada.
- El aviso de Cloudflare en GitHub sigue en rojo aunque la publicación funciona; falta ver su registro.
- La medición de acierto de la categorización (B-016) espera a que se revisen los meses de agosto a octubre.

# Revisión v0.7.0 (31-10-2026)

- 47 pruebas automáticas en verde (+2 locales con datos reales).
- Rendimiento con 10.000 movimientos: arranque 0,38 s; Análisis 0,35 s; resto < 0,2 s; búsqueda 0,31 s.
- Hallazgo: la transición entre pantallas retrasaba Análisis hasta 0,8 s con muchos datos. Ahora solo se anima si la pantalla se prepara en menos de 100 ms, y no se anima con "reducir movimiento".
- Hallazgo: si se navegaba muy rápido, el navegador cancelaba la transición y quedaba un error en consola. Corregido.
- Barrido de 14 pantallas a 390 y 1.280 px, tema claro y oscuro: sin errores, sin desbordamiento, controles con nombre accesible.
- Sin conexión: 43 ficheros en caché (incluidos los iconos); la app abre con la red cortada.

# Revisión v0.8.0 (01-11-2026)

- 52 pruebas automáticas en verde (+2 locales con datos reales).
- Con tu extracto y tu Excel: 141 pendientes (antes 148) agrupados en 102 tarjetas de Revisar.
- Rendimiento con 10.000 movimientos: arranque 0,37 s; Revisar 0,09 s; Análisis 0,38 s.
- Hallazgo: con la biblioteca ampliada (622 marcas) la búsqueda de comercios recorría todas las entradas en cada movimiento. Ahora usa un índice por primera palabra.
- Barrido de 20 pantallas (incluidas Ideas, Biblioteca y las secciones de Ajustes) a 390 y 1.280 px: sin errores ni desbordamientos.
- Sin conexión: 45 ficheros en caché.

# Revisión v2.0.0 (01-11-2026) — revisión completa

- 68 pruebas automáticas en verde (+3 locales con el extracto y el Excel reales: 261 movimientos, todos los días cuadran, 120 asignados solos, un 46 %).
- Datos: copia de ida y vuelta; importación de una copia con el formato de la v0.7 (sin esquema); rechazo de una copia de esquema futuro y de ficheros que no son copias; fusión entre dos dispositivos (gana el cambio más reciente y un borrado no resucita).
- Rendimiento (3 años simulados, 6.570 movimientos, CPU×4, mediana de 3): arranque 294 ms (≤ 400) · Análisis 273 ms (≤ 500). Antes de esta revisión el arranque era de 1.046 ms: varias pantallas leían los mismos movimientos al pintar. Arreglo: caché de lecturas en `db.js`, invalidada en cada escritura (también al terminar la transacción).
- Barrido de 26 pantallas a 320, 390 y 1.280 px en tema oscuro: sin errores. Hallazgos corregidos: a 320 px Inicio y Movimientos se salían por los lados (cabecera con 3 botones); enlaces de categoría en Presupuesto y en el resumen semanal por debajo de 44 px.
- Hallazgo corregido: las barras de las gráficas heredaban el trazo negro de los iconos.
- Sin conexión con el service worker y las cabeceras reales de `_headers`: 51 ficheros en caché; la app abre con la red cortada.
- Pendiente: el aviso de versión nueva no tiene prueba automática (necesita dos despliegues); se verá al publicar la siguiente versión.

# Revisión v2.0.1 (01-11-2026) — corrección
- Problema reportado desde la app (v2.0.0, iPhone instalada): en Revisar, un grupo sumaba los cargos. Ahora muestra cada cargo con su fecha (hasta 6 y «y N más»). Prueba añadida.
- 68 pruebas en verde.

# Revisión v2.1.0 (01-11-2026) — aprendizaje y gastos compartidos
- 75 pruebas automáticas en verde (+8 nuevas en `test_v21.py`), y la de rendimiento.
- Con tu extracto y tu Excel (en local): 125 de 261 asignados solos (antes 120). Los 5 nuevos son Lidl → Supermercado. Ningún movimiento cambia de categoría respecto a la v2.0.1.
- Hallazgo corregido: la primera mezcla de fuentes hacía una media, y dos fuentes que coincidían bajaban la probabilidad (Supermercado G20 quedaba en 83 % y dejaba de asignarse). Ahora la probabilidad de fallo es el producto de los fallos de cada fuente: si coinciden, refuerzan; si discrepan, queda en duda.
- Hallazgo corregido: una entrada muy corta de tu biblioteca («LE») encajaba con cualquier comercio que empezara por «LE». Las coincidencias parciales con claves de menos de 5 letras ya no bastan para asignar.
- Hallazgo corregido: con 7 o más personas casi cualquier Bizum «encajaba» con un gasto. La tolerancia se estrecha cuantas más personas.
- Rendimiento con 10.000 movimientos y CPU×4: arranque 230–360 ms (≤ 400) · Análisis 150 ms (≤ 500) · Revisar 40 ms · recategorizar con el modelo 198 ms.
- Barrido de 27 pantallas (nueva: Ajustes › Aprendizaje) a 320, 390 y 1.280 px, claro y oscuro: sin errores ni desbordes.
- Sin conexión: 53 ficheros en caché (`finanzas-v2.1.0`); la app abre con la red cortada.
- Pendiente: el acierto real del modelo se verá en Ajustes › Aprendizaje cuando haya 30 movimientos confirmados.
