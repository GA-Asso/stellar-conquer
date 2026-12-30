// Servicio para agentes: qué se rechaza, cuándo se cobra y qué se niega a firmar el agente. Sin red: la cadena y la caja son
// de mentira y anotan lo que pasó.
import {
  Address,
  Contract,
  Keypair,
  nativeToScVal,
  Operation,
  TransactionBuilder,
  Account,
  xdr,
} from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import deployment from '../src/chain/deployment.testnet.json';
import { callOf, PLANETS, refusal, type Built, type Chain, type RawMarket } from '../server/chain';
import { desk } from '../server/desk';
import { fresh, limiter, once } from '../server/guard';
import { atLeast, fair, parseOrder, shown, units } from '../server/rules';
import { cutOff, type Till } from '../server/till';
// @ts-expect-error es un guion sin tipos, para que cualquiera lo copie
import * as agent from '../scripts/agent-check.mjs';

const me = Keypair.random().publicKey(),
  NOW = 1_767_000_000,
  market: RawMarket = {
    id: 7,
    planet: PLANETS[0][0],
    sponsor: me,
    opened: BigInt(NOW - 60),
    closes: BigInt(NOW + 600),
    ends: BigInt(NOW + 900),
    start: 0,
    pool: [30_0000000n, 90_0000000n, 90_0000000n],
    supply: 90_0000000n,
    sets: 90_0000000n,
    volume: 0n,
    seen: { faction: 0, conquests: 1 },
    state: 0,
  };
const buy = { action: 'buy', account: me, market: 7, side: 'nova', spend: '5' };

function shop({
  settles = true,
  pays = true,
  build,
}: { settles?: boolean; pays?: boolean; build?: Chain['build'] } = {}) {
  const log: string[] = [];
  const built: Built = {
    xdr: 'AAAA',
    hash: 'aa',
    validUntil: NOW + 300,
    maxFee: 1n,
    method: 'trade',
    args: [me, 7, 5n],
    result: null,
    quote: { shares: 70000000n, cash: 50000000n, fee: 500000n, order: 0 },
    least: 1n,
  };
  const chain: Chain = {
    recent: async () => (log.push('recent'), [market]),
    market: async id => (id === 7 ? market : null),
    books: async () => [0, 1, 2].map(() => ({ bids: [], asks: [] })),
    position: async () => null,
    planet: async () => null,
    battles: async () => ({ started: 0, won: 0 }),
    build: build ?? (async () => (log.push('build'), built)),
  };
  const till: Till = {
    async check() {
      log.push('check');
      return pays
        ? {
            paid: true,
            settle: async () => (
              log.push('settle'),
              settles
                ? { ok: true, headers: { 'PAYMENT-RESPONSE': 'recibo', 'x-inventada': 'no' } }
                : { ok: false, response: { status: 402, headers: {}, body: {} } }
            ),
          }
        : { paid: false, response: { status: 402, headers: { 'PAYMENT-REQUIRED': 'x' }, body: {} } };
    },
  };
  const answer = desk(chain, till, () => NOW),
    call = async (path: string, order?: unknown, init: RequestInit = {}) => {
      const r = await answer(
        new Request(`http://localhost/api/agents${path}`, {
          ...(order !== undefined && {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: typeof order === 'string' ? order : JSON.stringify(order),
          }),
          ...init,
        }),
      );
      return { status: r.status, headers: r.headers, data: r.status === 204 ? null : await r.json() };
    };
  return { log, call };
}

describe('servicio para agentes: lo que se acepta', () => {
  it('lee cantidades exactas y rechaza todo lo demás', () => {
    expect(units('12.5', 'x')).toBe(125000000n);
    expect(units('0.0000001', 'x')).toBe(1n);
    expect(shown(125000000n)).toBe('12.5');
    expect(shown(1n)).toBe('0.0000001');
    for (const v of ['0', '-1', '1e9', '1.00000001', '01', ' 1', '1\n', '', '٣', 'NaN', 5, null, undefined, {}, ['5']])
      expect(() => units(v, 'x')).toThrow();
  });
  it('rechaza órdenes torcidas antes de cobrar o de tocar la red', async () => {
    const wrong = [
      { ...buy, spend: '1000.0000001' },
      { ...buy, side: 'Nova' },
      { ...buy, side: 0 },
      { ...buy, market: -1 },
      { ...buy, market: 1.5 },
      { ...buy, market: 2 ** 32 },
      { ...buy, market: '7' },
      { ...buy, maxPrice: 100 },
      { ...buy, slippageBps: 5000 },
      { ...buy, keepOpen: true }, // sin precio límite quedaría a 99
      { ...buy, keepOpen: 'yes' },
      { ...buy, account: Keypair.random().secret() },
      { ...buy, account: deployment.contracts.market },
      { ...buy, account: `${me}x` },
      { ...buy, max_price: 40 }, // mal escrito: no se ignora en silencio
      { ...buy, contract: 'C…' },
      { ...buy, action: 'constructor' },
      { ...buy, action: '__proto__' },
      { action: 'open', account: me, planet: '../x', liquidity: '20', minutes: 10 },
      { action: 'open', account: me, planet: 'a'.repeat(97), liquidity: '20', minutes: 10 },
      { action: 'open', account: me, planet: 'x', liquidity: '9', minutes: 10 },
      { action: 'open', account: me, planet: 'x', liquidity: '20', minutes: 9 },
      [],
      null,
      'no es json',
      '{"action":"buy"',
    ];
    for (const o of wrong) {
      const { log, call } = shop(),
        r = await call('/orders', o === null ? 'null' : o);
      expect(r.status, JSON.stringify(o)).toBe(400);
      expect(log).toEqual([]);
    }
  });
  it('no devuelve la llave secreta que alguien mande por error', async () => {
    const secret = Keypair.random().secret();
    expect(JSON.stringify((await shop().call('/orders', { ...buy, account: secret })).data)).not.toContain(secret);
  });
  it('corta cuerpos grandes, otros formatos, otros métodos y rutas que no existen', async () => {
    const { call } = shop();
    expect((await call('/orders', `{"a":"${'x'.repeat(3000)}"}`)).status).toBe(413);
    expect((await call('/orders', undefined, { method: 'POST', body: 'a=1' })).status).toBe(415);
    expect((await call('/orders')).status).toBe(405);
    expect((await call('/markets', '{}')).status).toBe(405);
    for (const p of ['/markets/7/x', '/orders/1', '/admin', '/planets/x/y', 'x'])
      expect((await call(p)).status).toBe(404);
    for (const p of ['/markets/-1', '/markets/1e3', '/markets/99999999999']) expect((await call(p)).status).toBe(400);
  });
});

describe('servicio para agentes: el cobro', () => {
  it('cobra después de preparar la respuesta y solo pasa las cabeceras del recibo', async () => {
    const { log, call } = shop(),
      r = await call('/orders', buy);
    expect(r.status).toBe(200);
    expect(log).toEqual(['check', 'build', 'settle']);
    expect(r.headers.get('payment-response')).toBe('recibo');
    expect(r.headers.get('x-inventada')).toBeNull();
  });
  it('sin pago no prepara nada, y si el cobro falla no entrega la transacción', async () => {
    const free = shop({ pays: false }),
      asked = await free.call('/orders', buy);
    expect(asked.status).toBe(402);
    expect(free.log).toEqual(['check']);
    const r = await shop({ settles: false }).call('/orders', buy);
    expect(r.status).toBe(402);
    expect(JSON.stringify(r.data)).not.toContain('AAAA');
  });
  it('si el contrato rechaza la orden, no se cobra y no salen detalles internos', async () => {
    const { log, call } = shop({
        build: async () => {
          throw refusal('HostError: Error(Contract, #11) secreto-interno');
        },
      }),
      r = await call('/orders', buy);
    expect([r.status, r.data.error.code]).toEqual([409, 'price_moved']);
    expect(log).toEqual(['check']);
    const crash = shop({ build: () => Promise.reject(new Error('https://interno:8000 cayó')) }),
      c = await crash.call('/orders', buy);
    expect(c.status).toBe(502);
    expect(JSON.stringify(c.data)).not.toContain('interno');
    expect(crash.log).not.toContain('settle');
  });
  it('recuperar lo propio nunca se cobra', async () => {
    for (const o of [
      { action: 'claim', account: me, market: 7 },
      { action: 'collect', account: me, market: 7 },
      { action: 'withdraw', account: me, market: 7, lp: '1' },
      { action: 'cancel', account: me, market: 7, side: 'nova', order: 1 },
    ]) {
      const { log, call } = shop({ pays: false });
      expect((await call('/orders', o)).status).toBe(200);
      expect(log).toEqual(['build']);
    }
  });
  it('el análisis de un planeta es de pago y dice con qué cuenta sale', async () => {
    const slug = PLANETS[0][0];
    expect((await shop({ pays: false }).call(`/planets/${slug}`)).status).toBe(402);
    const { data } = await shop().call(`/planets/${slug}`);
    expect(data.markets[0].id).toBe(7);
    expect(data.method.note).toMatch(/not advice/);
  });
});

describe('servicio para agentes: aguante', () => {
  it('frena a quien insiste, deja pasar a los demás y no crece sin fin', () => {
    let t = 0;
    const take = limiter(3, 2, () => t);
    expect([take('a'), take('a'), take('a')]).toEqual([0, 0, 0]);
    expect(take('a')).toBeGreaterThan(0);
    expect(take('b')).toBe(0);
    t = 20_000;
    expect(take('a')).toBe(0);
  });
  it('responde 429 con la espera', async () => {
    const { call } = shop();
    let last = await call('/orders', buy);
    for (let i = 0; i < 25; i++) last = await call('/orders', buy);
    expect(last.status).toBe(429);
    expect(Number(last.headers.get('retry-after'))).toBeGreaterThan(0);
  });
  it('muchos visitantes a la vez son una sola lectura, y un fallo no se queda guardado', async () => {
    const { log, call } = shop();
    await Promise.all(Array.from({ length: 10 }, () => call('/markets')));
    expect(log).toEqual(['recent']);
    let n = 0;
    const get = fresh(60_000, async () => {
      if (!n++) throw new Error('cayó');
      return n;
    });
    await expect(get('x')).rejects.toThrow();
    expect(await get('x')).toBe(2);
  });
  it('un corte del servicio de cobro no se confunde con un pago rechazado', () => {
    for (const e of ['fetch failed', 'Facilitator verify failed (500)', 'The operation was aborted due to timeout'])
      expect(cutOff(e)).toBe(true);
    for (const e of [
      'invalid_exact_stellar_payload_simulation_failed',
      'No matching payment requirements',
      undefined,
      {},
    ])
      expect(cutOff(e)).toBe(false);
  });
  it('un pago ya usado no vale otra vez', () => {
    const first = once(2);
    expect([first('a'), first('a'), first('b'), first('a')]).toEqual([true, false, true, false]);
  });
  it('la estimación suma 1, favorece al dueño y se acerca al empate con el tiempo', () => {
    for (const [o, d, s] of [
      [0, 0.2, 600],
      [2, 5, 80_000],
      [3, 1, 600],
      [1, 0, -5],
    ])
      expect(fair(o, d, s).reduce((a, b) => a + b)).toBeCloseTo(1);
    expect(fair(0, 1, 600)[0]).toBeGreaterThan(0.95);
    expect(fair(0, 1, 86_400 * 30)[0]).toBeCloseTo(1 / 3);
  });
  it('el mínimo a recibir nunca es cero', () => {
    expect(atLeast(1000n, 300)).toBe(970n);
    expect(atLeast(1n, 1000)).toBe(1n);
  });
});

describe('el agente revisa antes de firmar', () => {
  const pay = (to: string, amount: bigint, token = agent.XLM) =>
    new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
        new xdr.InvokeContractArgs({
          contractAddress: new Address(token).toScAddress(),
          functionName: 'transfer',
          args: [new Address(me).toScVal(), new Address(to).toScVal(), nativeToScVal(amount, { type: 'i128' })],
        }),
      ),
      subInvocations: [],
    });
  async function made(
    o: Record<string, unknown> = buy,
    change: {
      to?: string;
      paid?: bigint;
      at?: string;
      ops?: number;
      secs?: number;
      fee?: string;
      from?: string;
      least?: bigint;
    } = {},
  ) {
    const order = parseOrder(o),
      [method, args] = await callOf(order, change.least ?? 1n),
      contract = change.at ?? agent.MARKET,
      auth = [
        new xdr.SorobanAuthorizationEntry({
          credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
          rootInvocation: new xdr.SorobanAuthorizedInvocation({
            function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
              new xdr.InvokeContractArgs({
                contractAddress: new Contract(contract).address().toScAddress(),
                functionName: method,
                args,
              }),
            ),
            subInvocations: [pay(change.to ?? agent.MARKET, change.paid ?? 5_0000000n)],
          }),
        }),
      ];
    const b = new TransactionBuilder(new Account(change.from ?? me, '1'), {
      fee: change.fee ?? '1000',
      networkPassphrase: agent.PASSPHRASE,
    });
    for (let i = 0; i < (change.ops ?? 1); i++)
      b.addOperation(Operation.invokeContractFunction({ contract, function: method, args, auth }));
    return b
      .setTimeout(change.secs ?? 300)
      .build()
      .toXDR();
  }
  it('firma justo lo que pidió', async () => {
    expect(agent.check(await made(), buy).operations).toHaveLength(1);
  });
  it('se niega si algo cambió', async () => {
    const thief = Keypair.random().publicKey();
    const cases: [string, string, object?][] = [
      ['otro monto', await made({ ...buy, spend: '500' })],
      ['otro bando', await made({ ...buy, side: 'pulsar' })],
      ['otro mercado', await made({ ...buy, market: 8 })],
      ['peor precio', await made(buy), { ...buy, maxPrice: 60 }],
      ['sin mínimo', await made(buy, { least: 0n })],
      ['otro contrato', await made(buy, { at: deployment.contracts.galaxy })],
      ['pago a otro', await made(buy, { to: thief })],
      ['cobra de más', await made(buy, { paid: 6_0000000n })],
      ['dos operaciones', await made(buy, { ops: 2 })],
      ['no caduca pronto', await made(buy, { secs: 86_400 })],
      ['comisión enorme', await made(buy, { fee: '900000000' })],
      ['otra cuenta', await made(buy, { from: thief })],
    ];
    for (const [name, tx, order] of cases) expect(() => agent.check(tx, order ?? buy), name).toThrow(/Not signing/);
  });
  it('sus direcciones son las del juego', () => {
    expect([agent.MARKET, agent.XLM]).toEqual([deployment.contracts.market, deployment.dex.xlm]);
  });
});
