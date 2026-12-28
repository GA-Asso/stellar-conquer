// Prueba real de Rewards en testnet con una cuenta nueva: gana una batalla, cobra el premio, pasa a la cuenta lo ganado
// en el juego y paga una compra. También intenta cobrar dos veces y cobrar sin haber ganado. Tarda lo que dura la batalla.
//   node scripts/e2e-rewards.mjs
import { createServer } from 'vite';
import { Address, authorizeEntry, Contract, Keypair, nativeToScVal } from '@stellar/stellar-sdk';
const vite = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const [chain, ai, sim, net, rewards, dep] = await Promise.all(
  [
    '/src/chain/galaxy.ts',
    '/src/conquest/ai.ts',
    '/src/conquest/sim.ts',
    '/src/chain/net.ts',
    '/src/chain/rewards.ts',
    '/src/chain/deployment.testnet.json',
  ].map(p => vite.ssrLoadModule(p)),
);
const kp = Keypair.random(),
  me = new Address(kp.publicKey()).toScVal(),
  contract = new Contract(dep.contracts.rewards);
await net.friendbot(kp.publicKey());
const sign = async e => authorizeEntry(e, kp, (await net.server.getLatestLedger()).sequence + 60, net.PASSPHRASE);
chain.playAs({ id: kp.publicKey(), sign });
const call = async (signed, method, ...args) =>
  net.submit(contract.call(method, ...args).body.invokeHostFunctionOp.hostFunction, [], signed ? sign : undefined);
const vec = a => nativeToScVal(rewards.toRaw(a).map(n => nativeToScVal(n, { type: 'i128' })));
const shown = v => JSON.stringify(rewards.fromRaw(v));
const refused = async (name, p) =>
  console.log(
    name,
    '→',
    await p.then(
      () => 'MAL: aceptado',
      e => `rechazado (error ${e.code})`,
    ),
  );
// una cuenta clásica necesita línea de confianza para recibir activos; las wallets del juego, que son contratos, no
const { Asset, Operation, TransactionBuilder } = await import('@stellar/stellar-sdk');
const issuers = await Promise.all(
  ['STAR', 'LMN', 'MTL', 'NRG'].map(async c => {
    const name = await net.read(new Contract(dep.assets[c]).call('name'));
    return new Asset(...name.split(':'));
  }),
);
const trust = new TransactionBuilder(await net.server.getAccount(kp.publicKey()), {
  fee: '100000',
  networkPassphrase: net.PASSPHRASE,
}).setTimeout(60);
for (const asset of issuers) trust.addOperation(Operation.changeTrust({ asset }));
const tx = trust.build();
tx.sign(kp);
await net.server.pollTransaction((await net.server.sendTransaction(tx)).hash);

await refused('cobrar sin haber ganado', call(true, 'cash', me, vec({ STAR: 5 })));
await refused('premio de una batalla inventada', call(false, 'win', me, nativeToScVal(1, { type: 'u32' })));
const map = await chain.readMap(),
  slug = chain.PLANETS.find(p => p[1] === 0 && p[2] === 3 && !map.has(p[0]))[0];
let won = null;
for (let attempt = 0; attempt < 3 && won === null; attempt++) {
  const { seed } = await chain.startBattle(slug, 0),
    began = Date.now(),
    s = sim.createState(seed, await chain.mapOnChain(seed));
  while (s.winner === null) {
    ai.think(s, 0, 'dificil');
    ai.think(s, 1, 'facil');
    sim.step(s);
  }
  if (s.winner !== 0) continue;
  await new Promise(r => setTimeout(r, Math.max(0, s.tick * 100 - (Date.now() - began))));
  console.log('conquista', slug, (await chain.conquer(sim.encodeOrders(s.log))).hash);
  won = seed;
}
const seed = nativeToScVal(won, { type: 'u32' }),
  prize = await call(false, 'win', me, seed);
console.log('win', shown(prize.value), prize.hash);
await refused('cobrar dos veces la misma victoria', call(false, 'win', me, seed));
const cash = await call(true, 'cash', me, vec({ STAR: 80, LMN: 40 }));
console.log('cash: pide 80 STAR y 40 LMN, recibe', shown(cash.value), cash.hash);
await refused('pasar del tope del día', call(true, 'cash', me, vec({ STAR: 1 })));
const spent = await call(true, 'spend', me, nativeToScVal('prueba', { type: 'string' }), vec({ STAR: 12, LMN: 10 }));
console.log('spend 12 STAR y 10 LMN', spent.hash);
const left = await Promise.all(
  ['STAR', 'LMN', 'MTL', 'NRG'].map(
    async c => `${Number(await net.read(new Contract(dep.assets[c]).call('balance', me))) / 1e7} ${c}`,
  ),
);
console.log('quedan', left.join(', '), '(se esperan 48 STAR, 50 LMN, 20 MTL, 10 NRG)');
await vite.close();
process.exit(0);
