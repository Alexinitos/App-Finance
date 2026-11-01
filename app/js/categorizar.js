// B-012 / B-015: motor de categorización por capas.
// 1 reglas del usuario · 2 concepto del banco y traspasos propios · 3 biblioteca personal (Excel)
// 4 historial confirmado · 5 biblioteca común · 6 pistas de palabras (Bizum, transferencias) · 7 pendiente.
// confianza: alta (se asigna sola) · media / baja (va a Revisar con propuesta).

import { normalizarComercio } from './comercios.js';
import { BIBLIOTECA_COMUN, buscar } from './biblioteca.js';

// Palabras en el nombre del comercio (pagos con tarjeta): solo sugieren (confianza baja).
const PISTAS_COMERCIO = [
  [/\b(CAFE|BAR|PUB|TABERNA|BRASSERIE|CERVECERIA|CERVESERIA|BODEGA|COCKTAIL|LOUNGE|CLUB)\b/, 'bar'],
  [/\b(RESTAURANT|RESTAURANTE|PIZZA|PIZZERIA|SUSHI|BURGER|KEBAB|TAPAS|MESON|CAFETERIA|BRASA|ASADOR|TRATTORIA|BISTRO|CREPERIE|FRITERIE)\b/, 'restaurante'],
  [/\b(ESTANCO|EXPENDIDURIA|EXPENDURIA|TABAC|TABACOS)\b/, 'tabaco'],
  [/\b(PADEL|PLAYTOMIC|ANYBUDDY|GYM|FITNESS|WELLPASS|EGYM|SPORT|SPORTS)\b/, 'gimnasio'],
  [/\b(PARKING|APARCAMIENTO|ITV|GASOLINERA|PLENERGY|REPSOL|CEPSA|MOEVE|BP|SHELL|GALP|PETRONOR|ESTACION|AUTOPISTA|PEAJE)\b/, 'coche'],
  [/\b(HELADERIA|OBRADOR|PANADERIA|BOULANGERIE|PASTELERIA|KIOSKO|KIOSCO|ALIMENTACION|SUPERETTE|EPICERIE)\b/, 'tiendas'],
  [/\b(HOTEL|HOSTAL|APARTAMENTOS|CAMPING)\b/, 'viajes-alojamiento'],
  [/\b(FARMACIA|PHARMACIE|OPTICA|CLINICA|DENTAL)\b/, 'otros'],
  [/\b(PELUQUERIA|BARBER|BARBERIA|COIFFURE|HAIR)\b/, 'peluqueria'],
];

const PISTAS = [
  [/\b(PISO|ALQUILER|RENTA|LOYER)\b/, 'alquiler'],
  [/\b(CENA|COMIDA|SUSHI|PIZZA|BURGER|RESTAURANTE|ALMUERZO|DESAYUNO)\b/, 'restaurante'],
  [/\b(CERVEZA|CERVEZAS|BAR|COPAS|BIRRAS|CAÑAS)\b/, 'bar'],
  [/\b(PADEL|FUTBOL|TENIS|GIMNASIO|GYM)\b/, 'gimnasio'],
  [/\b(VIAJE|AIRBNB|HOTEL|SALOU|VUELO|TREN)\b/, 'viajes-otros'],
  [/\b(DEUDA|DEUDAS|REEMBOLSO|DEVOLUCION)\b/, 'reembolsos'],
  [/\b(MERCADONA|SUPER|COMPRA)\b/, 'supermercado'],
  [/\b(TAXI|UBER|BOLT|CABIFY)\b/, 'taxis'],
  [/\b(REGALO|CUMPLE|CUMPLEAÑOS|DESPEDIDA)\b/, 'otros-ocio'],
  [/\b(AHORRO|AHORROS)\b/, 'ahorros'],
];

// Titular: nombre que aparece a la vez como beneficiario de transferencias salientes y
// ordenante de entrantes (transferencias entre cuentas propias). Se compara por las 3 primeras palabras.
export function detectarTitular(movimientos) {
  const tres = (s) => s.split(/\s+/).slice(0, 3).join(' ');
  const sale = new Map();
  const entra = new Set();
  for (const m of movimientos) {
    if (!/^TRANSFERENCIA/i.test(m.concepto || '')) continue;
    const c = normalizarComercio(m.descripcion, m.concepto);
    if (!c.persona) continue;
    const k = tres(c.persona);
    if (c.clave === 'TRANSFERENCIA ENVIADA') sale.set(k, (sale.get(k) || 0) + 1);
    else entra.add(k);
  }
  let mejor = null;
  for (const [k, n] of sale) if (entra.has(k) && (!mejor || n > mejor[1])) mejor = [k, n];
  return mejor ? mejor[0] : null;
}

// contexto: { reglas: [{clave, categoria, origen}], historial: Map(clave → Map(cat → n)), titular }
export function categorizar(m, ctx) {
  const com0 = normalizarComercio(m.descripcion, m.concepto);
  // B-065: comercios unidos por el usuario (variantes del mismo sitio).
  const destino = ctx.unir?.get(com0.clave);
  const com = destino ? { ...com0, clave: destino, nombre: ctx.alias?.get(destino) || com0.nombre } : com0;
  const nombre = ctx.alias?.get(com.clave) || com.nombre;
  const r = (categoria, confianza, motivo) => ({ comercio: com.clave, nombre, categoria, confianza, motivo });
  const CON = String(m.concepto || '').toUpperCase();

  // Reglas del usuario: primero las de rango de importe que encajan, luego la general.
  if (!com.persona) {
    const rus = ctx.reglas.filter((x) => x.origen === 'usuario' && x.clave === com.clave);
    const abs = Math.abs(m.importe);
    const conRango = (x) => x.importeMin != null || x.importeMax != null;
    const ru = rus.filter(conRango).find((x) => (x.importeMin ?? 0) <= abs && abs <= (x.importeMax ?? Infinity)) || rus.find((x) => !conRango(x));
    if (ru?.preguntar) {
      const h = ctx.historial.get(com.clave);
      const ultima = h ? [...h.entries()].sort((a, b) => b[1] - a[1])[0][0] : ru.categoria;
      return r(ultima || null, ultima ? 'media' : null, 'preguntar');
    }
    if (ru) return r(ru.categoria, 'alta', 'regla');
  }

  if (CON === 'NOMINA') return r('sueldo', 'alta', 'concepto');
  if (CON.startsWith('IMPUESTO')) return r('impuestos', 'alta', 'concepto');
  if (CON === 'RECIBO TELEFONO') return r('telefono', 'alta', 'concepto');
  if (CON.startsWith('LIQUIDACION INTERESES')) return r(m.importe > 0 ? 'otros-ingresos' : 'otros', 'alta', 'concepto');

  if (com.persona && ctx.titular && com.persona.startsWith(ctx.titular)) {
    // Traspaso a / desde una cuenta propia: no es gasto ni ingreso.
    const nota = com.nota || '';
    if (m.importe < 0 && /\bAHORRO/.test(nota)) return r('ahorros', 'alta', 'traspaso');
    return r('traspaso', 'alta', 'traspaso');
  }

  if (!com.persona) {
    const personal = buscar(com.clave, ctx.excel || ctx.reglas.filter((x) => x.origen === 'excel'));
    if (personal && personal.clave === com.clave) return r(personal.categoria, 'alta', 'biblioteca');

    const h = ctx.historial.get(com.clave);
    if (h) {
      const total = [...h.values()].reduce((a, b) => a + b, 0);
      const [cat, n] = [...h.entries()].sort((a, b) => b[1] - a[1])[0];
      if (n === total) return r(cat, 'alta', 'historial');
      return r(cat, n / total >= 0.6 ? 'media' : 'baja', 'historial');
    }
    const comun = buscar(com.clave, BIBLIOTECA_COMUN);
    if (comun) return r(comun.categoria, comun.clave === com.clave || comun.clave.length >= 5 ? 'alta' : 'media', 'comun');
    if (personal) return r(personal.categoria, 'media', 'biblioteca');

    // Parecido: primera palabra (4+ letras) igual a la de un comercio ya confirmado.
    const p = com.clave.split(' ')[0];
    if (p.length >= 4) {
      for (const [clave, cats] of ctx.historial) {
        if (clave.split(' ')[0] === p) return r([...cats.entries()].sort((a, b) => b[1] - a[1])[0][0], 'baja', 'parecido');
      }
    }
  }

  if (!com.persona) for (const [re, cat] of PISTAS_COMERCIO) if (re.test(com.clave)) return r(cat, 'baja', 'pista');
  const texto = (com.nota || '') + ' ' + String(m.descripcion || '').toUpperCase();
  for (const [re, cat] of PISTAS) if (re.test(texto)) return r(cat, 'baja', 'pista');
  if (com.clave === 'BIZUM RECIBIDO') return r('reembolsos', 'baja', 'pista');
  return r(null, null, 'ninguno');
}

export function historialDe(movimientos) {
  const h = new Map();
  for (const m of movimientos) {
    if (!m.revisado || !m.categoria || !m.comercio || /^(BIZUM|TRANSFERENCIA)/.test(m.comercio)) continue;
    if (!h.has(m.comercio)) h.set(m.comercio, new Map());
    const c = h.get(m.comercio);
    c.set(m.categoria, (c.get(m.categoria) || 0) + 1);
  }
  return h;
}

// Aplica el resultado a un movimiento. Solo la confianza alta asigna categoría.
export function aplicar(m, res) {
  const out = { ...m, comercio: res.comercio, nombre: res.nombre, confianza: res.confianza, motivo: res.motivo };
  if (res.confianza === 'alta') { out.categoria = res.categoria; out.sugerencia = null; }
  else { out.categoria = null; out.sugerencia = res.categoria; }
  return out;
}
