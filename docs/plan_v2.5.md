# Plan v2.5 · Guiada

Rama `v2.5-guiada`.

| Ticket | Qué | Estado |
|---|---|---|
| B-136 | Crea tu primer presupuesto (asistente de 5 pasos) | Hecho |
| B-117 | Estado de cada banco en Importar | Hecho |
| B-137 | Plan de salud financiera (`docs/plan_salud_financiera.md`) | Hecho · espera tu aprobación |
| B-119 | Apple Pay: probar el atajo en el iPhone con la app instalada | Espera tu prueba |
| B-138 | Plan de resumen del año, inflación personal e Inicio configurable (abajo) | Hecho |
| B-139 | Rendimiento: el arranque de la v2.4 pasaba de 400 ms en este contenedor | Hecho |

## Decisiones de esta versión (decididas aquí)
- **El asistente es una pantalla** (`#/asistente/<origen>`), no una hoja: cinco pasos con campos grandes caben mejor en pantalla completa, y Atrás conserva lo escrito.
- **Medias redondeadas a 10 €** (como «Usar mis medias»). El cálculo es la media de los meses cerrados que tienen datos, de los 3 anteriores al actual. Si solo hay uno o dos, se dice («Tu media del último mes cerrado»).
- **Fijos del asistente:** los cargos fijos detectados, confirmados o no, solo de gasto, convertidos a importe al mes. Los traspasos a ahorro no cuentan como fijos: van en el paso 2.
- **Reparto inicial:** la media de cada grupo menos sus fijos. Así, por ejemplo, Casa no cuenta dos veces el alquiler.
- **Lo que se guarda:**
  - cada grupo de gasto con sus fijos más su parte del día a día;
  - `g:ahorro`;
  - el grupo de ingresos.
  - Al rehacerlo, los grupos que ya no tienen importe se quitan, y Deshacer devuelve exactamente el presupuesto anterior.
- **«Ahora no» en la Bienvenida** oculta esa tarjeta para siempre. El asistente sigue en Presupuesto, en Inicio y en Ajustes › Categorías.

## Para más adelante (solo plan)

### Resumen del año (B-040)
- **Qué:** una pantalla que se abre en diciembre y enero (y siempre desde Análisis):
  - ingresos, gastos y ahorro del año;
  - el mes más caro y el más tranquilo;
  - los grupos que más subieron o bajaron frente al año anterior (solo si hay datos de ese año);
  - el comercio más visitado;
  - los fijos que empezaron o terminaron;
  - el patrimonio a principio y a final de año.
- **Datos:** todo sale de `totales`, `porGrupo`, `recurrentes` y `patrimonio`. No hace falta nada nuevo.
- **Sin datos:** si el año tiene menos de 3 meses importados, se dice «Aún no hay bastante del año» y se enseña lo que haya, sin extrapolar.
- **Diseño:** pantalla nueva, a decidir en el lienzo. La idea es una tarjeta por dato con la cifra que cuenta.
- **Tickets:** cálculo puro `anual.js` (S), pantalla (M).

### Inflación personal (B-039)
- **Base:** la tarjeta «Tu cesta» de Análisis (`tuCesta()`). Hoy compara el ticket medio del comercio que más ha cambiado, 3 meses frente a los 3 anteriores.
- **Propuesta:**
  - Es un índice de precios con tus compras: para cada comercio habitual (3 o más compras en cada periodo), la variación del ticket medio.
  - Esas variaciones se ponderan por lo que gastas en él, igual que un IPC con tus pesos.
  - Se calcula a 12 meses (este año frente al anterior) cuando haya datos. Mientras, se calcula a 3 meses y se dice.
- **Límite (hay que decirlo):** el ticket medio mezcla precio y cantidad. Si compras más cosas en el súper, «sube» aunque los precios no. No hay forma de separarlo sin tickets de compra (B-041). Se presenta como «lo que te cuesta tu cesta», no como IPC.
- **Comparación con el IPC oficial:** se necesitaría el dato del INE. Eso es red a otro dominio (regla 3), salvo que se escriba a mano cada mes o se sirva por `/api/` del Worker. Queda como pregunta para ti.
- **Tickets:** `inflacion.js` (S), tarjeta en Análisis ampliando «Tu cesta» (S).

### Inicio configurable (B-082)
- **Qué:** elegir qué tarjetas salen en Inicio y en qué orden.
  - Tarjetas: Por gastar, ritmo, semana, equilibrio, próximos fijos, patrimonio y, si se aprueba, salud financiera.
  - Por defecto, el Inicio ligero actual.
- **Cómo:**
  - En Ajustes › Inicio, la lista de tarjetas con interruptor y asa para arrastrar.
  - Ya existe la clase `.arrastrable` y el motion de reordenar, con alternativa de botones subir y bajar por accesibilidad.
  - Se guarda en `ajustes.inicio` = [ids]. Sin migración: si no existe, el orden por defecto.
- **Diseño:** la pantalla de ajustes es sencilla (lista con interruptores, como Categorías). La decisión de diseño está en qué tarjetas se ofrecen.
- **Tickets:** tarjetas de Inicio como módulos con id (M), Ajustes › Inicio (S).
