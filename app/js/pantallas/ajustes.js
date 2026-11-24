// B-025: Ajustes. Copia de seguridad, seguridad (PIN, ocultar importes), datos y almacenamiento.
import * as db from '../db.js';
import { crearCopia, entregar, marcarCopia, restaurarCopia, esCopia } from '../copia.js';
import { tienePin, establecerPin, quitarPin, minutosBloqueo } from '../bloqueo.js';
import { estadoAprendizaje, categorias as leerCategorias } from '../clasificador.js';
import { h, info, plural, poner, refrescar, icono, ICONOS, nombreDia, hoyISO, setOcultos, importesOcultos, aplicarTema, etq, avisar } from '../ui.js';
import { VERSION } from '../version.js';

export async function pintar(raiz, [seccionParam] = []) {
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

  const nIdeas = (await db.todos('ideas')).filter((x) => !x.hecha).length;
  const NOMBRE_FUENTE = { biblioteca: 'Tu Excel', historial: 'Lo que ya categorizaste', comun: 'Marcas conocidas', modelo: 'Modelo que aprende', fijo: 'Importe fijo', persona: 'Por persona', mcc: 'Tipo de comercio', regla: 'Tus reglas', concepto: 'Concepto del banco', traspaso: 'Traspasos', parecido: 'Comercios parecidos', nombre: 'Palabra del nombre', pista: 'Palabras clave' };
  const secciones = {
    aprendizaje: ['Aprendizaje', async () => {
      const ap = await estadoAprendizaje();
      const fuentes = Object.entries(ap.fuentes || {}).sort((a, b) => b[1].t - a[1].t);
      const nombreCat = new Map((await leerCategorias()).map((c) => [c.id, c.nombre]));
      // B-144: dónde se equivoca más (de la medición): «real → propuesta», con la fuente que lo propuso.
      const fallos = (ap.medida?.confusiones || []).slice(0, 5).map(([k, n]) => { const [par, fuente] = k.split('·'); const [real, prop] = par.split('→'); return { real, prop, fuente, n }; });
      return [
        h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Asigna sola desde'), h('span', { class: 'sub' }, 'Por debajo, te pregunta')), h('b', { id: 'umbral' }, Math.round(ap.umbral * 100) + ' %')),
        h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Movimientos aprendidos')), h('b', {}, String(ap.entrenados))),
        ap.medida ? [
          h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Acierto en lo que asigna sola'), h('span', { class: 'sub' }, `Medido con tus ${ap.medida.n} confirmados`, info('Recorre lo que ya confirmaste como si fuera nuevo, sin contar tus reglas. Se calcula en este dispositivo.'))),
            h('b', { id: 'acierto-medido' }, ap.medida.acierto == null ? '—' : Math.round(ap.medida.acierto * 100) + ' %')),
          h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Se asignan solos')), h('b', { id: 'cobertura' }, Math.round(ap.medida.cobertura * 100) + ' %')),
          fallos.length ? h('details', { class: 'mas-cats', id: 'confusiones' }, h('summary', {}, 'Dónde se equivoca más'),
            fallos.map((f) => h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, `${nombreCat.get(f.real) || f.real} → ${nombreCat.get(f.prop) || f.prop}`),
              h('span', { class: 'sub' }, NOMBRE_FUENTE[f.fuente] || f.fuente)), h('b', {}, `${f.n}×`)))) : null,
        ] : h('p', { class: 'sec' }, 'El acierto se mide a partir de 30 movimientos confirmados.'),
        fuentes.length ? h('div', { class: 'dia' }, 'Acierto por fuente') : null,
        fuentes.map(([f, x]) => h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, NOMBRE_FUENTE[f] || f), h('span', { class: 'sub' }, `${x.a} de ${x.t}`)), h('b', {}, Math.round((x.a / Math.max(1, x.t)) * 100) + ' %'))),
        h('p', { class: 'pie izq' }, 'Se ajusta solo: las fuentes que fallan pesan menos y el umbral busca acertar el 95 %.'),
      ];
    }],
    // B-119: cómo instalar el atajo de Apple Pay (4 pasos).
    atajo: ['Atajo de Apple Pay', () => {
      const url = location.href.split('#')[0] + '#/apunte?importe=';
      const paso = (n, t, d) => h('div', { class: 'fila2 paso' }, h('b', { class: 'num-paso' }, String(n)), h('span', { class: 'txt' }, h('span', { class: 'nom' }, t), d ? h('span', { class: 'sub ajustable' }, d) : null));
      return [
        paso(1, 'Abre Atajos › Automatización', 'Nueva automatización › Cartera › Transacción'),
        paso(2, 'Elige tus tarjetas', 'Y «Ejecutar inmediatamente»'),
        paso(3, 'Añade «Abrir URL»', `${url}[Importe]&comercio=[Comercio]&fecha=[Fecha]`),
        paso(4, 'Paga con Apple Pay', 'El pago aparece en Movimientos con la marca «al momento»'),
        h('button', { type: 'button', class: 'boton sec-boton', onclick: async () => { try { await navigator.clipboard.writeText(url + '[Importe]&comercio=[Comercio]&fecha=[Fecha]'); avisar('Dirección copiada'); } catch { /* sin portapapeles */ } } }, 'Copiar la dirección'),
        h('p', { class: 'pie izq' }, 'Con la app instalada en la pantalla de inicio, iPhone abre el enlace en Safari, que guarda sus datos aparte: el pago puede no verse en la app instalada.',
          info('Es una limitación de iOS con las apps web. Mientras tanto, el pago real llega igualmente al importar el extracto.')),
      ];
    }],
    copia: ['Copia de seguridad', () => [
      h('p', { class: ultimaCopia ? 'sec' : 'aviso' }, ultimaCopia ? `Última copia: ${nombreDia(ultimaCopia)}` : 'Aún no has hecho ninguna copia',
        info('Se cifra con tu contraseña. Guárdala en Archivos o iCloud; sin la contraseña no se puede abrir. Te lo recordamos cada 7 días y tras importar.')),
      zonaCopia]],
    // B-082: qué tarjetas salen en Inicio y en qué orden.
    inicio: ['Inicio', async () => {
      const ic = await import('../inicioConfig.js');
      const cfg = await ic.leer();
      const cambiar = async (nuevo) => { await ic.guardar(nuevo); refrescar(); };
      const porId = new Map(ic.TARJETAS.map((t) => [t.id, t]));
      const medio = cfg.orden.filter((id) => id !== 'salud');
      const base = { ...cfg, orden: [...medio, 'salud'] };
      const fila = (id, i) => {
        const t = porId.get(id);
        const vis = !cfg.ocultas.includes(id);
        return h('div', { class: 'fila2', 'data-tarjeta': id },
          h('input', { type: 'checkbox', role: 'switch', class: 'interruptor', checked: vis, 'aria-label': `Mostrar ${t.nombre}`, onchange: (e) => cambiar(ic.alternar(cfg, id, e.target.checked)) }),
          h('span', { class: 'txt' }, h('span', { class: 'nom' }, t.nombre), h('span', { class: 'sub' }, t.sub)),
          i === undefined ? null : h('span', { class: 'botones-orden' },
            h('button', { type: 'button', class: 'boton-icono', 'aria-label': `Subir ${t.nombre}`, disabled: i === 0, onclick: () => cambiar(ic.mover(base, id, -1)) }, icono('M6 15l6-6 6 6')),
            h('button', { type: 'button', class: 'boton-icono', 'aria-label': `Bajar ${t.nombre}`, disabled: i === medio.length - 1, onclick: () => cambiar(ic.mover(base, id, 1)) }, icono('M6 9l6 6 6-6'))));
      };
      return [
        h('div', { class: 'orden-inicio' }, medio.map((id, i) => fila(id, i)), fila('salud')),
        h('p', { class: 'pie izq' }, '«Te quedan» va siempre arriba, y lo pendiente (revisar, importar, copia) abajo cuando haya algo.'),
      ];
    }],
    apariencia: ['Apariencia', () => [h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Tema' }, botonesTema)]],
    seguridad: ['Seguridad', () => [
      h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'PIN'), h('span', { class: 'sub' }, pin ? 'Activado' : 'Desactivado')),
        pin ? h('button', { type: 'button', class: 'enlace', onclick: async () => { await quitarPin(); refrescar(); } }, 'Quitar')
          : h('button', { type: 'button', class: 'enlace', onclick: formPin }, 'Activar')),
      zonaPin,
      pin ? h('label', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Bloquear al volver tras')),
        h('select', { class: 'campo corto', 'aria-label': 'Minutos para bloquear', onchange: (e) => db.guardar('ajustes', { clave: 'bloqueoMin', valor: Number(e.target.value) }) },
          [0, 1, 5, 15, 60].map((n) => h('option', { value: n, selected: n === minutos }, n === 0 ? 'Siempre' : `${n} min`)))) : null,
      h('label', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Ocultar importes')), ocultar)]],
    almacenamiento: ['Almacenamiento', () => [
      h('div', { class: 'fila' }, h('span', { class: 'txt' }, h('span', { class: 'nom' }, plural(nMov, 'movimiento')),
        h('span', { class: 'sub', id: 'persistencia' }, `${uso ? Math.ceil(uso.usage / 1024) + ' KB' : '—'} · ${persistente ? 'protegido frente a borrado' : 'el sistema podría borrarlo si falta espacio'}`))),
      h('p', { class: 'pie izq' }, 'Borrar todo elimina los datos de este dispositivo. Haz antes una copia.'),
      borrarTxt,
      h('button', { type: 'button', class: 'boton peligro', onclick: async () => {
        if (borrarTxt.value.trim().toUpperCase() !== 'BORRAR') { borrarTxt.setAttribute('aria-invalid', 'true'); return; }
        for (const a of Object.keys(db.ALMACENES)) await db.vaciar(a);
        location.hash = '#/inicio';
        location.reload();
      } }, 'Borrar todos los datos')]],
  };

  // Una sección concreta: #/ajustes/<sección>
  if (secciones[seccionParam]) {
    const [titulo, cuerpo] = secciones[seccionParam];
    return poner(raiz, h('a', { class: 'enlace', href: '#/ajustes' }, '‹ Ajustes'), h('h1', {}, titulo), h('div', { class: 'tarjeta ajustes' }, await cuerpo()));
  }

  // Menú (v2.4): tus datos, seguridad y app, como en el lienzo.
  const op = (href, icon, color, texto, detalle) => {
    const ic = h('span', { class: 'chip-cat p' }, icono(icon));
    ic.style.background = `var(--c-${color}-f)`; ic.style.color = `var(--c-${color}-t)`;
    return h('a', { class: 'fila2', href }, ic, h('span', { class: 'txt' }, h('span', { class: 'nom' }, texto)), detalle ? h('span', { class: 'der-sec' }, detalle) : null, icono('M9.5 6 15.5 12l-6 6'));
  };
  const nCats = (await db.todos('categorias')).filter((c) => !c.oculta).length;
  const ap = await estadoAprendizaje().catch(() => null);
  poner(raiz,
    h('a', { class: 'enlace', href: '#/inicio' }, '‹ Inicio'),
    h('h1', {}, 'Ajustes'),
    etq('Tus datos'),
    h('div', { class: 't menu' },
      op('#/categorias', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', 'naranja', 'Categorías', String(nCats)),
      op('#/biblioteca', 'M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5V20h16V9.5M9 20v-5h6v5', 'naranja', 'Comercios'),
      op('#/reglas', 'M5 7h14M5 12h10M5 17h6', 'naranja', 'Reglas', String(reglas.filter((r) => r.origen === 'usuario').length)),
      op('#/ajustes/aprendizaje', 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6', 'verde', 'Aprendizaje', ap?.medida?.acierto != null ? Math.round(ap.medida.acierto * 100) + ' %' : ''),
      op('#/importar', 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14', 'gris', 'Importar y rutina'),
      op('#/ajustes/atajo', 'M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z', 'gris', 'Atajo de Apple Pay')),
    etq('Seguridad'),
    h('div', { class: 't menu' },
      op('#/ajustes/copia', 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3ZM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3', 'azul', 'Copia cifrada', ultimaCopia ? nombreDia(ultimaCopia).toLowerCase() : 'Sin copia'),
      op('#/ajustes/seguridad', 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z', 'azul', 'Bloqueo con PIN', pin ? 'Sí' : 'No')),
    etq('App'),
    h('div', { class: 't menu' },
      op('#/ajustes/inicio', 'M4 10.5 12 4l8 6.5V20h-5v-6H9v6H4z', 'morado', 'Inicio'),
      op('#/ajustes/apariencia', 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z', 'morado', 'Apariencia', { auto: 'Automática', claro: 'Clara', oscuro: 'Oscura' }[tema]),
      op('#/ajustes/almacenamiento', 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3ZM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3', 'gris', 'Almacenamiento', uso ? Math.ceil(uso.usage / 1024 / 102.4) / 10 + ' MB' : ''),
      op('#/bienvenida', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16v-4M12 8h.01', 'gris', 'Ver la bienvenida')),
    h('p', { class: 'pie' }, `Finanzas ${VERSION} · tus datos solo están en este dispositivo`),
  );
}
