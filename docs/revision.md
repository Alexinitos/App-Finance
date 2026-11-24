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

# Revisión v2.2.0 (02-11-2026) — rediseño, Trade Republic e inversiones, análisis para decidir
- 22 tickets. 94 pruebas automáticas en verde (+19 nuevas en `test_v22_datos.py` y `test_v22_uso.py`) y la de rendimiento.
- Rediseño según el lienzo «Elegido»: claro con los colores de A, oscuro con los de B, letra incluida (28 KB). Inicio, Movimientos, Revisar (con Separar), Presupuesto, Análisis y Patrimonio nuevos.
- Trade Republic, con tu fichero real (solo en local): 412 movimientos, 101 operaciones en 5 activos, saldo calculado 11.113,96 €. Se asignan solos 227 (55 %) gracias al código de comercio de la tarjeta (MCC), y 131 más llevan propuesta. Reimportar no duplica; deshacer borra también las operaciones.
- Ibercaja sin cambios: 125 de 261 asignados solos, como en la v2.1.
- Precios: el Worker de `/api/precios` solo recibe ISIN o símbolos. Probado con una fuente simulada (validación, elección de cotización en euros, histórico); la fuente real se comprueba tras publicar. Sin conexión, la app usa lo guardado o el precio de la última compra, y lo dice.
- Hallazgo corregido: con transiciones entre pantallas, una versión vieja de la pantalla podía colocarse encima de la nueva (se veía al llegar los precios). Ahora solo se coloca la última.
- Hallazgo corregido: la batería de acciones en lote de Movimientos se veía vacía (el CSS anulaba `hidden`).
- Hallazgo corregido: el día 2 del mes la previsión de fin de mes salía disparatada (13.780 €) por extrapolar el alquiler. Ahora la previsión aparece a partir del día 7; antes se muestra lo gastado y tu media.
- Hallazgo corregido: sin presupuesto, «cuánto puedes gastar al día» usaba ingresos sueltos (intereses). Ahora solo se calcula con nómina o un ingreso fijo.
- Rendimiento con 10.000 movimientos y CPU×4: arranque 310 ms (≤ 400) · Análisis 150 ms (≤ 500) · Revisar 90 ms.
- Barrido de 29 pantallas a 320, 390 y 1.280 px, claro y oscuro, también con datos de Trade Republic: sin errores ni desbordes (corregido un desborde de las baldosas de Análisis a 320 px).
- Sin conexión: 60 ficheros en caché (`finanzas-v2.2.0`), incluida la letra.
- Publicación pendiente: Workers Builds falla desde el último commit de la v2.1 (33157ea, que solo cambiaba CLAUDE.md), incluso sin el Worker de precios. `main` tiene la v2.2 pero la web sigue en la v2.1.0. El Worker queda en `worker/`, desactivado, hasta ver el registro del build. Sin precios, la cartera se valora con el precio de la última compra y lo indica.

# Revisión v2.2.1 (21-11-2026) — precios de la cartera en la web
- B-109: Worker de `/api/precios` activado (`"main": "worker/index.js"` y `"binding": "ASSETS"` en `wrangler.jsonc`). `wrangler deploy --dry-run` lo valida y `wrangler dev` sirve los ficheros con las cabeceras de `_headers` y atiende `/api/precios`. B-080 descartado (usuario).
- 97 pruebas en verde (+2 en `test_v221.py`: configuración y enrutado del Worker), incluida la de rendimiento: arranque 346 ms (≤ 400) · Análisis 435 ms (≤ 500).
- Barrido de 16 pantallas con datos de ejemplo a 320, 390 y 1.280 px, claro y oscuro: sin errores ni desbordes.
- Sin conexión: prueba del service worker con las cabeceras reales en verde (`finanzas-v2.2.1`).
- Hallazgo: «Workers Builds» no bloqueaba la publicación. Cada push a `main` lanza 2 o 3 builds; uno sale bien (es el que publica) y los demás fallan, igual desde la v0.7. La web ya servía la v2.2.0. El aviso rojo sale del build sobrante; falta su registro para quitarlo.

# Revisión v2.3.0 (21-11-2026) — más automática
- Hechos: B-110, B-111, B-112, B-113, B-114, B-116, B-120. B-119 a medias (datos y casado; la pantalla espera a diseño). B-115 descartado: ya lo hacía Revisar. Pendientes de diseño: B-117, B-118, B-121.
- 102 pruebas automáticas en verde (+7 en `test_v23.py`) y la de rendimiento, que ahora mide también Ajustes › Aprendizaje.
- Precios (B-110): IE00B4L5Y983 (MSCI World) fallaba porque la búsqueda solo daba Londres en dólares. Ahora se prueba el mismo símbolo en Ámsterdam, Xetra y Milán y, al final, Stuttgart. Comprobado contra la fuente real con 6 activos públicos: todos con precio en euros.
- Categorización: con 392 movimientos inventados, lo asignado solo pasa del 80,1 % al 93,4 % con el mismo acierto (100 %). Las fuentes nuevas aportan: importe fijo 44 de 44, por persona 6 de 6. Tu cifra real aparece en Ajustes › Aprendizaje.
- Hallazgo corregido: la primera versión de la medición tardaba 5,7 s con 10.000 movimientos. Ahora mide los 500 confirmados más recientes y reentrena el modelo cada 10 %: 70 ms (unos 250 ms con CPU×4).
- Hallazgo corregido: con varios ficheros, el error de un fichero no reconocido decía de cuál era, pero cambiaba el texto del caso de un solo fichero. Ahora solo lo dice cuando hay varios.
- Simplificación (B-120): fechas y mediana en un solo sitio (antes en 5 y 2 módulos); fuera `leerXlsx` y `evaluar`, sin uso.
- Rendimiento con 6.570 movimientos y CPU×4 (mediana de 3): arranque 324–333 ms (≤ 400) · Análisis 416–437 ms (≤ 500) · Aprendizaje 230–285 ms (≤ 500). En este contenedor hubo ejecuciones sueltas de hasta 554 ms por carga externa; repetidas, el mismo código vuelve a esas cifras.
- Barrido de 18 pantallas con datos de ejemplo a 320, 390 y 1.280 px, claro y oscuro: sin errores ni desbordes.
- Sin conexión: prueba del service worker con las cabeceras reales en verde (`finanzas-v2.3.0`, con `medir.js` y `apuntes.js`).

# Revisión v2.4.0 (22-11-2026) — más clara: categorías en dos niveles, ingresos y ahorro en Presupuesto, dietas y estilo pulido

- Pruebas: 118 en verde (+2 locales con datos reales) y la de rendimiento (`-m lento`) dentro del presupuesto.
  Nuevas en `test_v24.py`: migración a grupos (idempotente, sin pisar nombres del usuario, suma de presupuestos), dietas y su reembolso,
  cuenta de origen y regla solo para una tarjeta, mes de cuenta, equilibrio y «llama la atención», Revisar (dieta, «Esta tarjeta», crear subcategoría),
  Categorías (editar y borrar con destino y Deshacer), enlace de Apple Pay y barrido de 11 pantallas a 320, 390 y 1.280 px en claro y oscuro.
- Copia antigua: al abrir, `migrarGrupos()` pasa cada categoría a su grupo y suma los presupuestos por grupo; los registros anteriores se conservan.
- Pantallas cambiadas: Inicio, Movimientos, Revisar, detalle de movimiento, Presupuesto, Análisis (Mes · Semana · Fijos), Ajustes y Categorías.
  Fuera: Ideas y Preguntar a la IA (los datos siguen en la base y en las copias).
- Motions de la biblioteca del usuario (`motion.js`); con «Reducir movimiento» no hay desplazamientos.

Pendiente o a vigilar:
- Apple Pay en iPhone: el atajo abre el enlace en Safari, que guarda sus datos aparte de la app instalada en la pantalla de inicio.
  El pago provisional puede no verse en la app instalada; el real llega igual al importar. Hay que probarlo en un iPhone.
- B-117: falta el estado por banco en Importar (Inicio ya avisa).

# Revisión v2.5.0 (22-11-2026) — guiada
- Hechos: B-136 (Crea tu primer presupuesto), B-117 (estado de cada banco en Importar), B-137 (plan de salud financiera, espera aprobación), B-138 (plan de resumen del año, inflación personal e Inicio configurable) y B-139 (rendimiento). B-119 (Apple Pay) espera la prueba en el iPhone.
- 126 pruebas automáticas en verde (+9 en `test_v25.py`, entre ellas el barrido del asistente a 320, 390 y 1.280 px en claro y oscuro, con controles de al menos 36 px y áreas táctiles de 44) y la de rendimiento.
- Asistente: con historial (medias de 3 meses cerrados, fijos detectados, reparto y aviso en rojo si te pasas, sin bloquear), sin historial (lo dice y deja escribir; propone importar primero), Deshacer y rehacer (pregunta antes de sustituir; Deshacer devuelve el presupuesto anterior exacto).
- Hallazgo corregido: la pantalla del asistente se repintaba en el borrador que la app vacía al colocarla y no avanzaba. Ahora repinta en un contenedor propio, como Importar.
- Hallazgo corregido: los campos de euros del reparto medían menos de 44 px de alto (la caja sí); ahora el campo ocupa toda la caja.
- Hallazgo (B-139): el arranque de la v2.4.0 medía 404–435 ms en este contenedor (presupuesto 400). Causa: los gastos inusuales recalculaban la mediana de todo su grupo para cada movimiento reciente, y la normalización de comercios se repetía miles de veces. Arreglo con el mismo resultado (comprobado contra la versión anterior): arranque 125–140 ms · Análisis 166–187 ms · Aprendizaje 292–348 ms (CPU×4, 3 años simulados).
- Prueba intermitente: `test_recientes_en_el_selector` falló en 2 de 6 ejecuciones completas y nunca sola ni en las 3 últimas. No toca código de esta versión; queda anotada para vigilarla.
- Barrido de 18 pantallas con datos de ejemplo (nuevas: Bienvenida, asistente) a 320, 390 y 1.280 px, claro y oscuro: sin errores ni desbordes.
- Sin conexión: prueba del service worker con las cabeceras reales en verde (`finanzas-v2.5.0`, con `asistente.js` y su pantalla).
- Salud financiera: verificadas en sus fuentes la escala del CFPB (10 preguntas, 0–100, sin cortes) y las cifras de Finanzas para todos (colchón de 3 a 6 meses; deudas por debajo del 40 % de los ingresos). El FinHealth Score no se pudo verificar: su web bloquea las lecturas automáticas.

# Revisión v2.6.0 (22-11-2026) — clasificación que acierta más
- Hechos: B-140 a B-145; B-137 (segunda ronda de salud financiera, solo plan).
- 129 pruebas automáticas en verde (+3 en `test_v26.py` con el banco de pruebas difícil) y la de rendimiento.
- Clasificación, con datos inventados difíciles (semilla 11):
  - asignado solo del 68,8 % al 79,2 %;
  - acierto en lo asignado, al menos el 95 %;
  - primera propuesta acertada del 80,6 % al 83,2 %.
  - Detalle y lo descartado en `docs/plan_v2.6.md`.
- Hallazgo corregido: la biblioteca común no conocía las categorías de la v2.4. Farmacias y ópticas iban a Otros (Salud), IKEA y bricolaje a Otros (Hogar) y las aseguradoras a Hogar (Seguros).
- Hallazgo corregido: las palabras del nombre (PELUQUERÍA, GASOLINERA…) solo contaban si no había nada más, y en cuanto el modelo opinaba se ignoraban. Ahora son una fuente, salvo que ya hayas categorizado ese comercio.
- Hallazgo corregido: «BAR X ZARAGOZA» y «BAR X» no se reconocían como el mismo sitio y mandaba la biblioteca genérica. Los parecidos usan la media de Jaccard y de contención por trozos de 3 letras, y no cuentan claves muy cortas.
- Cambio de comportamiento: hasta 50 confirmaciones propias registradas, el umbral para asignar sola sale de la medición hacia atrás. Se recalcula al importar y al abrir Ajustes › Aprendizaje.
- Pruebas actualizadas por cambios buscados: una cafetería pasa de «pista baja» a «palabra del nombre, confianza media», y el acierto medido con datos fáciles es del 99 % (antes 100 %) porque el umbral calibrado asigna más.
- Prueba intermitente nueva: `test_sin_zoom_y_campos_de_16px` falló una vez en la batería completa y pasa sola. Se suma a `test_recientes_en_el_selector`.
- Rendimiento con CPU×4: arranque 123–144 ms · Análisis 164–172 ms · Aprendizaje 349–457 ms (antes 292–348; la búsqueda de parecidos cuesta algo).
- Barrido de 18 pantallas a 320, 390 y 1.280 px, claro y oscuro: sin errores ni desbordes.
- Sin conexión: prueba del service worker con las cabeceras reales en verde (`finanzas-v2.6.0`).

# Revisión v2.7.0 (22-11-2026) — salud financiera
- Hechos: B-146 (cálculo), B-147 (palancas), B-148 (pantalla, accesos, Tus deudas, sin datos) y B-149 (Qué pasaría si y simulador). Diseño copiado de `docs/diseno/salud_*`.
- 141 pruebas automáticas en verde (+12 en `test_v27.py`: 3 perfiles inventados, palancas, evolución, pantalla, simulador, Tus deudas con Deshacer y «No tengo deudas», sin datos, accesos y barrido de la pantalla a 320, 390 y 1.280 px en claro y oscuro) y la de rendimiento, que ahora mide también Salud.
- Holgado, justo y frágil salen en bien (100), atención (42) y mal (6, con «Resiliencia baja»).
- Hallazgo corregido: la CSP bloquea los atributos `style`; los colores del nivel se ponen por el CSSOM.
- Hallazgo corregido: a 320 px la píldora de Inicio desbordaba 11 px junto a los botones de ocultar importes y Ajustes (el diseño no tenía el primero). Por debajo de 360 px queda en punto y cifra.
- Hallazgo corregido: `display:flex` anulaba `hidden` en la píldora y la tarjeta.
- Cambio respecto al diseño: la línea de evolución solo une los meses con dato (con 4 meses importados, los vacíos dejaban la línea en un extremo).
- La píldora y la tarjeta se calculan justo después de pintar (no frenan Inicio ni Análisis).
- Rendimiento con CPU×4: arranque 146–292 ms · Análisis 164–258 ms · Aprendizaje 380–462 ms · Salud 165–260 ms. El arranque sube respecto a la v2.6 (123–144 ms), pero con el cálculo de la píldora retrasado 3 s da lo mismo: es la variación del contenedor de hoy, no la versión.
- Barrido de 20 pantallas con datos de ejemplo (nuevas: Salud y Salud desde Análisis) a 320, 390 y 1.280 px, claro y oscuro: sin errores ni desbordes.
- Sin conexión: prueba del service worker con las cabeceras reales en verde (`finanzas-v2.7.0`, con `salud.js`, `saludDatos.js` y la pantalla).

# Revisión v2.8.0 (23-11-2026) — más viva
- Hechos B-150 a B-162 (motions) y B-163 (corrección). Detalle en `docs/plan_v2.8_motions.md` § Estado.
- 157 pruebas automáticas en verde (+16 en `test_v28.py`) y la de rendimiento. Cubren:
  - con «Reducir movimiento», solo fundidos;
  - al volver a una pantalla en la misma sesión, quieta;
  - una pantalla lenta (CPU×40) no se anima;
  - un toque corta lo que se está moviendo;
  - la dirección de la transición y las barras que crecen desde 0;
  - la cifra cuenta y después hace de odómetro solo si cambia;
  - la pila de Revisar, también con 3 tarjetas seguidas;
  - borrar una regla y Deshacer (los datos vuelven idénticos);
  - el título que se encoge, el progreso por fichero, el hito una sola vez y la carga que respira.
- Hallazgo corregido (B-163): la recategorización en segundo plano (al arrancar o tras una regla) guardaba la copia leída antes y podía deshacer una confirmación hecha entre medias. Ahora comprueba y guarda en la misma transacción. Era la causa de `test_recientes_en_el_selector`, la prueba intermitente desde la v2.5; tras el arreglo pasa en todas las ejecuciones.
- Hallazgo corregido: el odómetro dejaba en el DOM las columnas de dígitos (el texto copiable y las pruebas veían «0123456789…»). Ahora vuelve a texto normal al acabar y lleva `aria-label`.
- Hallazgo corregido: la tarjeta de detrás de Revisar iba antes en el documento, y deslizar o leer con lector de pantalla tomaba la de detrás.
- Hallazgo corregido: la carga que respira buscaba las cifras en el borrador de la pantalla, que ya estaba vacío.
- Rendimiento con CPU×4: arranque 158–234 ms · Análisis 191–255 ms · Aprendizaje 257–292 ms · Salud 157–197 ms (las animaciones empiezan después de pintar).
- Barrido de 20 pantallas a 320, 390 y 1.280 px, claro y oscuro: sin errores ni desbordes.
- Sin conexión: prueba del service worker con las cabeceras reales en verde (`finanzas-v2.8.0`, con `vida.js`).
- Vídeo de Inicio, Revisar y Salud (18 s, datos de ejemplo) enviado en la conversación; no se sube al repositorio.

# Revisión v2.9.0 (25-11-2026) — tu año
- Hechos B-040 (resumen del año), B-039 (subida de tus fijos, sin IPC), B-082 (Inicio configurable) y B-041 (tickets y facturas). Detalle en `docs/plan_v2.9.md`.
- 166 pruebas automáticas en verde (+8 en `test_v29.py`; 2 omitidas, las de datos reales en local) y la de rendimiento. Cubren:
  - el resumen con dos años inventados: mes más caro solo entre meses cerrados, sin comparar con un año sin datos;
  - la subida de los fijos (alquiler y Netflix suben, el teléfono igual) y nada si no hay un año de historia;
  - Inicio: ocultas por defecto las tarjetas nuevas, ordenar, ocultar la semana y la píldora;
  - tickets: foto reducida a JPEG, PDF, un .txt rechazado, clip en la lista, borrar con Deshacer y vuelta en la copia;
  - migración del esquema 5 al 6 con datos.
- Hallazgo corregido: con la hora fija de las pruebas, un adjunto devuelto con Deshacer tenía la misma marca de tiempo que su lápida y la copia lo descartaba. En uso real el reloj avanza; las pruebas usan ahora la hora del sistema que avanza.
- Hallazgo corregido: a 320 px, Ajustes › Inicio cortaba los nombres; ahora las filas son más compactas y sin subtítulo por debajo de 360 px.
- Ajuste: una base abierta en otra pestaña con la versión anterior cede la conexión cuando esta sube el esquema (antes la subida podía quedarse esperando).
- Rendimiento con CPU×4 y 3 años: arranque 173–225 ms · Análisis 160–179 ms · Aprendizaje 194–253 ms · Salud 155–158 ms · Tu año 122 ms.
- Barrido de 22 pantallas (nuevas: Tu año y Ajustes › Inicio) a 320, 390 y 1.280 px, claro y oscuro: sin errores ni desbordes.
- Sin conexión: prueba del service worker con las cabeceras reales en verde (`finanzas-v2.9.0`, con los 4 ficheros nuevos).
- Diseño: sin ronda en el lienzo (las pantallas siguen las piezas del estilo v2.4). Si quieres retocarlas, se hace en la conversación de diseño.
