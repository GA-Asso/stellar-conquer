// Ataques reales al servicio para agentes, en testnet y con una cuenta desechable de Friendbot (cerca de 1 minuto).
//   node scripts/e2e-agents.mjs [http://localhost:5174]
import { Keypair } from '@stellar/stellar-sdk';
import { x402Client, x402HTTPClient } from '@x402/core/client';
import { createEd25519Signer } from '@x402/stellar';
import { ExactStellarScheme } from '@x402/stellar/exact/client';
import { XLM } from './agent-check.mjs';

const API = `${process.argv[2] ?? 'http://localhost:5174'}/api/agents`,
  NET = 'stellar:testnet',
  key = Keypair.random(),
  account = key.publicKey(),
  PLANET = '/planets/soroban-domains';
/** preparar algo se puede repetir si se corta la red; los ataques, no: cada uno se manda una sola vez */
async function steady(work) {
  for (let n = 1; ; n++)
    try {
      return await work();
    } catch (e) {
      if (n > 4) throw e;
      await new Promise(ok => setTimeout(ok, 1000 * n));
    }
}
await steady(() => fetch(`https://friendbot.stellar.org?addr=${account}`));
const client = new x402Client((_, l) => l.find(o => o.asset === XLM)).register(
    NET,
    new ExactStellarScheme(createEd25519Signer(key.secret(), NET)),
  ),
  http = new x402HTTPClient(client);
client.setSpendControls(false);
const check = (name, ok, more = '') => {
  console.log(ok ? 'bien ' : 'MAL  ', name, more);
  if (!ok) process.exitCode = 1;
};
const get = (path, headers = {}) => fetch(API + path, { headers });
const post = (order, headers = {}) =>
  fetch(`${API}/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(order),
  });
const asked = async r => http.getPaymentRequiredResponse(n => r.headers.get(n), await r.json().catch(() => null));
/** firma un pago; `twist` cambia lo que pide el servidor antes de firmar, como haría un tramposo */
const ticket = (path, twist = x => x) =>
  steady(async () => {
    const need = structuredClone(await asked(await get(path)));
    need.accepts = need.accepts.map(twist);
    return http.encodePaymentSignatureHeader(await client.createPaymentPayload(need));
  });
const spent = () =>
  steady(
    async () =>
      (await (await fetch(`https://horizon-testnet.stellar.org/accounts/${account}`)).json()).balances.find(
        b => b.asset_type === 'native',
      ).balance,
  );

const first = await get(PLANET);
check('sin pagar responde 402 y sin datos', first.status === 402 && !('owner' in (await first.json())));
// cada pago se firma justo antes de usarlo: caduca al minuto
for (const [name, make] of [
  ['pagar de menos', () => ticket(PLANET, a => ({ ...a, amount: '1' }))],
  ['pagarse a sí mismo', () => ticket(PLANET, a => ({ ...a, payTo: account }))],
  ['un recibo inventado', () => ({ 'payment-signature': btoa('{"x402Version":2}') })],
  ['basura', () => ({ 'payment-signature': 'x'.repeat(4000) })],
]) {
  const r = await get(PLANET, await make());
  check(`${name}: rechazado`, r.status >= 400 && !('owner' in (await r.json())), r.status);
}
// el mismo pago, dos veces a la vez y otra después. Si la red falla puede servir a la segunda, pero nunca más de una vez
const good = await ticket(PLANET),
  uses = [...(await Promise.all([get(PLANET, good), get(PLANET, good)])), await get(PLANET, good)].map(r => r.status);
check('un pago repetido compra una sola respuesta', uses.filter(n => n === 200).length === 1, uses);
const moved = await post({ action: 'buy', account, market: 0, side: 'nova', spend: '5' }, await ticket(PLANET));
check('un error del contrato no se cobra', moved.status === 409, (await moved.json()).error.code);
const left = Number(await spent());
check('la cuenta solo pagó una vez', left === 9999.95, left);
const free = await post({ action: 'claim', account, market: 0 });
check('cobrar una apuesta no pide pago', free.status !== 402, free.status);
