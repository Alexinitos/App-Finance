# Plan v2.2 · Rediseño, Trade Republic e inversiones, análisis que ayudan a decidir

22 tickets. Rama `v2.2-rediseno`. Diseño de referencia: lienzo «Finanzas: rediseño (2 opciones por pantalla)», fila «Elegido».

## Decisiones (usuario, 02-11-2026)
- Estilo: Inicio mezcla A y B (sin últimos movimientos); Movimientos y Análisis A; Revisar con tarjetas de A y categorías en barras de B, con iconos; Presupuesto y Patrimonio B.
- Un solo sistema visual: claro = colores y letra de A; oscuro = colores de B.
- Revisar permite separar: cada cargo de un grupo en su categoría, o un cargo en partes.
- Todos los análisis propuestos entran en esta versión.
- Precios actuales e histórico de la cartera a través de la propia web (`/api/precios` en el Worker). Solo salen ISIN o símbolo; nunca importes ni datos personales. La regla 3 pasa a «cero red salvo `/api/precios` del mismo dominio».

## Bloques y orden
1. **Base visual** (B-090, B-091): tokens claro/oscuro, letra incluida en `app/fuentes/` (licencia OFL), barra de pestañas.
2. **Trade Republic** (B-031, B-033): perfil `perfiles/traderepublic.js` para el CSV; cuenta de efectivo; operaciones de inversión en un almacén nuevo (`operaciones`, `activos`, `precios`) → esquema 5 con migración y prueba.
3. **Precios** (B-098, B-099, B-100): Worker con `main` + `assets` en `wrangler.jsonc`; caché de 1 h para el precio actual y 24 h para el histórico; prueba con fuente simulada; evolución reconstruida con operaciones × precios diarios.
4. **Pantallas** (B-092 a B-097, B-101): Inicio, Movimientos, Revisar + Separar, Presupuesto, Análisis, Patrimonio.
5. **Análisis** (B-102 a B-108 y B-038): gastar al día, fin de mes, suscripciones, gastos raros, colchón, ahorro real, mismo mes del año pasado, proyección y objetivo.
6. **Cierre**: lista de cierre de CLAUDE.md, más una prueba de que la app funciona igual sin `/api/precios`.

## Riesgos
- **Fuente de precios**: las fuentes gratuitas de cotizaciones de ETF por ISIN no tienen garantía y pueden cambiar o bloquear. Se usará una con datos de Xetra en euros y un adaptador sustituible; si falla, la app usa el último precio guardado o el de la última compra, y lo dice.
- **Saldo de Trade Republic**: el CSV no trae saldo; se calcula sumando, y se compara con el que ve el usuario la primera vez.
- **Letra**: incluirla añade unos 100 KB a la caché; se mide en el presupuesto de rendimiento.
- **Datos reales**: el CSV contiene nombres e IBAN de terceros; nunca se sube (el `.gitignore` bloquea `*.csv`) y las pruebas usan un CSV inventado.
