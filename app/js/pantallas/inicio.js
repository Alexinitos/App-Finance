// Inicio provisional (el diseño completo con anillos es B-018, v0.4).
import * as db from '../db.js';
import { categorias } from '../clasificador.js';
import { h, poner, icono, ICONOS, euros, hoyISO, MESES_LARGOS } from '../ui.js';
import { VERSION } from '../version.js';

export async function pintar(raiz) {
  const hoy = hoyISO();
  const mes = hoy.slice(0, 7);
  const movs = await db.todos('movimientos');
  const delMes = movs.filter((m) => m.fecha.startsWith(mes));
  const tipos = new Map((await categorias()).map((c) => [c.id, c.tipo]));
  // Gasto = salidas que no son ahorro ni traspaso (los pendientes cuentan como gasto hasta revisarlos).
  const gastado = -delMes.filter((m) => m.importe < 0 && !['ahorro', 'traspaso'].includes(tipos.get(m.categoria))).reduce((s, m) => s + m.importe, 0);
  const porRevisar = movs.filter((m) => !m.categoria).length;
  const ultima = (await db.obtener('ajustes', 'ultimaImportacion'))?.valor;
  const dias = ultima ? Math.round((Date.parse(hoy) - Date.parse(ultima)) / 86400000) : null;

  poner(raiz,
    h('h1', {}, MESES_LARGOS[Number(mes.slice(5)) - 1]),
    h('section', { class: 'tarjeta' }, h('span', { class: 'sec' }, 'Gastado este mes'), h('div', { class: 'grande' }, euros(gastado))),
    porRevisar ? h('a', { class: 'tarjeta fila', href: '#/revisar' },
      h('span', { class: 'icono' }, icono(ICONOS.revisar)),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, `${porRevisar} por revisar`))) : null,
    h('a', { class: 'tarjeta fila', href: '#/importar' },
      h('span', { class: 'icono', 'data-tono': 'azul' }, icono(ICONOS.bajar)),
      h('span', { class: 'txt' }, h('span', { class: 'nom' }, 'Trae tu extracto'),
        h('span', { class: 'sub' }, dias === null ? 'Aún no has importado nada' : dias === 0 ? 'Último hoy' : `Último hace ${dias} días`))),
    h('p', { class: 'pie' }, h('a', { class: 'enlace', href: '#/categorias' }, 'Categorías'), ' · Versión ', h('span', { id: 'v' }, VERSION)),
  );
}
