// El nodo público de testnet a veces se cae o tarda minutos en contestar. Aquí cada consulta tiene un límite de tiempo y, si el
// nodo principal no responde pronto, se hace también a otro: gana el primero que conteste. Repetir una consulta no tiene riesgo:
// una transacción ya firmada es la misma en los dos sitios y Stellar la ejecuta una sola vez.
export type Fetch = typeof fetch;

/** cuánto se espera al nodo principal antes de preguntar también al otro, y lo más que puede tardar cualquiera (ms) */
const PATIENCE = 2500,
  LIMIT = 12_000;
/** tras un fallo, cuánto se deja descansar al principal (ms) */
const REST = 45_000;

const bad = (r: Response) => r.status >= 500 || r.status === 429;

/** `fetch` que, para lo que va a `main`, usa además `spare`. Lo demás pasa sin tocarse */
export function sturdy(plain: Fetch, main: string, spare: string, now = () => Date.now()): Fetch {
  let restUntil = 0;
  const home = new URL(main).href;

  /** una consulta a un nodo, con límite; una respuesta de servidor caído cuenta como fallo */
  const ask = async (url: string, init: RequestInit, stop: AbortSignal): Promise<Response> => {
    const cut = new AbortController(),
      off = () => cut.abort(),
      clock = setTimeout(off, LIMIT);
    for (const s of [stop, init.signal]) s?.addEventListener('abort', off, { once: true });
    if (stop.aborted || init.signal?.aborted) off();
    try {
      const r = await plain(url, { ...init, signal: cut.signal });
      if (bad(r) || (url !== home && !r.ok)) throw new TypeError(`RPC ${r.status}`);
      // el cuerpo también puede quedarse a medias: se da por buena la respuesta cuando ha llegado entera
      return new Response(await r.arrayBuffer(), { status: r.status, statusText: r.statusText, headers: r.headers });
    } finally {
      clearTimeout(clock);
      for (const s of [stop, init.signal]) s?.removeEventListener('abort', off);
    }
  };

  return async (input, init) => {
    if (typeof input !== 'string' && !(input instanceof URL)) return plain(input, init);
    if (init?.method?.toUpperCase() !== 'POST' || new URL(input, home).href !== home) return plain(input, init);
    const tired = now() < restUntil,
      [first, second] = tired ? [spare, home] : [home, spare],
      stops = [new AbortController(), new AbortController()];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lead = ask(first, init, stops[0].signal);
    // el segundo sale cuando el primero falla o se demora
    const back = new Promise<void>(go => {
      timer = setTimeout(go, PATIENCE);
      lead.catch(() => go());
    }).then(() => ask(second, init, stops[1].signal));
    const won = await Promise.any([lead.then(r => ({ r, i: 0 })), back.then(r => ({ r, i: 1 }))]).catch(
      (e: AggregateError) => {
        init.signal?.throwIfAborted();
        throw e.errors[0];
      },
    );
    clearTimeout(timer);
    if (!tired && won.i === 1) restUntil = now() + REST;
    stops[1 - won.i].abort();
    return won.r;
  };
}
