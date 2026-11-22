# Plan · Salud financiera (B-137)

Solo plan: no se programa nada hasta que lo apruebes. Fuentes al final, con lo que se ha podido verificar y lo que no.

## 0. Qué dicen los marcos de referencia

**CFPB · Escala de bienestar financiero** (verificado en la guía oficial, 2015):
- Cuestionario de **10 preguntas** (versión corta: 5), con una puntuación normalizada de **0 a 100**.
- Mide **4 elementos**:
  - control de las finanzas del día a día (pagar a tiempo, deuda manejable, llegar a fin de mes);
  - colchón frente a imprevistos;
  - ir en camino de tus metas;
  - libertad para disfrutar de la vida.
- La guía dice expresamente que **no hay corte de «buena» o «mala» puntuación**.
- Es **autoevaluación** (lo que la persona responde), no se calcula con datos de cuentas.
- Conclusión: sirve de inspiración para los componentes, no para calcularlo con la app.

**Financial Health Network · FinHealth Score**: **no he podido verificarlo**. Su web bloquea las lecturas automáticas con un desafío anti-bots y no lo he sorteado. Lo que sigue es lo que me diste y lo que recuerdo; habría que contrastarlo:
- 8 indicadores en 4 pilares:
  - Gastar: gastar menos de lo que ingresas; pagar a tiempo.
  - Ahorrar: ahorro líquido; ahorro a largo plazo.
  - Pedir prestado: deuda manejable; crédito.
  - Planificar: seguros; planificar.
- Cada indicador puntúa de 0 a 100 y el total es la media.
- Tramos: «sano» 80–100, «se defiende» 40–79, «vulnerable» 0–39.
- Si quieres este marco como referencia exacta, lo más seguro es que descargues tú su guía y la suba al repositorio (en `docs/`, no se publica).

**Ratios habituales** (verificado en Finanzas para todos, Banco de España y CNMV):
- **Fondo de emergencia de 3 a 6 meses de gastos** («Se recomienda acumular un fondo equivalente a entre tres y seis meses de gastos»).
- **Cuotas de deudas por debajo del 40 % de los ingresos mensuales** (hipoteca, préstamos y tarjetas de crédito).
- **Ahorrar todos los meses** («págate a ti mismo»), sin un porcentaje fijo.
- La regla 50/30/20 (necesidades / caprichos / ahorro) es muy citada, pero **no la he encontrado en una fuente oficial** a la que llegue desde aquí. Por eso no la uso como umbral, solo como referencia.

## a) Qué se puede calcular con lo que ya tiene la app

| Indicador | ¿Se puede? | Con qué | Qué faltaría |
|---|---|---|---|
| Gastar menos de lo que ingresas | **Sí** | Ingresos y gastos de los 3 últimos meses cerrados (`totales`); lo que va a Ahorro e inversión no cuenta como gasto | — |
| Ahorro líquido (colchón) | **Sí** | `colchon()`: efectivo en cuentas (sin la cartera) entre el gasto medio de 6 meses | Cuentas que no se importan (se pueden apuntar a mano en Patrimonio) |
| Ahorro a largo plazo | **Sí, en parte** | Lo aportado al grupo Ahorro e inversión sobre los ingresos (3 meses) y si hay cartera | Planes de pensiones u otras cuentas que no se importen |
| Peso de los fijos | **Sí** | `comprometido()`: cargos fijos detectados entre ingresos | — |
| Deuda manejable | **Solo si se marca** | Cargos fijos que tú marques como «deuda» (hipoteca, préstamo, tarjeta de crédito) entre los ingresos | Saber qué cargos son deuda: hoy no hay categoría de préstamo ni de hipoteca |
| Planificar | **Sí, en parte** | Tener presupuesto (B-136) y cuántos de los 3 últimos meses quedaste dentro | Metas a largo plazo (los objetivos de Patrimonio ya existen y podrían contar) |
| Pagar a tiempo | **No fiable** | Recibos devueltos y comisiones por descubierto, si el banco los nombra de forma reconocible | Ver extractos reales con un recibo devuelto para reconocerlo |
| Crédito (historial) | **No** | — | En España no hay una puntuación de crédito personal consultable como en EE. UU. (la CIRBE no puntúa); lo dejaría fuera |
| Seguros | **No** | Solo se ve si pagas algún seguro (categoría Seguros), no si estás bien cubierto | Que lo declares tú (sí / no / no sé) |

## b) Propuesta de indicador: «Tu salud financiera», de 0 a 100

Se calcula con los **3 últimos meses cerrados**. Cada componente puntúa de 0 a 100 y el total es la media ponderada.

| Componente | Peso | Medida | Bien (100) | Atención | Mal (0) |
|---|---|---|---|---|---|
| Gastas menos de lo que ingresas | 25 | tasa de ahorro = (ingresos − gastos) / ingresos | ≥ 10 % | 0–10 % (40 → 100, lineal) | < 0 % (0–40 según cuánto te pases; −20 % o peor = 0) |
| Colchón | 25 | meses de gasto cubiertos con el efectivo | ≥ 3 meses (≥ 6 = 100) | 1–3 meses (30 → 75) | < 1 mes (0 → 30) |
| Ahorro a largo plazo | 15 | aportación al grupo Ahorro e inversión / ingresos | ≥ 10 % | 1–10 % | 0 % (30 si ya tienes cartera) |
| Peso de los fijos | 15 | cargos fijos / ingresos | ≤ 50 % | 50–70 % | > 70 % |
| Deuda | 10 | cuotas marcadas como deuda / ingresos | ≤ 30 % (o sin deudas) | 30–40 % | > 40 % (Finanzas para todos) |
| Planificar | 10 | presupuesto y meses dentro de él (de 3) | presupuesto y 3 de 3 | presupuesto y 1–2 de 3 | sin presupuesto o 0 de 3 |

- **Tramos del total:** bien de 80 a 100, atención de 40 a 79, mal por debajo de 40. Son los tramos del FinHealth Score, sin verificar; también se pueden fijar por nuestra cuenta.
- **Si falta un componente** (por ejemplo, no sabemos si tienes deudas), no se puntúa: su peso se reparte entre los demás y se dice «Calculado con 5 de 6». Para Deuda hay un interruptor «No tengo deudas», que la da por buena.
- **Si no hay datos:** con menos de 3 meses cerrados no hay indicador y se dice «Aún no hay 3 meses para calcularlo». Nunca se rellena con supuestos (regla 8).
- **Evolución:** el mismo cálculo mes a mes da una línea de los últimos 6 o 12 meses, con lo que ya hay importado.
- **Por qué estos pesos:** Gastar y Colchón son los dos que mejor se miden con extractos y los dos primeros elementos del CFPB (control del día a día y colchón).

## c) Dónde y cómo se vería

**Opción 1 · Tarjeta en Análisis y pantalla de detalle.** En Análisis, una tarjeta con el anillo (el `anillo()` que ya existe) y la cifra que cuenta. Al tocarla, la pantalla de detalle con las 6 barras.

```
Análisis
┌───────────────────────────────┐
│  Tu salud financiera      (i) │
│   ◯ 72      Atención          │
│             3 de 6 bien       │
└───────────────────────────────┘
          ↓ al tocar
Salud financiera                ‹
  72  ▲ +4 desde agosto
  Gastas menos de lo que...  ████████░░  bien
  Colchón · 1,8 meses        ████░░░░░░  atención
  Ahorro a largo plazo       ██████░░░░
  Peso de los fijos · 48 %   █████████░  bien
  Deuda                      [No tengo deudas]
  Planificar · 2 de 3        ███████░░░
  Qué pasaría si…  (ver d)
```

**Opción 2 · Pantalla propia con acceso desde Inicio.** En Inicio, una píldora pequeña junto a la barra de equilibrio, «Salud 72». Lleva a una pantalla propia con la cifra grande, la evolución en línea y los componentes como tarjetas que se abren, con la explicación tras ⓘ y la palanca de cada uno.

```
Inicio (ligero)                 Salud financiera
 … Por gastar 412 €              72 / 100   Atención
 [ Salud 72 ›]                   ╱╲__╱‾‾ (6 meses)
                                 ┌ Colchón ─────── 1,8 meses ┐
                                 │ ████░░░░  atención     (i) │
                                 │ Qué pasaría si: +3 meses   │
                                 └────────────────────────────┘
```

La 1 no toca Inicio, que ahora es ligero. La 2 lo hace más visible. El diseño final se decide en el lienzo: aquí solo se describen las dos.

## d) Palancas de mejora: «qué pasaría si»

Cada palanca es una **simulación**: se cambia una sola cifra, se recalcula el indicador y se muestra la diferencia. Los ejemplos de abajo usan cifras ilustrativas; en la app saldrían de tus datos.
- **Colchón a 3 meses:** con un gasto de 1.500 € al mes harían falta 4.500 € de efectivo; si tienes 2.700 €, faltan 1.800 €. Resultado: +11 puntos.
- **Bajar los fijos al 50 % de los ingresos:** hoy son el 58 %, unos 160 € al mes menos. Resultado: +6 puntos.
- **Apartar 100 € al mes para ahorro a largo plazo:** +5 puntos.
- **Quedar dentro del presupuesto los 3 meses:** +3 puntos.

Para que no parezcan consejos:
- Se redactan en condicional («Si tu colchón llegara a 3 meses, el indicador subiría 11 puntos») y nunca en imperativo («deberías», «te recomendamos»).
- No se nombran productos ni dónde poner el dinero.
- Se ordenan solo por puntos, no por «lo mejor para ti».
- Aparecen cuando las pides (botón «Qué pasaría si…»).
- Al pie: «Simulación con tus datos; no es asesoramiento financiero».

**Pregunta para ti:** ¿cómo prefieres verlas?
- **A. Lista de palancas:** las 3 que más puntos darían, ya calculadas. Es lo más rápido de leer.
- **B. Simulador:** un deslizador por componente (gasto al mes, efectivo, aportación, fijos). Mueves y ves el indicador cambiar. No sugiere nada, tú exploras.
- **C. Las dos:** la lista de A, y al tocar una palanca se abre el simulador con ese deslizador. Mi preferencia, porque sirve tanto si quieres la respuesta como si quieres explorar.

## e) Tickets propuestos

| Ticket | Qué | Tamaño |
|---|---|---|
| Salud · cálculo | `salud.js` puro: componentes, pesos, tramos, reparto si falta un dato, evolución mensual; pruebas con datos inventados | M |
| Salud · deuda y seguros | Marcar un cargo fijo como «deuda» e interruptor «No tengo deudas»; seguros sí / no / no sé (opcional) | S |
| Salud · pantalla | Tarjeta o píldora y pantalla de detalle según la opción elegida en diseño (motion: la cifra que cuenta y las barras) | M |
| Salud · qué pasaría si | Palancas y/o simulador según la respuesta a d) | M |
| Salud · evolución | Línea de 6 a 12 meses con el mismo cálculo | S |
| Salud · pagar a tiempo (más adelante) | Reconocer recibos devueltos y descubiertos si aparecen en tus extractos | S |

## Fuentes
- CFPB, *Measuring financial well-being: A guide to using the CFPB Financial Well-Being Scale* (diciembre de 2015): https://files.consumerfinance.gov/f/201512_cfpb_financial-well-being-user-guide-scale.pdf. Verificados: 10 preguntas y versión de 5, puntuación de 0 a 100, 4 elementos, sin cortes de «bueno» o «malo».
- CFPB, página de la escala: https://www.consumerfinance.gov/data-research/research-reports/financial-well-being-scale/
- Finanzas para todos (Banco de España y CNMV), «¿Cómo gestionar las deudas?»: https://www.finanzasparatodos.es/c-mo-gestionar-mis-deudas. Verificados: fondo de emergencia de 3 a 6 meses de gastos y cuotas de deuda por debajo del 40 % de los ingresos.
- Finanzas para todos, «Cómo elaborar un presupuesto»: https://www.finanzasparatodos.es/como-elaborar-un-presupuesto («págate a ti mismo y ahorra»).
- Financial Health Network, FinHealth Score: https://finhealthnetwork.org/score/. **No verificado** (la web devuelve un desafío anti-bots a las lecturas automáticas).
