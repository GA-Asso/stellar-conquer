// Prueba real de Duel en testnet con dos cuentas desechables: una abre un reto apostando por sí misma, la otra apuesta en contra,
// la primera se rinde y la segunda cobra. No cambia el dueño de ningún planeta. Tarda cerca de un minuto.
//   node scripts/e2e-duel.mjs [USDC|XLM]
import { createServer } from 'vite';
import {
  Address,
  Asset,
  authorizeEntry,
  BASE_FEE,
  Contract,
  Keypair,
  nativeToScVal,
  Operation,
  TransactionBuilder,
} from '@stellar/stellar-sdk';
const vite = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const [galaxy, net, dep] = await Promise.all(
  ['/src/chain/galaxy.ts', '/src/chain/net.ts', '/src/chain/deployment.testnet.json'].map(p => vite.ssrLoadModule(p)),
);
const coin = process.argv[2] === 'XLM' ? 'XLM' : 'USDC',
  token = coin === 'XLM' ? dep.dex.xlm : dep.cctp.usdc,
  duel = new Contract(coin === 'XLM' ? dep.contracts.duel : dep.contracts.duelUsdc);
const [pilot, rival] = [Keypair.random(), Keypair.random()],
  addr = k => new Address(k.publicKey()).toScVal(),
  i128 = n => nativeToScVal(BigInt(Math.round(n * 1e7)), { type: 'i128' }),
  u32 = n => nativeToScVal(n, { type: 'u32' });
const signer = k => async e => authorizeEntry(e, k, (await net.server.getLatestLedger()).sequence + 60, net.PASSPHRASE);
const call = (k, contract, method, ...args) =>
  net.submit(contract.call(method, ...args).body.invokeHostFunctionOp.hostFunction, [], signer(k));
const held = async k => Number(await net.read(new Contract(token).call('balance', addr(k)))) / 1e7;
const check = (name, ok) => {
  console.log(ok ? 'ok  ' : 'BAD ', name);
  if (!ok) process.exitCode = 1;
};

for (const k of [pilot, rival]) await net.friendbot(k.publicKey());
if (coin === 'USDC')
  for (const k of [pilot, rival]) {
    // una cuenta clásica tiene que aceptar el USDC de Circle antes de recibirlo; las wallets del juego son contratos y no lo necesitan
    const tx = new TransactionBuilder(await net.server.getAccount(k.publicKey()), {
      fee: String(Number(BASE_FEE) * 100),
      networkPassphrase: net.PASSPHRASE,
    })
      .addOperation(
        Operation.changeTrust({ asset: new Asset('USDC', 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5') }),
      )
      .setTimeout(60)
      .build();
    tx.sign(k);
    const sent = await net.server.sendTransaction(tx);
    await net.server.pollTransaction(sent.hash, { attempts: 20 });
    const r = await call(
      k,
      new Contract(dep.dex.router),
      'swap_exact_tokens_for_tokens',
      i128(50),
      i128(0),
      nativeToScVal([dep.dex.xlm, token].map(a => new Address(a))),
      addr(k),
      nativeToScVal(Math.floor(Date.now() / 1000) + 600, { type: 'u64' }),
    );
    console.log('50 XLM →', (await held(k)).toFixed(2), 'USDC', r.hash);
  }
const map = await galaxy.readMap(),
  slug = galaxy.PLANETS.find(p => p[1] === 0 && !map.has(p[0]))[0],
  [faction, ...planet] = await galaxy.battleArgs(slug, 0),
  before = [await held(pilot), await held(rival)];
const open = await call(pilot, duel, 'open', addr(pilot), i128(5), faction, ...planet),
  id = open.value.id;
console.log('open', slug, open.hash);
const bet = await call(rival, duel, 'bet', addr(rival), addr(pilot), u32(id), nativeToScVal(false), i128(3));
console.log('bet', bet.hash);
await call(rival, duel, 'claim', addr(rival), addr(pilot), u32(id)).then(
  () => check('nobody collects before the end', false),
  e => check(`nobody collects before the end (${e.code ?? e.message})`, true),
);
const resign = await call(pilot, new Contract(dep.contracts.galaxy), 'resign', addr(pilot));
console.log('resign', resign.hash);
const paid = await call(rival, duel, 'claim', addr(rival), addr(pilot), u32(id));
console.log('claim', Number(paid.value) / 1e7, coin, paid.hash);
const back = await call(pilot, duel, 'claim', addr(pilot), addr(pilot), u32(id)).then(
  r => Number(r.value) / 1e7,
  () => 0,
);
console.log('the pilot gets back', back, coin);
const after = [await held(pilot), await held(rival)];
console.log('pilot', (after[0] - before[0]).toFixed(4), 'rival', (after[1] - before[1]).toFixed(4));
check('whoever was right earns', after[1] > before[1]);
check(
  'between both, only the fee is missing',
  before[0] + before[1] - after[0] - after[1] < 0.2 && before[0] + before[1] >= after[0] + after[1],
);
await vite.close();
process.exit();
