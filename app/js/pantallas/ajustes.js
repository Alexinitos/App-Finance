// B-025: Ajustes. Copia de seguridad, seguridad (PIN, ocultar importes), datos y almacenamiento.
import * as db from '../db.js';
import { crearCopia, entregar, marcarCopia, restaurarCopia, esCopia } from '../copia.js';
import { tienePin, establecerPin, quitarPin, minutosBloqueo } from '../bloqueo.js';
import { h, poner, refrescar, icono, ICONOS, nombreDia, hoyISO, setOcultos, importesOcultos, aplicarTema } from '../ui.js';
import { VERSION } from '../version.js';

function seccion(titulo, ...hijos) {
  return [h('div', { class: 'dia' }, titulo), h('div', { class: 'tarjeta ajustes' }, ...hijos)];
}

function filaEnlace(href, texto, detalle) {
  return h('a', { class: 'fila', href }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, texto), detalle ? h('span', { class: 'sub' }, detalle) : null), icono('M9 5.5 15.5 12 9 18.5'));
}

export async function pintar(raiz) {
  const ultimaCopia = (await db.obtener('ajustes', 'ultimaCopia'))?.valor;
  const pin = await tienePin();
  const minutos = await minutosBloqueo();
  const nMov = await db.contar('movimientos');
  const reglas = await db.todos('reglas');
  const persistente = await navigator.storage?.persisted?.().catch(() => null);
  const uso = await navigator.storage?.estimate?.().catch(() => null);

  // Copia
  const zonaCopia = h('div', { class: 'zona' });
  const pass1 = h('input', { type: 'password', class: 'campo', autocomplete: 'new-password', placeholder: 'Contraseña de la copia', 'aria-label': 'Contraseña de la copia' });
  const pass2 = h('input', { type: 'password', class: 'campo', autocomplete: 'new-password', placeholder: 'Repite la contraseña', 'aria-label': 'Repite la contraseña' });
  const msgCopia = h('p', { class: 'mensaje', role: 'status' });
  const hacer = h('button', { type: 'button', class: 'boton', onclick: async () => {
    if (pass1.value.length < 6) { msgCopia.textContent = 'Mínimo 6 caracteres'; return; }
    if (pass1.value !== pass2.value) { msgCopia.textContent = 'Las contraseñas no coinciden'; return; }
    hacer.disabled = true;
    msgCopia.textContent = 'Cifrando…';
    const f = await crearCopia(pass1.value);
    const r = await entregar(f);
    if (r !== 'cancelada') { await marcarCopia(); msgCopia.textContent = r === 'compartida' ? 'Copia guardada' : 'Copia descargada'; }
    else msgCopia.textContent = '';
    hacer.disabled = false;
  } }, 'Hacer copia');

  const ficheroRest = h('input', { type: 'file', accept: '.json,application/json', class: 'oculto', id: 'fichero-copia', onchange: (e) => e.target.files[0] && pedirRestaurar(e.target.files[0]) });
  async function pedirRestaurar(f) {
    const texto = await f.text();
    if (!esCopia(texto)) { msgCopia.textContent = 'Ese fichero no es una copia de Finanzas'; return; }
    const pass = h('input', { type: 'password', class: 'campo', placeholder: 'Contraseña', 'aria-label': 'Contraseña de la copia a restaurar' });
    const msg = h('p', { class: 'mensaje', role: 'alert' });
    const ir = (modo) => async () => {
      msg.textContent = 'Descifrando…';
      try {
        const r = await restaurarCopia(texto, pass.value, modo);
        poner(zonaCopia, h('p', { class: 'ok' }, icono(ICONOS.ok), `Restaurada: ${r.n} registros (copia del ${nombreDia(r.creada.slice(0, 10))})`));
        setTimeout(() => location.reload(), 1200);
      } catch (err) { msg.textContent = err.message; }
    };
    poner(zonaCopia, h('p', { class: 'sec' }, f.name), pass, msg,
      h('div', { class: 'botones' },
        h('button', { type: 'button', class: 'boton sec-boton', onclick: ir('fusionar') }, 'Añadir lo que falta'),
        h('button', { type: 'button', class: 'boton', onclick: ir('reemplazar') }, 'Reemplazar todo')),
      h('p', { class: 'pie' }, 'Reemplazar borra lo que hay en este dispositivo.'));
  }
  poner(zonaCopia, pass1, pass2, msgCopia, hacer,
    h('label', { for: 'fichero-copia', class: 'boton sec-boton' }, 'Restaurar una copia'), ficheroRest);

  // Seguridad
  const zonaPin = h('div', { class: 'zona' });
  function formPin() {
    const a = h('input', { type: 'password', inputmode: 'numeric', class: 'campo', maxlength: '6', placeholder: 'Nuevo PIN (4 a 6 cifras)', 'aria-label': 'Nuevo PIN', autocomplete: 'off' });
    const b = h('input', { type: 'password', inputmode: 'numeric', class: 'campo', maxlength: '6', placeholder: 'Repite el PIN', 'aria-label': 'Repite el PIN', autocomplete: 'off' });
    const m = h('p', { class: 'mensaje', role: 'alert' });
    poner(zonaPin, a, b, m, h('button', { type: 'button', class: 'boton', onclick: async () => {
      if (a.value !== b.value) { m.textContent = 'Los PIN no coinciden'; return; }
      try { await establecerPin(a.value); refrescar(); } catch (e) { m.textContent = e.message; }
    } }, 'Guardar PIN'));
  }
  const ocultar = h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: importesOcultos(), 'aria-label': 'Ocultar importes',
    onchange: async (e) => { await db.guardar('ajustes', { clave: 'ocultos', valor: e.target.checked }); setOcultos(e.target.checked); } });

  const tema = (await db.obtener('ajustes', 'tema'))?.valor || 'auto';
  const botonesTema = [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(tema === id),
    onclick: async () => { aplicarTema(id); await db.guardar('ajustes', { clave: 'tema', valor: id }); botonesTema.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id))); } }, t));
  botonesTema.forEach((b, i) => { b.dataset.id = ['auto', 'claro', 'oscuro'][i]; });

  const borrarTxt = h('input', { type: 'text', class: 'campo', placeholder: 'Escribe BORRAR', 'aria-label': 'Confirmar borrado' });

  poner(raiz,
    h('a', { class: 'enlace', href: '#/inicio' }, '‹ Inicio'),
    h('h1', {}, 'Ajustes'),
    seccion('Copia de seguridad',
      h('p', { class: ultimaCopia ? 'sec' : 'aviso' }, ultimaCopia ? `Última copia: ${nombreDia(ultimaCopia)}` : 'Aún no has hecho ninguna copia'),
      h('p', { class: 'pie izq' }, 'Se cifra con tu contraseña. Guárdala en Archivos o iCloud; sin la contraseña no se puede abrir.'),
      zonaCopia),
    seccion('Apariencia', h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Tema' }, botonesTema)),
    seccion('Seguridad',
      h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'PIN'), h('span', { class: 'sub' }, pin ? 'Activado' : 'Desactivado')),
        pin ? h('button', { type: 'button', class: 'enlace', onclick: async () => { await quitarPin(); refrescar(); } }, 'Quitar')
          : h('button', { type: 'button', class: 'enlace', onclick: formPin }, 'Activar')),
      zonaPin,
      pin ? h('label', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Bloquear al volver tras')),
        h('select', { class: 'campo corto', 'aria-label': 'Minutos para bloquear', onchange: (e) => db.guardar('ajustes', { clave: 'bloqueoMin', valor: Number(e.target.value) }) },
          [0, 1, 5, 15, 60].map((n) => h('option', { value: n, selected: n === minutos }, n === 0 ? 'Siempre' : `${n} min`)))) : null,
      h('label', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Ocultar importes')), ocultar)),
    seccion('Datos',
      filaEnlace('#/categorias', 'Categorías'),
      filaEnlace('#/reglas', 'Reglas aprendidas', `${reglas.filter((r) => r.origen === 'usuario').length} tuyas · ${reglas.filter((r) => r.origen === 'excel').length} de tu Excel`),
      filaEnlace('#/rutina', 'Rutina de importación'),
      filaEnlace('#/recurrentes', 'Cargos fijos y avisos'),
      h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Almacenamiento'),
        h('span', { class: 'sub', id: 'persistencia' }, `${nMov} movimientos · ${uso ? Math.ceil(uso.usage / 1024) + ' KB' : '—'} · ${persistente ? 'protegido frente a borrado' : 'el sistema podría borrarlo si falta espacio'}`)))),
    seccion('Borrar todo',
      h('p', { class: 'pie izq' }, 'Borra todos los datos de este dispositivo. Haz antes una copia.'),
      borrarTxt,
      h('button', { type: 'button', class: 'boton peligro', onclick: async () => {
        if (borrarTxt.value.trim().toUpperCase() !== 'BORRAR') { borrarTxt.setAttribute('aria-invalid', 'true'); return; }
        for (const a of Object.keys(db.ALMACENES)) await db.vaciar(a);
        location.hash = '#/inicio';
        location.reload();
      } }, 'Borrar todos los datos')),
    h('p', { class: 'pie' }, `Versión ${VERSION} · ${hoyISO()}`),
  );
}
