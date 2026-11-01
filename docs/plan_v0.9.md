# Plan v0.9

Tickets (9): B-063 lote en Movimientos · B-064 deslizar en Revisar · B-065 unir comercios parecidos · B-066 notas · B-067 detalle de categoría · B-068 sin zoom · B-069 aviso de versión nueva · B-070 cabeceras de seguridad (_headers) · B-072 copias con versión de esquema.

Punto de corte: si se alarga, B-065 (unir comercios) pasa a la v0.10.

Siguiente (v0.10, 6 tickets, de las lecciones de Fitness): B-071 primer uso · B-073 presupuesto de rendimiento en las pruebas · B-074 recientes en el selector · B-075 pulido de textos y formularios (plurales, 320 px) · B-076 CLAUDE.md con reglas y decisiones · B-083 reportar problema.

Más adelante: B-077 fusión por fecha de cambio y lápidas · B-078 carga diferida · B-079 pregunta a la IA sin servidor · B-080 recibir el extracto desde Compartir (Android) · B-081 resumen semanal y logros · B-082 Inicio configurable.

Notas:
- Deslizar (B-064) funciona en la app instalada: son eventos táctiles normales. Se deja libre el borde izquierdo para no chocar con gestos del sistema.
- Sin zoom (B-068): iOS ignora en parte `user-scalable=no`; se combina con `touch-action: manipulation`, bloqueo del gesto de pellizcar y campos a 16 px. Quita una ayuda de accesibilidad; el tamaño de texto del sistema sigue funcionando.
- Lecciones de Fitness descartadas por ahora: "+" flotante (aquí la barra ya tiene 5 pestañas e Importar está en Movimientos e Inicio) y quitar colores por categoría (los iconos de color se pidieron expresamente).
