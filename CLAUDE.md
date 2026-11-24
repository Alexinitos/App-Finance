# App de presupuesto personal (Finanzas)

Aplicación web instalable (PWA) para seguir gastos, presupuesto y patrimonio importando extractos del banco. Se usa en ordenador, iPhone y Android. Publicada en https://app-finance.alexinitos.workers.dev (Cloudflare Workers, rama `main`).

## Reglas no negociables
1. Todo en español: interfaz, código, commits y documentos.
2. Nunca perder datos: cada cambio de estructura con migración y prueba; borrar deja lápida; acciones grandes con Deshacer.
3. Local-first: los datos viven en IndexedDB del dispositivo. Cero red salvo `/api/precios` del mismo dominio, que solo recibe ISIN o símbolos (CSP `connect-src 'self'` en `_headers` y en el HTML).
4. Sin librerías ni paso de compilación, salvo decisión explícita anotada abajo.
5. Dinero en céntimos enteros; fechas AAAA-MM-DD.
6. Nunca subir extractos reales, IBAN ni datos personales (el `.gitignore` bloquea xlsx, csv y pdf salvo `docs/backlog.xlsx`). Las pruebas usan datos inventados; las de datos reales solo en local (`EXTRACTO_IBERCAJA`, `EXCEL_FINANZAS`).
7. Interfaz minimalista tipo iOS, poco texto: explicaciones tras ⓘ; botones de 44 px; campos de 16 px.
8. No inventar datos: si no hay datos (semana vacía, sin meses previos), se dice.

## Arquitectura
- `app/` es lo único publicado. `index.html` + `estilos.css` + módulos ES en `app/js/`; cada pantalla en `app/js/pantallas/` y se carga al entrar en ella.
- Datos: `db.js` (IndexedDB, esquema 6: `operaciones` y `precios` (5) y `adjuntos` (6, sin caché de lecturas; `clavesIndice()`), caché de lecturas, lápidas, `actualizado` en cada registro; `guardarSiNoCambia` para procesos en segundo plano). Copias cifradas en `copia.js` (AES-GCM + PBKDF2, con número de esquema).
- Importación: `xlsx.js` + `zip.js` y `csv.js` (sin librerías) → perfiles de banco en `perfiles/` (Ibercaja .xlsx, Trade Republic .csv sin saldo: se calcula) → `saldos.js` → `importar.js`. Nombres de banco, fichero que exporta cada uno y estado por banco (B-117) en `bancos.js`.
- Categorías en dos niveles (v2.4): grupos en `ajustes.grupos` (Ingresos, 6 de gasto, Ahorro e inversión, Fuera), cada categoría con `grupo` = id; el color lo da el grupo. Presupuesto por grupo en `presupuestos` con id `g:<grupo>` (`presupuestoGrupos` en `calculos.js`). `migrarGrupos()` en `clasificador.js` al arrancar (también con copias antiguas). Editor en `editorCategorias.js`.
- Marcas del movimiento: `dieta` (B-125, no cuenta como gasto; el reembolso lleva `dietas: [ids]`), `mesCuenta` (B-128, `fechaCuenta()`), `provisional` (Apple Pay). Reglas con `cuenta` valen solo para esa cuenta (B-127).
- Categorización: `comercios.js` (normalizar) → `categorizar.js` (capas fijas y luego mezcla de fuentes con probabilidad) con `biblioteca.js` (marcas comunes), la biblioteca personal del Excel y `modelo.js` (bayesiano ingenuo que se reentrena con lo confirmado); `clasificador.js` conecta con la base de datos y guarda el aprendizaje (acierto por fuente y umbral para el 95 %); `medir.js` mide el acierto hacia atrás con lo confirmado (y las confusiones); `calibrar()` fija el umbral con esa medición hasta tener 50 confirmaciones propias registradas. Fuentes con evidencia: tu Excel, historial, comercios parecidos (trozos de 3 letras), palabra del nombre, marcas comunes, MCC, importe fijo, persona (Bizum y transferencias) y modelo. Cada cambio del algoritmo se mide con `tests/js/datos_dificiles.mjs` (resultados en `docs/plan_v2.6.md`).
- Asistente «Crea tu primer presupuesto» (B-136): `asistente.js` (cálculos puros: medias de 3 meses cerrados, fijos, reparto, lo que se guarda) y `pantallas/asistente.js` (`#/asistente/<origen>`; se repinta en su propio contenedor porque la app vacía el borrador al colocar la pantalla).
- Salud financiera (v2.7): `salud.js` (cálculo puro: entradas, puntuar, palancas, evolución), `saludDatos.js` (datos de la base; `ajustes.salud` = { sinDeudas, deudas: { idCargo: tipo } }) y `pantallas/salud.js` (`#/salud/<origen>`, simulador y hoja «Tus deudas»). Accesos: píldora en Inicio, tarjeta en Análisis › Mes y «Marcar deudas» en Fijos (se rellenan tras pintar).
- Tu año (v2.9): `resumenAno.js` (cálculo puro: `resumenAño`, `inflacionFijos` = tus fijos frente a hace un año, sin IPC) y `pantallas/ano.js` (`#/analisis/ano[/AAAA]`).
- Inicio configurable (B-082): `inicioConfig.js` (`ajustes.inicio` = { orden, ocultas }); editor en Ajustes › Inicio.
- Tickets y facturas (B-041): `adjuntos.js` (fotos reducidas a JPEG ≤ 1.600 px, PDF ≤ 5 MB, 10 por movimiento, data URL); en el detalle del movimiento y clip en la lista; los de un apunte de Apple Pay siguen al movimiento casado (`provisionalDe`). Van en la copia (límite 300 MB).
- Pagos con Apple Pay: `apuntes.js` (apunte provisional desde `#/apunte?…` de un atajo del iPhone y casado al importar; pantalla pendiente de diseño, enlace sin activar).
- Gastos compartidos y devoluciones: `compartidos.js` (tu parte, te deben, Bizum recibido ↔ gasto reciente).
- Cálculos puros: `perspectivas.js` (ritmo, equilibrio, frente a otros meses, «llama la atención»), `calculos.js`, `analisis.js`, `decidir.js` (gastar al día, fin de mes, avisos, colchón, ahorro real, mismo mes), `recurrentes.js`, `patrimonio.js`, `inversiones.js` (posiciones, TIR, evolución, proyección), `ia.js`.
- Precios: `worker/index.js` (Worker de Cloudflare, solo `/api/precios`; fuente pública con caché) y `precios.js` en la app (como mucho 1 vez por hora; sin conexión, lo guardado).
- Estilo: tokens en `estilos.css` (claro = opción A, oscuro = opción B; colores de categoría como variables `--c-<color>-f/t`); letra Plus Jakarta Sans incluida en `app/fuentes/` (OFL).
- Motions: `motion.js` es la biblioteca del usuario copiada tal cual (no se edita); las piezas comunes del estilo (segmentado, hojas, gráfica de ritmo) están en `ui.js`. `vida.js` (v2.8) aplica las reglas: entradas solo la primera vez por sesión y si la pantalla fue rápida (`empezarRuta`/`entrada` desde `app.js`), marcas `data-cascada`, `data-trazo`, `data-anillo`, `data-marcador`, `data-crece`, `data-resorte`; cifras con `numero()`; `borrarFila()` con Deshacer; `hito()`; título que se encoge. Transiciones con dirección en `app.js` (`profundidad()`, `html[data-dir]`).
- `sw.js`: caché por versión (`finanzas-vX.Y.Z`) con todos los ficheros; aviso de versión nueva en la app.

## Método
- Una rama por versión (`vX.Y-nombre`). Al terminar (pruebas en verde y lista de cierre), Claude fusiona en `main` y sube: Cloudflare publica solo.
- Backlog en `docs/backlog.xlsx` (tickets B-nnn, hojas Backlog, Versiones, Ideas, Leyenda). Plan por versión en `docs/plan_vX.md`; revisiones en `docs/revision.md`.
- Un ticket por commit siempre que se pueda.
- Pruebas: `pytest -q` (Python + Playwright, con las cabeceras reales de `_headers`). `pytest -m lento` incluye el presupuesto de rendimiento.

## Lista de cierre
- Pruebas en verde, incluida la copia de ida y vuelta, la importación de una copia antigua y la fusión entre dos dispositivos.
- Rendimiento con 3 años simulados y CPU×4: arranque ≤ 400 ms, pantalla pesada ≤ 500 ms.
- Barrido de pantallas a 320, 390 y 1.280 px, claro y oscuro: sin errores ni desbordes.
- Funciona sin conexión con el service worker y las cabeceras reales.
- `VERSION` y nombre de caché subidos; lista de ficheros de `sw.js` al día; backlog y `docs/revision.md` actualizados.
- Tras subir a `main`, comprobar que `origin/main` es el commit nuevo y que la web sirve la versión.

## Registro de decisiones
- 31-10-2026 · IndexedDB y Cloudflare Workers (usuario).
- 31-10-2026 · Datos por dispositivo con copia cifrada manual; sincronización automática más adelante (usuario).
- 31-10-2026 · Al terminar cada versión Claude sube a `main` y se publica sola (usuario).
- 31-10-2026 · Bloqueo con PIN (pantalla de privacidad, no cifra la base de datos) (usuario).
- 31-10-2026 · Pestaña Análisis en el centro de la barra, en lugar del botón + (usuario).
- 01-11-2026 · Sin zoom, como una app (usuario). Se acepta la pérdida de esa ayuda de accesibilidad; el tamaño de texto del sistema sigue funcionando.
- 01-11-2026 · Versiones grandes: v2.0 con 20 tickets, entera aunque se alargue (usuario).
- 01-11-2026 · v2.1: categorización probabilística que se ajusta sola, con objetivo de 95 % de acierto en lo asignado solo (usuario).
- 02-11-2026 · Rediseño: claro con los colores de A y oscuro con los de B; elección por pantalla en `docs/plan_v2.2.md` (usuario).
- 02-11-2026 · Precios de la cartera a través de la propia web (`/api/precios`); solo salen ISIN o símbolos (usuario).
- 21-11-2026 · B-080 (Compartir en Android) descartado; nada de open banking: buscar automatizar la extracción de otra forma, quizá con Atajos de iPhone (usuario).
- 21-11-2026 · La simplificación de pantallas se decide en la conversación de diseño (usuario).
- 22-11-2026 · v2.4 programada en la conversación de diseño: mapa de B con el Análisis de A, 6 grupos de gasto, Movimientos B, Presupuesto A, Inicio ligero, barra flotante (usuario).
- 22-11-2026 · Se admite `app/js/motion.js`, la biblioteca de motions del propio usuario, como excepción a «sin librerías» (usuario).
- 22-11-2026 · Dietas: marca sobre la categoría, no categoría; la cuenta de origen es pista para categorizar (usuario).
- 22-11-2026 · Salud financiera: antes «sin recomendaciones»; ahora se quieren ver mejoras posibles como palancas o «qué pasaría si», sin que parezcan consejos (usuario).
- 01-11-2026 · Lecciones de Fitness no adoptadas: «+» flotante y quitar colores por categoría.

## Preguntas abiertas
- Workers Builds: cada push a `main` lanza 2 o 3 builds; uno publica bien y los demás fallan (desde la v0.7, no bloquea). Para quitar el aviso rojo hace falta el registro de un build fallido y los ajustes de Builds en Cloudflare.
- Natixis: qué producto es y qué fichero permite descargar.
- Inflación personal (B-039): ¿comparar con el IPC? Necesitaría traer el dato de fuera (INE) por `/api/precios` o a mano; hoy solo se comparan tus fijos con los de hace un año.
- Comprobar el acierto real de la categorización (B-016) en Ajustes › Aprendizaje cuando estén revisados agosto a octubre.
- Apple Pay (B-119): en iPhone el atajo abre el enlace en Safari, que guarda aparte de la app instalada; probarlo y, si no se ve en la app instalada, buscar otra vía.
- Prueba intermitente `test_sin_zoom_y_campos_de_16px` (1 vez en la v2.6); pasa sola. Vigilarla. (`test_recientes_en_el_selector` era una carrera real, corregida en B-163.)

## Especificación y diseño
- Especificación: documento "App de presupuesto: especificación técnica y backlog".
- Diseño: lienzo "Finanzas: rediseño (2 opciones por pantalla)", fila «Elegido» (antes: "Presupuesto: diseño de pantallas").
- Copia del diseño elegido en `docs/diseno/` (HTML que se abre en el navegador + PNG; los motions se mueven en bucle). Es la referencia al programar desde Claude Code; manda el lienzo y la copia se regenera desde la conversación de diseño.

## Bandeja de Bitácora

Bitácora (la app de seguimiento) deja los cambios de backlog e ideas de esta app en `bandeja/finance.json` del repositorio `Alexinitos/Bitacora` (contrato: `docs/formato_seguimiento.md` § 9 de ese repositorio). Al empezar una sesión, o cuando el usuario diga «procesa la bandeja de Bitácora»:

1. Lee `bandeja/finance.json` del repositorio `Alexinitos/Bitacora`. Si no hay lotes con `"estado": "pendiente"`, no hay nada que hacer.
2. Aplica cada lote pendiente al Excel del backlog de esta app con las reglas del backlog:
   - no borres filas: eliminar = Estado Descartado;
   - a los tickets nuevos les das el siguiente ID libre y, si hay columna de notas, anotas «Bitácora <lote>»;
   - las ideas van a la hoja Ideas;
   - si el valor `antes` de un cambio ya no coincide con el Excel, no lo pises: anótalo como incidencia.
3. Sube el Excel a este repositorio.
4. En `bandeja/finance.json` de `Alexinitos/Bitacora`, cambia cada lote aplicado a `"estado": "procesado"` y añade `"procesado": { "fecha": "<ISO>", "ids": { "<título del ticket nuevo>": "<ID asignado>" }, "incidencias": [] }`. Sube ese archivo al repositorio de Bitácora. No toques nada más de ese repositorio.
5. Resume al usuario qué se aplicó y qué incidencias hubo.
Backlog de esta app: `docs/backlog.xlsx` (prioridad Alta/Media/Baja, esfuerzo en la columna «Tamaño»).
