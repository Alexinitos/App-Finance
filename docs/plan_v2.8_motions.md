# Plan v2.8 · Motions: más vida

Diseño: `docs/diseno/motions_*.html` (abrir: se mueven en bucle) y el lienzo, fila «Motions · más vida». Todo con `app/js/motion.js` (biblioteca del usuario, no se edita): `CURVAS`, `TIEMPOS`, `menosMovimiento()`, `animar`, `enFila`, `despedir`, `pulsar`, `dibujar`, `contar`, `odometro`, `flip`, `asentar`, `goma`.

## Estado de partida (v2.6)

De `motion.js` solo se usan `contar`, `dibujar` y `enFila`, en Inicio y en el asistente. A medias:
- 02 la tarjeta de Revisar se va, pero no hay pila detrás;
- 04 las cifras solo cuentan en Inicio y el asistente;
- 07 entre pantallas hay un fundido de 180 ms sin dirección (`app.js`, View Transitions);
- 11 `barraFina()` pone el ancho final al crear: no crece al entrar.

Falta: 12 progreso por fichero al importar varios (hoy solo «2 de 3»).

## Reglas (para que no canse)

1. Una protagonista por pantalla.
2. Las entradas (cascada, contar desde 0, barras que crecen, dibujar) solo la primera vez por sesión en cada ruta; al volver, quieto. Lo que cambia sí se anima.
3. Nunca hace esperar: si la pantalla tardó más de 100 ms en prepararse (ya se mide en `app.js`), sin animar. Un toque corta lo que esté en marcha.
4. Solo `transform`, `opacity` y trazos. La cascada anima como mucho 8 elementos.
5. «Reducir movimiento» (`menosMovimiento()`): sin desplazamientos, fundidos de `TIEMPOS.reducido` (120 ms). Con importes ocultos no se cuenta.
6. Todo termina antes de 800 ms al entrar (ver `motions_coreografia`).

Pieza común: `app/js/vida.js` con `primeraVez(ruta)` (Set en memoria por sesión), `entrada(raiz)` que busca `[data-cascada]`, `[data-cuenta]`, `.barra-fina` y `[data-trazo]` y los anima según las reglas, y la limpieza al cambiar de ruta.

## Tickets

| Ticket | Motion | Dónde | Cómo | Prioridad |
|---|---|---|---|---|
| B-150 | 13 Empujar y volver | `app.js` | View Transitions con dirección: `html[data-dir="ida"|"vuelta"|"pestaña"]` según profundidad de la ruta. Ida: nueva entra desde la derecha (translateX 100 % → 0, 260 ms, `llegar`), la vieja se va al −30 % con opacidad 0,55. Vuelta: al revés. Pestañas: fundido 180 ms. Sin soporte: igual que hoy. | Alta |
| B-151 | 14 Toque que responde | `estilos.css` | `:active` en `button, .fila2, .t a, .baldosa`: `scale(.96)` en 140 ms y vuelta con curva de resorte (`curvaCSS(resorte)` exportada a variable CSS). Excluir los que se arrastran. | Alta |
| B-152 | 15 Entrada en cascada | `vida.js` + pantallas | `enFila` de las primeras 8 filas/tarjetas (dy 8 px, escalón 60 ms). Movimientos, Presupuesto, Análisis, Ajustes, Salud. | Alta |
| B-153 | 16 Cifra que cambia | `vida.js` | Primera vez del día: `contar` desde 0. Después: `odometro` solo si el valor cambió (último valor por clave en memoria). Te quedan, Por gastar, Patrimonio, Salud. | Alta |
| B-154 | 23 Pila de Revisar (completa 02) | `revisar.js` | La siguiente tarjeta se pinta detrás (`scale(.93) translateY(12px)`, opacidad .75); al irse la de arriba sube con resorte (`asentar`) y la nueva de atrás entra con fundido. El contador «N por revisar» con `odometro`. | Alta |
| B-155 | 11 Barras que crecen | `ui.js` `barraFina()` | Crear a 0 y crecer al valor con `scaleX` (transform-origin izquierda), 480 ms `llegar`, escalón 40 ms; solo con `primeraVez`. | Alta |
| B-156 | 17 Categoría puesta | `revisar.js`, hoja Elegir categoría | El punto pasa de discontinuo a lleno del color del grupo (`scale` 0 → 1 con resorte) y la etiqueta aparece (opacidad + scale .8 → 1). En Movimientos, si la fila cambia de sitio, `flip`. | Media |
| B-157 | 18 Borrar y Deshacer | listas con borrar | La fila se va (`despedir`, dx −30 %) y se pliega con `grid-template-rows: 0fr` (como el acordeón); Deshacer la devuelve abriendo hueco y entra con fundido. | Media |
| B-158 | 19 Título que se encoge | `cabGrande()` | Al bajar, el título grande pasa a la barra de arriba con fondo de cristal. `animation-timeline: scroll()` donde exista; si no, un listener pasivo con rAF. | Media |
| B-159 | 20 Anillo y marcador | Salud, Análisis, equilibrio de Inicio | Anillo con `stroke-dashoffset` (480 ms `llegar`); marcador de la escala con `translateX` y resorte. Va junto a B-148. | Media |
| B-160 | 12 Progreso por fichero | `pantallas/importar.js` | Una línea por fichero que se llena y termina en ✓ dibujado (`dibujar`). | Media |
| B-161 | 21 Hito conseguido | Revisar (todo revisado), cierre de mes dentro del presupuesto, fin del asistente | ✓ que se dibuja + halo (scale .8 → 1,6, opacidad .45 → 0), `TIEMPOS.momento`. Una vez por hito (guardar en `ajustes.hitosVistos`). Sin confeti. | Baja |
| B-162 | 22 Carga que respira | Patrimonio, Inversiones (precios) | Huecos grises con opacidad .45 ↔ 1 en 1,6 s mientras llega `/api/precios`; solo si tarda más de 300 ms. | Baja |

## Pruebas

- Con `reducedMotion: 'reduce'`: ninguna animación con desplazamiento (comprobar `getAnimations()` solo con opacidad).
- Segunda visita a la misma ruta en la sesión: `document.getAnimations().length === 0` tras pintar.
- Pantalla lenta (más de 100 ms): sin animaciones.
- Cifra: entrar dos veces el mismo día no cuenta desde 0; cambiar el presupuesto anima solo los dígitos que cambian.
- Pila de Revisar: aceptar 3 seguidos rápido no deja tarjetas descolocadas.
- Borrar y Deshacer: la fila vuelve a su sitio y los datos son idénticos.
- Rendimiento: arranque ≤ 400 ms y pantalla pesada ≤ 500 ms con CPU×4 (las animaciones empiezan después de pintar).
- Barrido a 320, 390 y 1.280 px, claro y oscuro.

## Estado (23-11-2026)

Hechos B-150 a B-162, y B-163 (corrección encontrada por el camino). Lo que se ha hecho distinto del plan o lo ha concretado:
- **B-150:** solo se mueve `#pantalla` (`view-transition-name`); la barra flotante se queda quieta. Profundidad: pestañas 0; Ajustes, Salud y el asistente 1; detalles (movimiento, categoría, comercios, reglas, rutina y secciones de Ajustes) 2.
- **B-152:** por defecto, la cascada son los hijos directos de la pantalla (las tarjetas). En Movimientos y en Salud, la lista (`data-cascada`).
- **B-153:** el último valor de cada cifra se guarda en `localStorage` (`cifra:<clave>`), una comodidad de este dispositivo. El odómetro vuelve a texto normal al acabar de rodar y lleva `aria-label` con la cifra.
- **B-154:** la tarjeta de detrás es real (muestra el comercio siguiente) y va detrás en el orden del documento. La que se va con botón sale con `despedir`; deslizando ya salía.
- **B-156:** en Revisar, el icono de la tarjeta se llena de la categoría elegida y aparece su etiqueta. El `flip` de Movimientos no hace falta: una fila no cambia de sitio al categorizarla.
- **B-157:** reglas y cargos fijos, que antes no tenían Deshacer.
- **B-158:** para todas las pantallas con título grande, sin tocarlas una a una (listener pasivo con rAF).
- **B-161:** todo revisado (una vez al mes, en el ✓ de la pantalla), el primer presupuesto y el mes anterior cerrado dentro del presupuesto (al abrir Presupuesto).
