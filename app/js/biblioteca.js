// B-011: biblioteca común de comercios conocidos (marcas y cadenas, sin datos personales).
// La biblioteca personal del usuario se carga desde su Excel (hoja "Base de Mapeo") y vive solo en su dispositivo.

const COMUN = {
  supermercado: ['MERCADONA', 'LIDL', 'CARREFOUR', 'DIA', 'ALDI', 'ALCAMPO', 'EROSKI', 'CONSUM', 'CONDIS', 'BONPREU', 'SUPERCOR', 'HIPERCOR', 'AHORRAMAS', 'SIMPLY', 'FRANPRIX', 'MONOPRIX', 'MONOP', 'G20', 'AUCHAN', 'INTERMARCHE', 'CASINO', 'LECLERC', 'PICARD', 'NATURALIA', 'BIOCOOP', 'COLRUYT', 'DELHAIZE', 'SPAR'],
  taxis: ['BOLT', 'UBER', 'UBER TRIP', 'UBR PENDING', 'CABIFY', 'FREENOW', 'FREE NOW', 'G7'],
  restaurante: ['UBER EATS', 'GLOVO', 'DELIVEROO', 'JUST EAT', 'BURGER KING', 'MAC DONALD', 'MCDONALDS', 'MCDONALD S', 'KFC', 'TELEPIZZA', 'DOMINOS', 'FIVE GUYS', 'TGB', 'GOIKO', 'VIPS', 'FOSTERS', 'FOODHALL'],
  transporte: ['METRO DE MADRID', 'METRO BARCELONA', 'METRO', 'RENFE', 'EMT', 'TMB', 'STIB', 'RATP', 'NAVIGO', 'COOLTRA', 'LIME', 'UBER LIME', 'BLABLACAR', 'ALSA', 'BICING', 'VELIB'],
  'viajes-transporte': ['VUELING', 'RYANAIR', 'IBERIA', 'AIR EUROPA', 'EASYJET', 'VOLOTEA', 'SNCF', 'SNCF VOYAGEURS', 'OUIGO', 'IRYO', 'AIR FRANCE', 'TRANSAVIA'],
  'viajes-alojamiento': ['AIRBNB', 'BOOKING', 'BOOKING COM', 'HOTEL', 'NH HOTEL', 'IBIS'],
  apple: ['APPLE COM BILL', 'APPLE COM'],
  netflix: ['NETFLIX', 'NETFLIX COM'],
  ia: ['OPENAI', 'OPENAI CHATGPT', 'CHATGPT', 'ANTHROPIC', 'ANTHROPIC CLAUDE'],
  internet: ['BOUYGUES TELECOM', 'BOUYGUES', 'FREE MOBILE', 'DIGI', 'DIGI SPAIN'],
  telefono: ['VODAFONE', 'VODAFONE SERVICIOS', 'MOVISTAR', 'ORANGE', 'YOIGO', 'MASMOVIL', 'LOWI', 'PEPEPHONE', 'SIMYO'],
  luz: ['MINT ENERGIE', 'IBERDROLA', 'ENDESA', 'NATURGY', 'HOLALUZ', 'EDF', 'ENGIE', 'TOTALENERGIES', 'REPSOL LUZ'],
  ropa: ['ZARA', 'ZARA COM', 'ZARA FRANCE', 'SHEIN', 'EUR SHEIN COM', 'H&M', 'HM', 'PRIMARK', 'PULL&BEAR', 'BERSHKA', 'STRADIVARIUS', 'MANGO', 'UNIQLO', 'DECATHLON', 'NIKE', 'ADIDAS', 'ZALANDO', 'VINTED'],
  tabaco: ['ESTANCO', 'EXPENDURIA', 'TABAC', 'EXP'],
  'comida-empresa': ['SODEXO', 'SODEXO RIE', 'ELIOR', 'COMPASS'],
  tiendas: ['SELECTA', 'MAQUINAS VENDING', 'VENDING', 'LALUMA VENDING', 'RELAY', 'ALIMENTACION'],
  entretenimiento: ['PLAYSTATION NETWORK', 'PLAYSTATION', 'STEAM', 'SPOTIFY', 'CINESA', 'YELMO', 'UGC', 'PATHE', 'BOWLING'],
  gimnasio: ['BASIC FIT', 'BASIC-FIT', 'URBAN SOCCER', 'URBAN FOOTBALL', 'ALTAFIT', 'MCFIT', 'FITNESS PARK'],
  peluqueria: ['PELUQUERIA', 'BARBERIA', 'COIFFURE'],
  otros: ['FARMACIA', 'PHARMACIE', 'AMAZON', 'AMZN MKTP', 'AMAZON ES'],
};

export const BIBLIOTECA_COMUN = Object.entries(COMUN).flatMap(([categoria, claves]) => claves.map((clave) => ({ clave, categoria, origen: 'comun' })));

// Entrada cuya clave es prefijo (por palabras) de la del comercio; gana la más larga.
export function buscar(clave, entradas) {
  const t = clave.split(' ');
  let mejor = null;
  for (const e of entradas) {
    const k = e.clave.split(' ');
    if (k.length > t.length) continue;
    let ok = true;
    for (let i = 0; i < k.length; i++) if (k[i] !== t[i]) { ok = false; break; }
    if (ok && (!mejor || k.length > mejor.clave.split(' ').length)) mejor = e;
  }
  return mejor;
}
