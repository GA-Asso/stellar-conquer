import { describe, expect, it } from 'vitest';
import { isStale } from '../src/ui/fresh';

const page = (src: string, ok = true) =>
  (async () => ({
    ok,
    text: async () => `<head><script type="module" crossorigin src="${src}"></script></head>`,
  })) as unknown as typeof fetch;
describe('versión nueva con la pestaña abierta', () => {
  it('la reconoce porque cambia el archivo de entrada', async () => {
    expect(await isStale('/assets/index-a.js', page('/assets/index-b.js'))).toBe(true);
    expect(await isStale('/assets/index-a.js', page('/assets/index-a.js'))).toBe(false);
  });
  it('sin conexión o con el servidor caído no recarga', async () => {
    expect(
      await isStale('/assets/index-a.js', (async () => {
        throw new Error('sin red');
      }) as typeof fetch),
    ).toBe(false);
    expect(await isStale('/assets/index-a.js', page('/assets/index-b.js', false))).toBe(false);
  });
});
