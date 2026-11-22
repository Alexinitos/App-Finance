// B-009: catálogo inicial (basado en la hoja Lista del Excel del usuario), con icono y color.
// tipo: gasto | ingreso | ahorro | traspaso. Ahorro y traspaso no cuentan como gasto.

const I = {
  sueldo: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14',
  vuelta: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
  mas: 'M12 5v14M5 12h14',
  casa: 'M4 11.5 12 4.5l8 7M6 10v10h12V10M10 20v-6h4v6',
  llave: 'M14.5 4.5a4 4 0 1 1-3.6 5.7L4 17v3h3v-2h2v-2h2l1.6-1.6',
  rayo: 'M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z',
  movil: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM11 18h2',
  wifi: 'M3.5 9a12 12 0 0 1 17 0M6.5 12.5a7.5 7.5 0 0 1 11 0M9.5 16a3 3 0 0 1 5 0M12 19.5h.01',
  bus: 'M7 4h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM5 11h14M8 20l1.5-3M16 20l-1.5-3',
  chispa: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6',
  tv: 'M4 6h16v11H4zM9 21h6M12 17v4',
  manzana: 'M12 7c-1-2-4-2.5-5.5-.5S5 13 7 17s3.5 4 5 3c1.5 1 3 1 5-3s1.5-8.5 0-10.5S13 5 12 7ZM12 7c0-2 1-3.5 3-4',
  carro: 'M3 4h2.5l2 10h10l2-7.5H6.5M9.5 19h.01M17 19h.01',
  maletin: 'M4 8h16v11H4zM9 8V5h6v3',
  tienda: 'M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5V20h16V9.5M9 20v-5h6v5',
  tijeras: 'M6 7.5a2.5 2.5 0 1 0 0-.01M6 16.5a2.5 2.5 0 1 0 0-.01M8 8.5 20 18M8 15.5 20 6',
  cubiertos: 'M7 3v7a2 2 0 0 0 2 0V3M8 10v11M16 21V3c-2 1-3 4-3 7h3',
  copa: 'M7 3h10l-1 7a4 4 0 0 1-8 0L7 3ZM12 14v7M8.5 21h7',
  ticket: 'M4 8V6h16v2a2 2 0 0 0 0 4v2H4v-2a2 2 0 0 0 0-4ZM4 14v4h16v-4',
  surtidor: 'M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M4 20h11M5 10h9M14 8h2.5L19 10.5V17a1.5 1.5 0 0 1-3 0v-3h-2',
  coche: 'M5 16v-4l1.8-4.5A2 2 0 0 1 8.6 6h6.8a2 2 0 0 1 1.8 1.5L19 12v4M5 12h14M7 16v2M17 16v2M8 14h.01M16 14h.01',
  estrella: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9L3.5 9.7l5.9-.8L12 3.5Z',
  musica: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-2.5-2.5M19 16a2.5 2.5 0 1 1-2.5-2.5',
  pesa: 'M3 12h18M6 8v8M18 8v8M3.5 10v4M20.5 10v4',
  camiseta: 'M8 4 4 7l2.5 3L8 9v10h8V9l1.5 1L20 7l-4-3a4 4 0 0 1-8 0Z',
  cama: 'M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M6.5 11.5h.01',
  avion: 'M10.5 13.5 4 11l1-2 7 1 4.5-5a1.5 1.5 0 0 1 2 2l-5 4.5 1 7-2 1-2.5-6.5',
  plato: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM12 15a3 3 0 1 0 0-6',
  mapa: 'M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4ZM9 4v14M15 6v14',
  maleta: 'M6 7h12v13H6zM9 7V4h6v3M9 11v5M15 11v5',
  puntos: 'M6 12h.01M12 12h.01M18 12h.01',
  hucha: 'M12 3.5l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9v-5l7-3Z',
  salvavidas: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6',
  humo: 'M3 16h14v3H3zM19 16v3M21 16v3M17 12c0-2 2-2 2-4M20 12c0-2 2-2 2-4',
  grafica: 'M3.5 17 9.5 11l4 4 7-7.5M15 7.5h5.5V13',
  flechas: 'M5 8h13l-3-3M19 16H6l3 3',
  balanza: 'M12 4v16M5 20h14M6 8h12M6 8l-3 6a3 3 0 0 0 6 0L6 8ZM18 8l-3 6a3 3 0 0 0 6 0l-3-6Z',
  persona: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0',
  salud: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10ZM12 9v5M9.5 11.5h5',
  libro: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15ZM4 20.5A2.5 2.5 0 0 0 6.5 23H20',
  escudo: 'M12 3.5l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9v-5l7-3Z',
  regalo: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1',
};
export const ICONOS_CAT = I;

// v2.2: colores como variables CSS (cambian solos con el tema). LEGADO traduce los colores guardados antes.
const COLORES = ['verde', 'azul', 'naranja', 'morado', 'rosa', 'gris', 'ocre', 'turquesa'];
const C = Object.fromEntries(COLORES.map((n) => [n, [`var(--c-${n}-f)`, `var(--c-${n}-t)`]]));
const LEGADO = {
  '#1B7A36': 'verde', '#0A66D8': 'azul', '#C2570C': 'naranja', '#6B3FA0': 'morado', '#B0245A': 'rosa', '#44546A': 'gris', '#8A6100': 'ocre', '#0B7A7A': 'turquesa',
};
export function conTonos(c) {
  const n = LEGADO[String(c.tinta || '').toUpperCase()];
  return n ? { ...c, fondo: C[n][0], tinta: C[n][1] } : c;
}

// v2.4 (B-122): dos niveles. Grupos con su color (todas sus subcategorías lo heredan) y tipo por defecto.
export const GRUPOS_BASE = [
  ['ingresos', 'Ingresos', 'ingreso', 'verde', 'sueldo'],
  ['casa', 'Casa', 'gasto', 'azul', 'casa'],
  ['comida', 'Comida', 'gasto', 'naranja', 'carro'],
  ['movilidad', 'Movilidad', 'gasto', 'turquesa', 'bus'],
  ['personal', 'Personal', 'gasto', 'rosa', 'persona'],
  ['ocio', 'Ocio y viajes', 'gasto', 'morado', 'estrella'],
  ['otros', 'Otros', 'gasto', 'gris', 'puntos'],
  ['ahorro', 'Ahorro e inversión', 'ahorro', 'ocre', 'hucha'],
  ['fuera', 'Fuera del presupuesto', 'traspaso', 'gris', 'flechas'],
].map(([id, nombre, tipo, color, icono], orden) => ({ id, nombre, tipo, color, icono: I[icono], orden }));
export const COLORES_GRUPO = COLORES;
export const tonosDe = (color) => C[color] || C.gris;

// [id, nombre, grupo, tipo, icono]. Salen de la hoja Lista del Excel del usuario, ordenadas por grupo.
const BASE = [
  ['sueldo', 'Sueldo', 'ingresos', 'ingreso', 'sueldo'],
  ['reembolsos', 'Reembolsos', 'ingresos', 'ingreso', 'vuelta'],
  ['otros-ingresos', 'Otros ingresos', 'ingresos', 'ingreso', 'mas'],
  ['alquiler', 'Alquiler', 'casa', 'gasto', 'casa'],
  ['luz', 'Luz y suministros', 'casa', 'gasto', 'rayo'],
  ['telefono', 'Teléfono', 'casa', 'gasto', 'movil'],
  ['internet', 'Internet', 'casa', 'gasto', 'wifi'],
  ['ia', 'Apps e IA', 'casa', 'gasto', 'chispa'],
  ['apple', 'Apple', 'casa', 'gasto', 'manzana'],
  ['mantenimiento', 'Hogar y mantenimiento', 'casa', 'gasto', 'llave'],
  ['supermercado', 'Supermercado', 'comida', 'gasto', 'carro'],
  ['tiendas', 'Tiendas y máquinas', 'comida', 'gasto', 'tienda'],
  ['restaurante', 'Restaurantes', 'comida', 'gasto', 'cubiertos'],
  ['comida-empresa', 'Comida en el trabajo', 'comida', 'gasto', 'maletin'],
  ['bar', 'Bares y cafés', 'comida', 'gasto', 'copa'],
  ['transporte', 'Transporte público', 'movilidad', 'gasto', 'bus'],
  ['taxis', 'Taxi y VTC', 'movilidad', 'gasto', 'coche'],
  ['coche', 'Coche y gasolina', 'movilidad', 'gasto', 'surtidor'],
  ['ropa', 'Ropa y accesorios', 'personal', 'gasto', 'camiseta'],
  ['salud', 'Salud', 'personal', 'gasto', 'salud'],
  ['gimnasio', 'Gimnasio', 'personal', 'gasto', 'pesa'],
  ['peluqueria', 'Peluquería y cuidado', 'personal', 'gasto', 'tijeras'],
  ['tabaco', 'Tabaco', 'personal', 'gasto', 'humo'],
  ['formacion', 'Formación', 'personal', 'gasto', 'libro'],
  ['entretenimiento', 'Planes', 'ocio', 'gasto', 'estrella'],
  ['otros-ocio', 'Otros planes', 'ocio', 'gasto', 'estrella'],
  ['entradas-discoteca', 'Entradas discoteca', 'ocio', 'gasto', 'ticket'],
  ['gastos-discoteca', 'Gastos discoteca', 'ocio', 'gasto', 'musica'],
  ['netflix', 'Ocio digital', 'ocio', 'gasto', 'tv'],
  ['viajes-alojamiento', 'Viajes · alojamiento', 'ocio', 'gasto', 'cama'],
  ['viajes-transporte', 'Viajes · transporte', 'ocio', 'gasto', 'avion'],
  ['viajes-comidas', 'Viajes · comidas', 'ocio', 'gasto', 'plato'],
  ['viajes-salidas', 'Viajes · salidas', 'ocio', 'gasto', 'mapa'],
  ['viajes-otros', 'Viajes · otros', 'ocio', 'gasto', 'maleta'],
  ['impuestos', 'Impuestos y bancos', 'otros', 'gasto', 'balanza'],
  ['seguros', 'Seguros', 'otros', 'gasto', 'escudo'],
  ['regalos', 'Regalos y donaciones', 'otros', 'gasto', 'regalo'],
  ['otros', 'Otros', 'otros', 'gasto', 'puntos'],
  ['ahorros', 'Ahorros', 'ahorro', 'ahorro', 'hucha'],
  ['emergencia', 'Fondo de emergencia', 'ahorro', 'ahorro', 'salvavidas'],
  ['inversiones', 'Inversiones', 'ahorro', 'ahorro', 'grafica'],
  ['traspaso', 'Entre tus cuentas', 'fuera', 'traspaso', 'flechas'],
];

const colorDe = (gid) => (GRUPOS_BASE.find((g) => g.id === gid) || GRUPOS_BASE[6]).color;
export const CATALOGO = BASE.map(([id, nombre, grupo, tipo, icono], orden) => ({
  id, nombre, grupo, tipo, icono: I[icono], fondo: C[colorDe(grupo)][0], tinta: C[colorDe(grupo)][1], orden, oculta: false,
}));

// Migración a la v2.4: grupo nuevo de cada categoría del catálogo anterior y nombres que cambian
// (solo si el usuario no los había renombrado).
export const GRUPO_V24 = Object.fromEntries(BASE.map(([id, , grupo]) => [id, grupo]));
export const NOMBRE_ANTERIOR = {
  luz: 'Luz', ia: 'IA (ChatGPT, Claude)', mantenimiento: 'Mantenimiento', 'comida-empresa': 'Comida empresa', bar: 'Bar',
  transporte: 'Transporte común', taxis: 'Taxis / VTC', peluqueria: 'Peluquería', entretenimiento: 'Entretenimiento',
  'otros-ocio': 'Otros gastos ocio', netflix: 'Netflix', impuestos: 'Impuestos', traspaso: 'Traspaso entre cuentas',
};
export const NUEVAS_V24 = ['salud', 'formacion', 'seguros', 'regalos'];
// Grupos del catálogo anterior (texto) → grupo nuevo, para categorías creadas por el usuario.
export const GRUPO_ANTERIOR = { Ingresos: 'ingresos', Vivienda: 'casa', Facturas: 'casa', Transporte: 'movilidad', Suscripciones: 'ocio',
  Comida: 'comida', Ocio: 'ocio', Personal: 'personal', Viajes: 'ocio', Otros: 'otros', Ahorro: 'ahorro' };
export const grupoPorTipo = (tipo) => ({ ingreso: 'ingresos', ahorro: 'ahorro', traspaso: 'fuera' }[tipo] || 'otros');

export const PENDIENTE = { id: null, nombre: 'Por revisar', icono: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01', fondo: 'var(--naranja-suave)', tinta: 'var(--naranja-texto)' };

// Nombres del Excel (hoja Lista y Base de Mapeo) → id del catálogo.
const ALIAS = {
  'sueldo': 'sueldo', 'reembolsos': 'reembolsos', 'otros ingresos': 'otros-ingresos', 'alquiler': 'alquiler',
  'mantenimiento': 'mantenimiento', 'luz': 'luz', 'telefono': 'telefono', 'internet': 'internet',
  'internet y telefono': 'internet', 'transporte comun': 'transporte', 'transporte': 'transporte',
  'chat gpt': 'ia', 'subscripciones': 'ia', 'netflix': 'netflix', 'apple': 'apple', 'supermercado': 'supermercado',
  'comida empresa': 'comida-empresa', 'maquinas, paki': 'tiendas', 'peluqueria': 'peluqueria',
  'comida restaurante': 'restaurante', 'comida fuera de casa': 'restaurante', 'bar': 'bar', 'cerveza': 'bar',
  'entradas discotecas': 'entradas-discoteca', 'gastos discoteca': 'gastos-discoteca', 'taxis/vtc': 'taxis',
  'entretenimiento': 'entretenimiento', 'otros gastos ocio': 'otros-ocio', 'gimnasio': 'gimnasio',
  'ropa y accesorios': 'ropa', 'viajes - alojamiento': 'viajes-alojamiento', 'viajes- transporte': 'viajes-transporte',
  'viajes- comidas': 'viajes-comidas', 'viajes - salidas': 'viajes-salidas', 'viajes - otros gastos viajes': 'viajes-otros',
  'otros': 'otros', 'ahorros': 'ahorros', 'fondos de emergencia': 'emergencia', 'tabaco': 'tabaco', 'inversiones': 'inversiones',
  'impuestos': 'impuestos',
};

export function idDesdeExcel(nombre) {
  const k = String(nombre ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/…/g, '').trim();
  return ALIAS[k] ?? null;
}
