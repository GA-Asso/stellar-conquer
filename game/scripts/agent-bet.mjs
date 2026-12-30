// Agente de ejemplo (demo, solo testnet). Con una orden crea su cuenta, mira los mercados, paga un análisis con x402, elige y
// apuesta. La llave se queda en este equipo.
//   pnpm agent                       busca un mercado abierto y apuesta 5 XLM
//   pnpm agent --open soroban-domains       si no hay ninguno, abre uno de 10 minutos con 20 XLM
//   pnpm agent --claim 12            cobra lo que ganó en el mercado 12
//   otras: --spend 5  --url http://localhost:5174    AGENT_SECRET=S… para usar tu propia cuenta de testnet
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Keypair, rpc, scValToNative } from '@stellar/stellar-sdk';
import { wrapFetchWithPayment, x402Client } from '@x402/fetch';
import { createEd25519Signer } from '@x402/stellar';
import { ExactStellarScheme } from '@x402/stellar/exact/client';
import { check, XLM } from './agent-check.mjs';

const flag = (name, or) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? or : process.argv[i + 1];
};
const NETWORK = 'stellar:testnet',
  API = `${flag('url', 'https://stellar-conquer.vercel.app')}/api/agents`,
  FILE = new URL('../.agent-key', import.meta.url),
  /** lo más que paga por una respuesta: 0.1 XLM */ MAX_PAYMENT = '1000000';
const secret = process.env.AGENT_SECRET ?? (existsSync(FILE) ? readFileSync(FILE, 'utf8').trim() : null),
  key = secret ? Keypair.fromSecret(secret) : Keypair.random(),
  account = key.publicKey(),
  stellar = new rpc.Server('https://soroban-testnet.stellar.org');
if (!secret) writeFileSync(FILE, key.secret(), { mode: 0o600 });
/** repite una lectura si falla la red; nunca se usa para pagar ni para enviar */
async function steady(read) {
  for (let n = 1; ; n++)
    try {
      return await read();
    } catch (e) {
      if (n > 3 || /not found/i.test(e.message)) throw e;
      await new Promise(ok => setTimeout(ok, 1500 * n));
    }
}
await steady(() => stellar.getAccount(account)).catch(async e => {
  // solo se crea si la red dice que no existe; sin conexión no se sabe
  if (!/not found/i.test(e.message)) throw e;
  const r = await steady(() => fetch(`https://friendbot.stellar.org?addr=${account}`));
  if (!r.ok) throw new Error('Friendbot could not fund the account. Try again');
});
console.log('account ', account);

const payer = new x402Client((_, options) => options.find(o => o.asset === XLM) ?? options[0]).register(
  NETWORK,
  new ExactStellarScheme(createEd25519Signer(key.secret(), NETWORK)),
);
payer.setSpendControls({
  maxAmountPerPayment: '$0.05',
  allowedAssets: [{ network: NETWORK, asset: XLM, maxAmountPerPayment: MAX_PAYMENT }],
});
const pay = wrapFetchWithPayment(fetch, payer);
async function ask(path, order) {
  const r = await pay(
      API + path,
      order && {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(order),
      },
    ),
    data = await r.json(),
    receipt = r.headers.get('payment-response');
  if (!r.ok) throw new Error(`${r.status} ${data.error?.code}: ${data.error?.message}`);
  if (receipt) console.log('paid    ', link(JSON.parse(atob(receipt)).transaction));
  return data;
}
const link = hash => `https://stellar.expert/explorer/testnet/tx/${hash}`;

/** pide la transacción, la revisa, la firma aquí y la manda directo a Stellar */
async function run(order) {
  const answer = await ask('/orders', { account, ...order }),
    tx = check(answer.transaction, { account, ...order });
  tx.sign(key);
  const sent = await stellar.sendTransaction(tx);
  if (sent.status !== 'PENDING') throw new Error(`Stellar did not take it: ${sent.status}`);
  const done = await stellar.pollTransaction(sent.hash, { attempts: 30, sleepStrategy: () => 1000 });
  if (done.status !== 'SUCCESS') throw new Error('It was not confirmed. No money moved; ask for a new order');
  console.log(order.action.padEnd(8), link(sent.hash));
  return { ...answer, value: scValToNative(done.returnValue) };
}

const claim = flag('claim');
if (claim) {
  const { value } = await run({ action: 'claim', market: Number(claim) });
  console.log(`received ${Number(value) / 1e7} XLM`);
} else {
  const open = async () => (await ask('/markets')).markets.filter(m => m.status === 'open' && m.secondsToBet > 60);
  let [market] = await open();
  if (!market && flag('open')) {
    const { value } = await run({ action: 'open', planet: flag('open'), liquidity: '20', minutes: 10 });
    market = await ask(`/markets/${value.id}`);
  }
  if (!market) {
    console.log('No open markets now. Open one with: --open soroban-domains');
    process.exit();
  }
  console.log('market  ', `#${market.id}`, market.question, market.probabilities);
  const look = await ask(`/planets/${market.planet}`),
    { estimate, edge } = look.markets.find(m => m.id === market.id) ?? {};
  if (!edge) throw new Error('The market closed meanwhile');
  const [side] = Object.entries(edge).sort((a, b) => b[1] - a[1])[0];
  console.log('estimate', estimate, '→', side);
  const { value, quote } = await run({ action: 'buy', market: market.id, side, spend: flag('spend', '5') });
  console.log(
    `got ${Number(value.shares) / 1e7} ${side} shares for ${quote.xlm} XLM; each pays 1 XLM if ${side} holds it`,
  );
  console.log(`after ${market.endsAt}: pnpm agent --claim ${market.id}`);
}
