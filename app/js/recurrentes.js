// B-028 / B-029: cargos fijos (recurrentes), subidas de precio y gastos inusuales.

const DIA = 86400000;
const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const masFrecuente = (xs) => { const c = new Map(); for (const x of xs) if (x) c.set(x, (c.get(x) || 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
const sumarDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * DIA).toISOString().slice(0, 10);

const PERIODOS = [['semanal', 7, 2], ['mensual', 30.4, 6], ['bimestral', 61, 8], ['trimestral', 91, 10], ['anual', 365, 20]];

// Clave del grupo: comercio; para recibos, la referencia del mandato separa dos líneas del mismo proveedor;
// para transferencias y Bizum, la persona.
export function claveRecurrente(m) {
  if (!m.comercio) return null;
  if (/^(BIZUM|TRANSFERENCIA)/.test(m.comercio)) {
    const p = (m.descripcion || '').toUpperCase().match(/(BENEF|ORDEN):\s*(.+)$/);
    return p ? `${m.comercio}|${p[2].trim().split(/\s+/).slice(0, 3).join(' ')}` : null;
  }
  const ref = /^RECIBO/i.test(m.concepto || '') ? ((m.descripcion || '').match(/\d{10,}|[A-Z0-9]*\d{6,}[A-Z0-9]*/) || [''])[0] : '';
  return m.comercio + (ref ? '|' + ref.slice(-6) : '');
}

// movs: todos; tipos: Map categoría → tipo. Devuelve candidatos ordenados por próxima fecha.
export function detectar(movs, tipos = new Map()) {
  const grupos = new Map();
  for (const m of movs) {
    if (tipos.get(m.categoria) === 'traspaso') continue;
    const k = claveRecurrente(m);
    if (!k) continue;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(m);
  }
  const salida = [];
  for (const [id, lista] of grupos) {
    if (lista.length < 2) continue;
    lista.sort((a, b) => (a.fecha > b.fecha ? 1 : -1));
    const intervalos = lista.slice(1).map((m, i) => (Date.parse(m.fecha) - Date.parse(lista[i].fecha)) / DIA);
    const med = mediana(intervalos);
    const periodo = PERIODOS.find(([, d, tol]) => Math.abs(med - d) <= tol);
    if (!periodo) continue;
    const [nombrePeriodo, dias, tol] = periodo;
    const fuera = intervalos.filter((x) => Math.abs(x - dias) > tol).length;
    if (fuera > (lista.length >= 5 ? 1 : 0)) continue;
    const recibo = lista.some((m) => /^(RECIBO|NOMINA)/i.test(m.concepto || ''));
    if (lista.length < (recibo ? 2 : 3)) continue;
    const importes = lista.map((m) => m.importe);
    const medImp = mediana(importes.map(Math.abs));
    if (!recibo && importes.some((x) => Math.abs(Math.abs(x) - medImp) > medImp * 0.25)) continue;
    if (importes.some((x) => Math.sign(x) !== Math.sign(importes[0]))) continue;
    const ultimo = lista[lista.length - 1];
    const anterior = lista[lista.length - 2];
    const dif = Math.abs(ultimo.importe) - Math.abs(anterior.importe);
    salida.push({
      id,
      nombre: ultimo.nombre || ultimo.comercio,
      categoria: masFrecuente(lista.map((m) => m.categoria)),
      periodo: nombrePeriodo,
      dias: Math.round(med),
      importe: Math.sign(ultimo.importe) * Math.round(medImp),
      ultimoImporte: ultimo.importe,
      ultimaFecha: ultimo.fecha,
      proxima: sumarDias(ultimo.fecha, Math.round(med)),
      n: lista.length,
      // Subida: el último cargo es más caro que el anterior (más de 2 % y 0,50 €).
      subida: ultimo.importe < 0 && dif > 50 && dif > Math.abs(anterior.importe) * 0.02 ? dif : 0,
      ids: lista.map((m) => m.id),
    });
  }
  return salida.sort((a, b) => (a.proxima > b.proxima ? 1 : -1));
}

// Gastos inusuales de los últimos `dias`: mucho más caros que lo normal en ese comercio o categoría.
export function inusuales(movs, hoy, dias = 45) {
  const desde = sumarDias(hoy, -dias);
  const porComercio = new Map();
  const porCategoria = new Map();
  for (const m of movs) {
    if (m.importe >= 0 || !m.categoria || m.partes?.length) continue;
    if (m.comercio && !/^(BIZUM|TRANSFERENCIA)/.test(m.comercio)) (porComercio.get(m.comercio) || porComercio.set(m.comercio, []).get(m.comercio)).push(m);
    (porCategoria.get(m.categoria) || porCategoria.set(m.categoria, []).get(m.categoria)).push(m);
  }
  const avisos = [];
  for (const m of movs) {
    if (m.importe >= 0 || m.fecha < desde || !m.categoria || m.partes?.length) continue;
    const abs = -m.importe;
    const otrosC = (porComercio.get(m.comercio) || []).filter((x) => x.id !== m.id).map((x) => -x.importe);
    if (otrosC.length >= 3) {
      const med = mediana(otrosC);
      if (abs > med * 2 && abs - med > 2000) { avisos.push({ id: 'inusual:' + m.id, tipo: 'comercio', mov: m, normal: med }); continue; }
    }
    const otrosK = (porCategoria.get(m.categoria) || []).filter((x) => x.id !== m.id).map((x) => -x.importe);
    if (otrosK.length >= 5) {
      const med = mediana(otrosK);
      if (abs > med * 4 && abs > 5000) avisos.push({ id: 'inusual:' + m.id, tipo: 'categoria', mov: m, normal: med });
    }
  }
  return avisos.sort((a, b) => (b.mov.fecha > a.mov.fecha ? 1 : -1));
}
