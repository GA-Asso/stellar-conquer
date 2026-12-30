// Todas las rutas de /api/agents llegan aquí (ver `rewrites` en vercel.json).
import { testnet } from './chain.js';
import { BASE, desk } from './desk.js';
import { x402Till } from './till.js';

const answer = desk(testnet(), x402Till());
export default {
  fetch(request: Request): Promise<Response> {
    // al redirigir, Vercel puede dejar la ruta pedida en `path` en vez de en la dirección
    const url = new URL(request.url),
      rest = url.searchParams.get('path');
    if (url.pathname !== BASE || !rest) return answer(request);
    url.pathname = `${BASE}/${rest}`;
    return answer(new Request(url, request));
  },
};
