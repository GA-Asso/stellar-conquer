import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sturdy, type Fetch } from '../src/chain/sturdy';

const MAIN = 'https://uno.test',
  SPARE = 'https://dos.test/rpc',
  post = { method: 'POST', body: '{}' };
/** servidor de mentira: contesta tras `ms`, o falla si `status` es 0 */
const node = (ms: number, status: number, body: string) => (signal: AbortSignal) =>
  new Promise<Response>((ok, no) => {
    signal.addEventListener('abort', () => no(new DOMException('fuera', 'AbortError')));
    setTimeout(() => (status ? ok(new Response(body, { status })) : no(new TypeError('sin red'))), ms);
  });
const net = (main: ReturnType<typeof node>, spare: ReturnType<typeof node>) => {
  const seen: string[] = [];
  const f = (async (url: string, init: RequestInit) => {
    seen.push(url.startsWith(MAIN) ? 'uno' : url === SPARE ? 'dos' : 'otro');
    return url === SPARE ? spare(init.signal!) : url.startsWith(MAIN) ? main(init.signal!) : new Response('otro');
  }) as unknown as Fetch;
  return { seen, go: sturdy(f, MAIN, SPARE) };
};
const text = (p: Promise<Response>) => p.then(r => r.text());

describe('consultas con un nodo de respaldo', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('con el nodo sano no molesta al otro', async () => {
    const { seen, go } = net(node(200, 200, 'a'), node(10, 200, 'b')),
      r = text(go(MAIN, post));
    await vi.advanceTimersByTimeAsync(9000);
    expect(await r).toBe('a');
    expect(seen).toEqual(['uno']);
  });
  it('si el principal no contesta, a los dos segundos y medio pregunta al otro, y luego va directo', async () => {
    const { seen, go } = net(node(80_000, 200, 'a'), node(300, 200, 'b')),
      r = text(go(MAIN, post));
    await vi.advanceTimersByTimeAsync(2900);
    expect(await r).toBe('b');
    const again = text(go(MAIN, post));
    await vi.advanceTimersByTimeAsync(400);
    expect(await again).toBe('b');
    expect(seen).toEqual(['uno', 'dos', 'dos']);
  });
  it('un nodo caído o saturado se cambia al momento', async () => {
    for (const status of [0, 503, 429]) {
      const { go } = net(node(20, status, ''), node(100, 200, 'b')),
        r = text(go(MAIN, post));
      await vi.advanceTimersByTimeAsync(200);
      expect(await r).toBe('b');
    }
  });
  it('con los dos caídos falla pronto en vez de quedarse esperando', async () => {
    const { go } = net(node(90_000, 200, ''), node(90_000, 200, '')),
      r = go(MAIN, post).then(
        () => 'bien',
        () => 'falla',
      );
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await r).toBe('falla');
  });
  it('si el otro falla pero el principal termina contestando, vale', async () => {
    const { go } = net(node(6000, 200, 'a'), node(50, 403, '')),
      r = text(go(MAIN, post));
    await vi.advanceTimersByTimeAsync(6100);
    expect(await r).toBe('a');
  });
  it('lo que no va al nodo de Stellar pasa sin tocarse', async () => {
    const { seen, go } = net(node(10, 200, 'a'), node(10, 200, 'b'));
    expect(await text(go('https://otro.test/x', post))).toBe('otro');
    expect(seen).toEqual(['otro']);
  });
});
