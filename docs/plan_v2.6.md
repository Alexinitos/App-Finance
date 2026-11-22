# Plan v2.6 · Clasificación que acierta más

Rama `v2.6-clasificacion`. Pedido el 22-11-2026: seguir mejorando la clasificación y seguir investigando el indicador de salud financiera (solo plan).

| Ticket | Qué | Estado |
|---|---|---|
| B-145 | Banco de pruebas difícil (datos inventados) para medir cada cambio | Hecho |
| B-140 | Biblioteca común y pistas al día con las categorías de la v2.4 | Hecho |
| B-141 | Palabra del nombre como fuente (no solo como último recurso) | Hecho |
| B-142 | Comercios parecidos por trozos de letras | Hecho |
| B-143 | Umbral calibrado con la medición (recalculado al importar) | Hecho |
| B-144 | Dónde se equivoca más, en Ajustes › Aprendizaje | Hecho |
| B-137 | Salud financiera: segunda ronda de investigación (FCA, Reserva Federal, INE) | Hecho · espera aprobación |

## Método
- **Banco de pruebas:** 12 meses inventados, con:
  - variantes de nombre (número de tienda, ciudad, prefijos de pasarela, nombres cortados);
  - comercios ambiguos (Amazon, El Corte Inglés, PayPal) y 14 comercios nuevos al mes;
  - Bizum con categorías mezcladas, recibos fijos y un 2 % de etiquetas cambiadas.
- **Cómo se mide:** con la medición hacia atrás de la app (los 500 confirmados más recientes) y con 3 semillas.
- **Qué se queda:** un cambio solo se queda si sube lo asignado solo sin bajar del 95 % de acierto.

## Resultados (semilla 11; las otras dos van en la misma línea)
| | Asignado solo | Acierto en lo asignado | Primera propuesta acertada |
|---|---|---|---|
| v2.5 | 68,8 % | 95,9 % | 80,6 % |
| + biblioteca al día (B-140) | 72,0 % | 96,1 % | 82,2 % |
| + palabra del nombre (B-141) | 75,6 % | 96,3 % | 82,2 % |
| + parecidos (B-142) | 75,4 % | 96,8 % | 83,2 % |
| + umbral calibrado (B-143) | 79,2 % | 95,2 % | 83,2 % |

Con las semillas 23 y 37, el umbral calibrado da 84,0 % y 82,4 % asignado solo, con un 95 % de acierto.

## Probado y descartado
- **Pesos de cada fuente sacados de la medición:** no mejora y baja lo asignado solo hasta 4 puntos.
- **Menos confianza de partida para el modelo (0,6 en vez de 0,75):** con el umbral calibrado, igual o peor.
- **Quitar la ciudad del nombre del comercio:** cambiaría las claves ya guardadas (reglas e historial) y rompería lo aprendido. Los parecidos lo resuelven sin tocar las claves.

## Límites
- Son datos inventados: sirven para comparar cambios, no para prometer una cifra. Tu cifra real sale en Ajustes › Aprendizaje, que ahora también dice dónde se equivoca más.
- Lo que sigue fallando son casos ambiguos de verdad: una misma persona de Bizum para cenas y regalos, o la misma web para cosas distintas. Esos deben seguir preguntándose.
