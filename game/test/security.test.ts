import { describe, expect, it } from 'vitest';
import { CHAINS } from '../src/chain/cctp';
import { RPC, RPC_SPARE } from '../src/chain/net';
import vercel from '../vercel.json';
import { esc } from '../src/ui/esc';

const headers = vercel.headers[0].headers;
const csp = Object.fromEntries(
  headers
    .find(h => h.key === 'content-security-policy')!
    .value.split('; ')
    .map(d => [d.slice(0, d.indexOf(' ')), d.slice(d.indexOf(' ') + 1).split(' ')]),
);

describe('protección de la web', () => {
  it('solo ejecuta código propio y nadie puede meter el juego en su página', () => {
    expect(csp['script-src']).toEqual(["'self'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
  });
  it('deja pasar cada red que el juego usa: si se añade una, hay que permitirla', () => {
    for (const url of [RPC, RPC_SPARE, ...CHAINS.map(c => c.rpc)])
      expect(csp['connect-src']).toContain(new URL(url).origin);
  });
  it('un texto de fuera nunca se convierte en HTML', () => {
    expect(esc(`<img src=x onerror="a('b')">&`)).toBe('&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
  });
});
