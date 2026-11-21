# Plan v2.3 · Más automática: precios con respaldo, categorización que acierta más, importar sin esfuerzo

Rama `v2.3-automatica`. Lo visual (simplificación de pantallas, marca de los movimientos provisionales, aviso de qué falta por importar, pegar movimientos) se decide en la conversación de diseño; aquí se hace lo que no lo necesita.

## Decisiones (usuario, 21-11-2026)
- B-080 (Compartir en Android) descartado.
- Nada de open banking: automatizar con lo que da el iPhone (Atajos › Cartera › Transacción) sin que los datos salgan del dispositivo.
- La simplificación de pantallas se decide en diseño. Aquí solo se simplifica el código, sin cambios visibles.

## Tickets
1. **B-110 Precios con respaldo**: si la búsqueda del ISIN solo da una bolsa fuera del euro, probar el mismo símbolo en bolsas en euros y Stuttgart.
2. **B-111 Medir el acierto** (cierra B-016): prueba hacia atrás en el dispositivo con lo confirmado (cada movimiento se categoriza como si no se supiera) → acierto y cobertura por fuente en Ajustes › Aprendizaje.
3. **B-112 Pista de importe fijo**: mismo comercio o concepto con el mismo importe, cada mes → misma categoría.
4. **B-113 Bizum por persona**: lo que sueles categorizar con cada persona.
5. **B-114 Modelo con trozos de letras**: el modelo compara también trozos de 3 letras para aguantar variantes del nombre del comercio.
6. **B-115 Regla tras dos confirmaciones**: confirmar dos veces el mismo comercio en la misma categoría crea la regla, con Deshacer.
7. **B-116 Importar varios ficheros a la vez**, también arrastrándolos en el ordenador.
8. **B-119 Pagos con Apple Pay (datos)**: apunte provisional desde un enlace local (`#/apunte?...`) y casado con el movimiento real al importar. La pantalla y la marca visual esperan a diseño; el enlace no se activa hasta entonces.
9. **B-120 Simplificar el código** sin cambios visibles.
10. **Pendientes de diseño**: B-117 aviso de qué falta por importar, B-118 pegar movimientos, B-121 simplificación de pantallas.

## Riesgos
- **Fuente de precios**: Stuttgart puede ir algo retrasado respecto a Xetra; se usa solo como último recurso y la app muestra el símbolo y la fecha.
- **Pistas nuevas**: cualquiera que baje del 95 % en la prueba hacia atrás no asigna sola, solo propone.
- **Apple Pay**: el casado no debe duplicar ni borrar movimientos reales; con duda, se deja el provisional y se pregunta.
