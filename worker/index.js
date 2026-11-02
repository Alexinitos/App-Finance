// B-098: Worker de la web. Solo atiende /api/precios (ver precios.js); el resto son los ficheros de app/.
import { precios } from './precios.js';

const json = (obj, estado) => new Response(JSON.stringify(obj), { status: estado, headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/precios') {
      if (request.method !== 'GET') return json({ error: 'Método no permitido' }, 405);
      return precios(url);
    }
    return env.ASSETS.fetch(request);
  },
};
