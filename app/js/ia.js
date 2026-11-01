// B-079: preguntar a la IA sin servidor. La app genera un prompt con un resumen ANONIMIZADO
// (sin nombres de personas, sin fechas exactas, sin referencias ni números largos) y luego importa
// la respuesta en un formato fijo ("finanzas-ia"), validada y con vista previa.
import { totales, rangoMes, mesRelativo } from './calculos.js';

export const PREGUNTAS = [
  ['ahorrar', '¿En qué puedo ahorrar?'],
  ['presupuesto', 'Propónme un presupuesto mensual realista'],
  ['normal', '¿Mis gastos son razonables para mis ingresos?'],
  ['mes', 'Analiza mi último mes'],
];

const limpiar = (s) => String(s ?? '')
  .replace(/\S+@\S+/g, '[correo]').replace(/https?:\/\/\S+/g, '[enlace]').replace(/\d{5,}/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
const e = (c) => Math.round(c / 100);

export function generarPrompt({ pregunta, propia, movs, cats, presupuestos, recurrentes, mes, meses = 3 }) {
  const tipos = new Map(cats.map((c) => [c.id, c.tipo]));
  const nombre = new Map(cats.map((c) => [c.id, c.nombre]));
  const lista = Array.from({ length: meses }, (_, i) => mesRelativo(mes, -(meses - 1 - i)));
  const filas = lista.map((m, i) => ({ etiqueta: `Mes ${i + 1}${i === meses - 1 ? ' (el más reciente)' : ''}`, t: totales(movs, tipos, ...rangoMes(m)) }));
  const usadas = [...new Set(filas.flatMap((f) => [...f.t.gasto.keys()]))].filter((id) => filas.some((f) => (f.t.gasto.get(id) || 0) > 0));
  const texto = PREGUNTAS.find((p) => p[0] === pregunta)?.[1] || limpiar(propia).slice(0, 300) || PREGUNTAS[0][1];
  const lineas = [
    'Eres un asesor prudente de finanzas personales. Responde en español, en pocas líneas, con 3 a 5 acciones concretas.',
    'No des consejo de inversión concreto (productos, valores) ni asesoramiento fiscal o legal; si hace falta, recomienda un profesional.',
    'Los datos están anonimizados: importes en euros redondeados, meses relativos, sin nombres de personas.',
    '',
    `Pregunta: ${texto}`,
    '',
    'Resumen por mes (ingresos · gastos · ahorrado en cuentas de ahorro/inversión · balance):',
    ...filas.map((f) => `- ${f.etiqueta}: ${e(f.t.ingresos)} · ${e(f.t.gastos)} · ${e(f.t.ahorrado)} · ${e(f.t.saldo)}`),
    '',
    'Gasto por categoría (id · nombre: ' + filas.map((f) => f.etiqueta.split(' (')[0]).join(' / ') + '):',
    ...usadas.map((id) => `- ${id} · ${nombre.get(id)}: ${filas.map((f) => e(f.t.gasto.get(id) || 0)).join(' / ')}`),
    filas.some((f) => f.t.pendienteGasto) ? `- sin categoría: ${filas.map((f) => e(f.t.pendienteGasto)).join(' / ')}` : null,
    '',
    presupuestos.length ? 'Presupuesto mensual actual: ' + presupuestos.map((p) => `${p.id} ${e(p.importe)}`).join(', ') : 'Aún no hay presupuesto mensual.',
    recurrentes.length ? 'Cargos fijos: ' + recurrentes.filter((r) => !/^(BIZUM|TRANSFERENCIA)/.test(r.id)).map((r) => `${limpiar(r.nombre)} ${e(Math.abs(r.importe))} (${r.periodo})`).join(', ') : null,
    '',
    'Al final, si propones presupuestos o consejos, añade este bloque exactamente con este formato (solo ids de la lista de categorías):',
    '```json',
    '{"tipo":"finanzas-ia","v":1,"presupuestos":{"supermercado":300},"consejos":["…"]}',
    '```',
    'Ids de categorías de gasto válidos: ' + cats.filter((c) => c.tipo === 'gasto' && !c.oculta).map((c) => c.id).join(', '),
  ];
  return lineas.filter((l) => l !== null).join('\n');
}

// Busca el bloque "finanzas-ia" aunque venga con texto alrededor, y lo valida.
export function leerRespuesta(texto, cats) {
  const gasto = new Set(cats.filter((c) => c.tipo === 'gasto').map((c) => c.id));
  const candidatos = [...String(texto).matchAll(/\{[\s\S]*?"tipo"\s*:\s*"finanzas-ia"[\s\S]*?\}\s*\]?\s*\}/g)].map((m) => m[0]);
  for (const c of candidatos.concat([String(texto).slice(String(texto).indexOf('{'), String(texto).lastIndexOf('}') + 1)])) {
    let obj;
    try { obj = JSON.parse(c); } catch { continue; }
    if (obj?.tipo !== 'finanzas-ia') continue;
    if (obj.v !== 1) throw new Error('Formato de una versión más nueva: actualiza la app');
    const presupuestos = [];
    for (const [id, v] of Object.entries(obj.presupuestos || {})) {
      if (!gasto.has(id)) continue;
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0 && n <= 100000) presupuestos.push({ id, importe: Math.round(n * 100) });
    }
    const consejos = (Array.isArray(obj.consejos) ? obj.consejos : []).filter((x) => typeof x === 'string' && x.trim().length >= 5).map((x) => x.trim().slice(0, 300)).slice(0, 10);
    if (!presupuestos.length && !consejos.length) throw new Error('La respuesta no trae presupuestos ni consejos válidos');
    return { presupuestos, consejos };
  }
  throw new Error('No encuentro el bloque "finanzas-ia" en la respuesta');
}
