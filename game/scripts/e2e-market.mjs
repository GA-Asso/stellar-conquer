// Prueba real de Market en testnet con dos cuentas: abre un mercado de 10 minutos, compra al AMM, deja una orden, la otra
// cuenta le vende, aporta y retira liquidez, y al llegar la hora cobran las dos. Tarda unos 11 minutos.
//   A=$(stellar keys secret sc-player1) B=$(stellar keys secret sc-player2) node scripts/e2e-market.mjs [planeta]
import { createServer } from 'vite';
import { Address, authorizeEntry, Contract, Keypair, nativeToScVal } from '@stellar/stellar-sdk';
const box = new Map();
globalThis.localStorage = {
  getItem: k => box.get(k) ?? null,
  setItem: (k, v) => box.set(k, v),
  removeItem: k => box.delete(k),
};
const vite = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const [galaxy, net, market, odds, dep] = await Promise.all(
  [
    '/src/chain/galaxy.ts',
    '/src/chain/net.ts',
    '/src/chain/market.ts',
    '/src/world/odds.ts',
    '/src/chain/deployment.testnet.json',
  ].map(p => vite.ssrLoadModule(p)),
);
const people = { A: Keypair.fromSecret(process.env.A), B: Keypair.fromSecret(process.env.B) },
  contract = new Contract(dep.contracts.market),
  slug = process.argv[2] ?? galaxy.PLANETS.find(p => p[2] === 1)[0];
const be = who =>
  box.set('stellar-conquer.wallet', JSON.stringify({ id: people[who].publicKey(), credential: 'x', funded: true }));
const u32 = n => nativeToScVal(n, { type: 'u32' }),
  i128 = n => nativeToScVal(BigInt(Math.floor(n * 1e7)), { type: 'i128' }),
  addr = who => new Address(people[who].publicKey()).toScVal();
const call = async (who, method, ...args) =>
  net.submit(contract.call(method, addr(who), ...args).body.invokeHostFunctionOp.hostFunction, [], async e =>
    authorizeEntry(e, people[who], (await net.server.getLatestLedger()).sequence + 60, net.PASSPHRASE),
  );
const xlm = async who => Number(await net.read(new Contract(dep.dex.xlm).call('balance', addr(who)))) / 1e7,
  shown = v => JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? Number(x) / 1e7 : x));
const check = (name, ok) => {
  console.log(ok ? 'bien ' : 'MAL  ', name);
  if (!ok) process.exitCode = 1;
};
const trade = (who, id, side, buy, n, limit, keep) =>
  call(who, 'trade', u32(id), u32(side), nativeToScVal(buy), i128(n), u32(limit), i128(0), nativeToScVal(keep));

for (const k of Object.values(people))
  await net.server.getAccount(k.publicKey()).catch(() => net.friendbot(k.publicKey()));
const before = { A: await xlm('A'), B: await xlm('B') },
  [, ...planet] = await galaxy.battleArgs(slug, 0);
const opened = await call('A', 'open', i128(100), nativeToScVal(600, { type: 'u64' }), ...planet),
  id = opened.value.id;
console.log('open', slug, `#${id}`, opened.hash);
be('B');
const seen = await market.quote(id, 0, true, 10, 99),
  bought = await trade('B', id, 0, true, 10, 99, false);
console.log('compra', shown(bought.value), bought.hash);
check('el cálculo previo coincide con lo recibido', Math.abs(seen.shares - Number(bought.value.shares) / 1e7) < 1e-6);
const waiting = await trade('A', id, 0, true, 6, 20, true);
console.log('orden límite', shown(waiting.value), waiting.hash);
let m = (await market.readMarkets()).find(x => x.id === id);
check('la orden espera en el libro', m.books[0].bids[0]?.price === 20 && m.books[0].bids[0].cash === 6);
const sold = await trade('B', id, 0, false, 30, 10, false);
console.log('venta contra la orden', shown(sold.value), sold.hash);
be('A');
m = (await market.readMarkets()).find(x => x.id === id);
check(
  'el AMM tomó una parte y la orden el resto',
  m.mine.shares[0] > 0 && Math.abs(6 - (m.books[0].bids[0]?.cash ?? 0) - m.mine.shares[0] * 0.2) < 1e-5,
);
const rest = await trade('A', id, 2, true, 5, 3, true),
  gone = await call('A', 'cancel', u32(id), u32(2), u32(rest.value.order));
console.log('orden puesta y retirada', gone.hash);
const lp = await call('B', 'provide', u32(id), i128(20));
console.log('aporta', shown(lp.value), lp.hash);
const out = await call('B', 'withdraw', u32(id), nativeToScVal(lp.value, { type: 'i128' }));
console.log('retira', shown(out.value), out.hash);
await new Promise(ok => setTimeout(ok, 6000));
const tape = await market.readTrades(m);
check(
  `la gráfica lee ${tape.length} operaciones de la red`,
  tape.length === 2 && Math.abs(odds.odds(tape[0].pool).reduce((a, b) => a + b) - 1) < 1e-9,
);
await market.observe(slug);
console.log('observe hecho');
const early = await call('B', 'claim', u32(id)).then(
  () => 0,
  e => e.code,
);
check('nadie cobra antes de la hora', early === 6);
while (Date.now() / 1000 < m.ends + 12) await new Promise(ok => setTimeout(ok, 5000));
for (const who of ['B', 'A']) {
  be(who);
  const r = await market.payOut('claim', id);
  console.log('cobra', who, r.amount, r.hash);
}
m = (await market.readMarkets()).find(x => x.id === id);
console.log('resultado', m.state, m.holder);
const after = { A: await xlm('A'), B: await xlm('B') },
  lost = before.A + before.B - after.A - after.B;
console.log(
  'A',
  (after.A - before.A).toFixed(3),
  'B',
  (after.B - before.B).toFixed(3),
  'comisión del juego',
  lost.toFixed(4),
);
check('entre los dos solo falta la comisión del juego', lost > 0 && lost < 0.5);
await vite.close();
process.exit();
