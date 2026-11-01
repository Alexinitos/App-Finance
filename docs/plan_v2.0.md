# Plan v2.0 — gran salto (20 tickets)

Orden de trabajo (por bloques; si algo se alarga, se corta por el final):

1. Base técnica y datos: B-070 cabeceras de seguridad · B-069 aviso de versión nueva · B-072 copias con esquema (y recordatorio cada 7 días) · B-077 fusión de copias por fecha de cambio y lápidas · B-078 carga diferida.
2. Uso diario: B-068 sin zoom · B-063 acciones en lote · B-064 deslizar en Revisar · B-066 notas · B-074 recientes en el selector.
3. Biblioteca y análisis: B-065 unir comercios parecidos · B-067 detalle de categoría · B-081 resumen semanal.
4. Primer uso y ayuda: B-071 bienvenida e instalación · B-042 modo de ejemplo · B-083 reportar problema · B-075 pulido de textos (plurales, 320 px, ⓘ).
5. IA sin servidor: B-079 resumen anonimizado como prompt para Claude e importación de la respuesta.
6. Cierre: B-073 presupuesto de rendimiento en las pruebas · B-076 CLAUDE.md con reglas numeradas y decisiones · revisión completa (regresión, migración desde copia de la v0.7, ida y vuelta, rendimiento, barrido 320/390/1280, sin conexión) · publicar.

Punto de corte: si hay que recortar, B-079 (IA) y B-065 (unir comercios) pasan a la v2.1.

Notas:
- Deslizar funciona en la app instalada (eventos táctiles); se deja libre el borde izquierdo.
- Sin zoom: iOS ignora en parte `user-scalable=no`; se combina con `touch-action: manipulation`, bloqueo del pellizco y campos a 16 px.
- Lecciones de Fitness no adoptadas: "+" flotante (Análisis ocupa el centro por decisión del usuario) y quitar colores por categoría (iconos de color pedidos expresamente).
