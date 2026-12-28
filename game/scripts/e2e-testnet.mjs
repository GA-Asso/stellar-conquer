// Prueba real en testnet: una cuenta nueva abre una batalla, la juega (con la IA difícil como jugador, a
// velocidad normal de reloj) y la envía al contrato. Tarda lo que dura la partida.
//   node scripts/e2e-testnet.mjs [slug]
import { createServer } from 'vite';
import { authorizeEntry, Keypair } from '@stellar/stellar-sdk';
const vite = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const [chain, ai, sim, net] = await Promise.all(
  ['/src/chain/galaxy.ts', '/src/conquest/ai.ts', '/src/conquest/sim.ts', '/src/chain/net.ts'].map(p =>
    vite.ssrLoadModule(p),
  ),
);
const kp = Keypair.random();
await net.friendbot(kp.publicKey());
chain.playAs({
  id: kp.publicKey(),
  sign: async e => authorizeEntry(e, kp, (await net.server.getLatestLedger()).sequence + 60, net.PASSPHRASE),
});
const map = await chain.readMap();
console.log('planets conquered on the map:', map.size);
const slug = process.argv[2] ?? chain.PLANETS.find(p => p[1] === 0 && p[2] === 3 && !map.has(p[0]))[0];
const level = (await vite.ssrLoadModule('/src/world/factions.ts')).catalogEntry(slug, true).level;
for (let attempt = 0; attempt < 3; attempt++) {
  const { seed, hash } = await chain.startBattle(slug, 0),
    began = Date.now();
  const s = sim.createState(seed, await chain.mapOnChain(seed));
  while (s.winner === null) {
    ai.think(s, 0, 'dificil');
    ai.think(s, 1, level);
    sim.step(s);
  }
  console.log(
    `battle for ${slug} (${level}) · seed ${seed} · ${s.tick / 10} s · winner ${s.winner === 0 ? 'player' : 'rival'} · start ${hash}`,
  );
  if (s.winner !== 0) continue;
  const orders = sim.encodeOrders(s.log);
  if (attempt === 0)
    await chain.conquer(new Uint8Array(0)).then(
      () => console.log('BAD: it accepted an empty battle'),
      e => console.log('claiming a win without playing →', e.message),
    );
  await new Promise(r => setTimeout(r, Math.max(0, s.tick * 100 - (Date.now() - began))));
  console.log('conquered', JSON.stringify(await chain.conquer(orders)));
  break;
}
console.log('on the map:', JSON.stringify((await chain.readMap()).get(slug)));
await vite.close();
process.exit(0);
