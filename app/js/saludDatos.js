// Salud financiera (B-148): reúne los datos de la base para salud.js y guarda las deudas marcadas.
// ajustes.salud = { sinDeudas: bool, deudas: { idDelCargoFijo: 'hipoteca' | 'prestamo' | 'tarjeta' } }
import * as db from './db.js';
import { categorias, grupos as leerGrupos } from './clasificador.js';
import { presupuestoGrupos } from './calculos.js';
import { cuentas as leerCuentas } from './patrimonio.js';
import { estado as estadoRecurrentes } from './pantallas/recurrentes.js';
import { entradas, puntuar, palancas, evolucion } from './salud.js';
import { hoyISO } from './ui.js';

export const TIPOS_DEUDA = { hipoteca: 'Hipoteca', prestamo: 'Préstamo', tarjeta: 'Tarjeta' };

export async function ajustesSalud() {
  const v = (await db.obtener('ajustes', 'salud'))?.valor || {};
  return { sinDeudas: !!v.sinDeudas, deudas: v.deudas && !Array.isArray(v.deudas) ? v.deudas : {} };
}

export async function guardarAjustesSalud(valor) {
  await db.guardar('ajustes', { clave: 'salud', valor: { sinDeudas: !!valor.sinDeudas, deudas: valor.deudas || {} } });
}

export async function datosSalud(hoy = hoyISO()) {
  const [movs, cats, gs, base, cs, rec, ajustes] = await Promise.all([db.todos('movimientos'), categorias(), leerGrupos(),
    db.todos('presupuestos'), leerCuentas(), estadoRecurrentes(), ajustesSalud()]);
  const pg = presupuestoGrupos(new Map(base.map((p) => [p.id, p.importe])), movs, cats, hoy.slice(0, 7), false, gs);
  return { movs, tipos: new Map(cats.map((c) => [c.id, c.tipo])), cuentas: cs, recurrentes: rec.aprobados, mapa: rec.mapa,
    presupuestoGasto: pg.gasto, ajustes, hoy };
}

// Todo lo que pintan la pantalla y los accesos: entradas, resultado, palancas y evolución de 6 meses.
export async function salud(hoy) {
  const datos = await datosSalud(hoy);
  const e = entradas(datos);
  const r = puntuar(e);
  return { datos, e, r, palancas: r.sinDatos ? [] : palancas(e), evolucion: r.sinDatos ? [] : evolucion(datos, 6) };
}

// Para los accesos (píldora de Inicio y tarjeta de Análisis): solo el total, el nivel y la diferencia con hace un mes.
export async function resumenSalud(hoy = hoyISO()) {
  const datos = await datosSalud(hoy);
  const r = puntuar(entradas(datos));
  if (r.sinDatos) return r;
  const [hace] = evolucion(datos, 2);
  return { ...r, dif: hace?.total == null ? null : r.total - hace.total };
}
