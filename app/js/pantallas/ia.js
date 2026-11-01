// B-079: Preguntar a la IA (sin servidor). Prompt anonimizado → Compartir/Copiar → pegar respuesta → vista previa → aplicar.
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { estado as estadoRecurrentes } from './recurrentes.js';
import { PREGUNTAS, generarPrompt, leerRespuesta } from '../ia.js';
import { h, poner, refrescar, info, avisar, hoyISO, eurosRedondo, mapaCategorias, plural } from '../ui.js';

let pregunta = 'ahorrar';

export async function pintar(raiz) {
  const cats = await categorias();
  const mapa = mapaCategorias(cats);
  const movs = await db.todos('movimientos');
  const presupuestos = await db.todos('presupuestos');
  const rec = await estadoRecurrentes();
  const propia = h('textarea', { class: 'campo area', rows: '2', placeholder: 'O escribe tu pregunta', 'aria-label': 'Tu pregunta' });
  const vista = h('pre', { class: 'prompt', tabindex: '0', 'aria-label': 'Texto que se enviará' });
  const generar = () => generarPrompt({ pregunta: propia.value.trim() ? null : pregunta, propia: propia.value, movs, cats, presupuestos, recurrentes: rec.aprobados, mes: hoyISO().slice(0, 7) });
  const actualizar = () => { vista.textContent = generar(); };
  propia.addEventListener('input', actualizar);

  const compartir = async () => {
    const t = generar();
    if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    copiar();
  };
  const copiar = async () => { try { await navigator.clipboard.writeText(generar()); avisar('Copiado: pégalo en Claude'); } catch { avisar('No se ha podido copiar'); } };

  const respuesta = h('textarea', { class: 'campo area', rows: '4', placeholder: 'Pega aquí la respuesta de Claude', 'aria-label': 'Respuesta de la IA' });
  const zonaVista = h('div', { class: 'zona' });
  const leer = () => {
    let r;
    try { r = leerRespuesta(respuesta.value, cats); } catch (err) { poner(zonaVista, h('p', { class: 'aviso', role: 'alert' }, err.message)); return; }
    const actual = new Map(presupuestos.map((p) => [p.id, p.importe]));
    poner(zonaVista, h('section', { class: 'tarjeta insight' },
      h('div', { class: 'linea' }, h('h2', {}, 'Propuesta'), h('span', { class: 'etiqueta-ia' }, 'IA · sin verificar')),
      r.presupuestos.length ? h('div', { class: 'lista-compacta' }, r.presupuestos.map((p) => h('div', { class: 'linea' },
        h('span', {}, mapa.get(p.id)?.nombre || p.id), h('span', { class: 'sec' }, `${actual.has(p.id) ? eurosRedondo(actual.get(p.id)) : '—'} → ${eurosRedondo(p.importe)}`)))) : null,
      r.consejos.length ? h('ul', { class: 'consejos' }, r.consejos.map((c) => h('li', {}, c))) : null,
      h('div', { class: 'botones columna' },
        r.presupuestos.length ? h('button', { type: 'button', class: 'boton', onclick: async () => {
          const previos = r.presupuestos.map((p) => presupuestos.find((x) => x.id === p.id)).filter(Boolean);
          const nuevosIds = r.presupuestos.filter((p) => !actual.has(p.id)).map((p) => p.id);
          await db.guardar('presupuestos', ...r.presupuestos);
          avisar(`${plural(r.presupuestos.length, 'presupuesto aplicado', 'presupuestos aplicados')}`, { accion: 'Deshacer', alPulsar: async () => {
            if (previos.length) await db.guardar('presupuestos', ...previos);
            for (const id of nuevosIds) await db.borrar('presupuestos', id);
          } });
          location.hash = '#/presupuesto';
        } }, 'Aplicar presupuestos') : null,
        r.consejos.length ? h('button', { type: 'button', class: 'boton sec-boton', onclick: async () => {
          const hoy = hoyISO();
          await db.guardar('ideas', ...r.consejos.map((c, i) => ({ id: `ia${Date.now()}${i}`, texto: c, creada: hoy, hecha: false, tipo: 'ia' })));
          avisar('Consejos guardados en Ideas');
        } }, 'Guardar consejos en Ideas') : null)));
  };

  poner(raiz,
    h('a', { class: 'enlace', href: '#/ajustes' }, '‹ Ajustes'),
    h('h1', {}, 'Preguntar a la IA', info('Se envía solo un resumen: totales por mes y categoría, sin nombres de personas, fechas exactas ni referencias. Revisa el texto antes de compartirlo.')),
    h('div', { class: 'dia' }, '1 · Pregunta'),
    h('div', { class: 'chips' }, PREGUNTAS.map(([id, t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(id === pregunta), onclick: () => { pregunta = id; propia.value = ''; refrescar(); } }, t))),
    propia,
    h('details', { class: 'tarjeta detalles' }, h('summary', {}, 'Ver el texto que se envía'), vista),
    h('div', { class: 'botones' },
      h('button', { type: 'button', class: 'boton', onclick: compartir }, 'Compartir con Claude'),
      h('button', { type: 'button', class: 'boton sec-boton', onclick: copiar }, 'Copiar')),
    h('div', { class: 'dia' }, '2 · Respuesta'),
    respuesta,
    h('button', { type: 'button', class: 'boton sec-boton', onclick: leer }, 'Leer respuesta'),
    zonaVista,
  );
  actualizar();
}
