# App de presupuesto personal (Finanzas)

Aplicación web instalable (PWA) para seguir gastos, presupuesto y patrimonio importando extractos del banco. Se usa en ordenador, iPhone y Android.

## Reglas de diseño
- Local-first: los datos viven en IndexedDB del dispositivo. Sin servidor ni red (CSP `connect-src 'none'`).
- Sin librerías externas salvo decisión explícita (por ejemplo pdf.js para el PDF de Trade Republic).
- Dinero en céntimos enteros; fechas AAAA-MM-DD.
- Capa de datos intercambiable (hoy IndexedDB).
- Interfaz minimalista tipo iOS, poco texto, en español.
- Copias: fichero cifrado exportable; el usuario lo pasa entre dispositivos a mano.

## Método
- Una rama por versión (`vX.Y-nombre`). Al terminar la versión (pruebas en verde y lista de cierre), Claude fusiona la rama en `main` y la sube: Cloudflare publica `main` automáticamente. Decisión del usuario, 31-10-2026.
- Tickets B-nnn en el backlog (docs/). Cambios pequeños, un ticket por commit.
- Pruebas con Python + Playwright (`pytest -q`). Lista de cierre antes de fusionar: pruebas verdes, restauración de copia probada, versión y caché del service worker subidas.
- Despliegue: Cloudflare Workers con recursos estáticos desde `app/` (`wrangler.jsonc`).
- Nunca subir extractos reales, IBAN ni datos personales (el `.gitignore` bloquea xlsx, csv y pdf).

## Especificación y diseño
- Especificación: documento "App de presupuesto: especificación técnica y backlog".
- Diseño: lienzo "Presupuesto: diseño de pantallas".
