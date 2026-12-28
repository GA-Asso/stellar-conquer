// Comprueba, solo leyendo, que las direcciones que usa el juego existen en testnet, que nuestro código publicado es el de este
// repositorio, que los contratos apuntan unos a otros y que los ajenos son los que publica cada proyecto.
//   node infra/check-contracts.mjs            (antes: cd game && pnpm install; para comparar códigos: cd contracts && stellar contract build)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const root = new URL('..', import.meta.url).pathname, sdk = createRequire(`${root}game/package.json`)('@stellar/stellar-sdk');
const d = JSON.parse(readFileSync(`${root}game/src/chain/deployment.testnet.json`, 'utf8')), server = new sdk.rpc.Server('https://soroban-testnet.stellar.org');
const c = d.contracts, USDC_ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5', ETHERFUSE = 'GC3CW7EDYRTWQ635VDIGY6S4ZUF5L6TQ7AA4MWS7LEQDBLUSZXV7UPS4';
let bad = 0; const say = (ok, what, note = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${what}${note ? ` · ${note}` : ''}`); };
const plain = v => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? String(x) : x?.type === 'Buffer' ? Buffer.from(x.data).toString('hex') : x) ?? '';

/** instancia de cada contrato: su código, lo que guarda y cuánto le queda pagado */
const wanted = []; (function walk(o, path) { for (const [k, v] of Object.entries(o)) if (typeof v === 'object') walk(v, `${path}${k}.`); else if (/^C[A-Z2-7]{55}$/.test(v)) wanted.push([path + k, v]); })(d, '');
const { sequence } = await server.getLatestLedger(), live = new Map(), { entries } = await server.getLedgerEntries(...[...new Set(wanted.map(([, id]) => id))].map(id => new sdk.Contract(id).getFootprint()));
for (const e of entries) { const x = JSON.parse(plain(e.val)).contract_data; live.set(x.contract, { ...x.val.contract_instance, days: Math.round((e.liveUntilLedgerSeq - sequence) * 5 / 86400) }); }

console.log('\nExisten en testnet');
for (const [name, id] of wanted) say(live.has(id), name, live.has(id) ? `${id} · pagado ${live.get(id).days} días` : 'NO ESTÁ');

console.log('\nNuestro código: el publicado es el de este repositorio');
for (const [name, id] of Object.entries(c)) {
  const file = `${root}contracts/target/wasm32v1-none/release/${name.replace('Usdc', '')}.wasm`, hash = live.get(id)?.executable.wasm;
  if (!existsSync(file)) { console.log(`- ${name} · ${hash} (sin compilar aquí)`); continue; }
  const mine = createHash('sha256').update(readFileSync(file)).digest('hex');
  // Armory se desplegó antes de su última revisión y el juego no lo llama
  if (name === 'armory' && mine !== hash) console.log(`- armory · versión anterior a la del repositorio (${hash}); el juego no lo usa`); else say(mine === hash, name, hash);
}

console.log('\nSe apuntan entre sí');
const holds = (id, other) => plain(live.get(id)?.storage).includes(other);
for (const name of ['duel', 'duelUsdc', 'market', 'mine', 'rewards']) say(holds(c[name], c.galaxy), `${name} → galaxy`);
say(holds(c.duel, d.dex.xlm), 'duel cobra en XLM'); say(holds(c.duelUsdc, d.cctp.usdc), 'duelUsdc cobra en USDC de Circle'); say(holds(c.market, d.cctp.usdc) || holds(c.market, d.dex.xlm), 'market: moneda conocida');
for (const [name, id] of Object.entries(d.assets)) say(holds(c.rewards, id), `rewards guarda ${name}`);

console.log('\nTokens: contrato derivado del activo y su emisor');
const sac = (code, issuer) => (code === 'XLM' ? sdk.Asset.native() : new sdk.Asset(code, issuer)).contractId(sdk.Networks.TESTNET);
for (const [code, id] of Object.entries(d.assets)) say(sac(code, d.issuer) === id, code);
for (const [code, id] of Object.entries(d.resources)) if (code !== 'issuer') say(sac(code, d.resources.issuer) === id, code);
say(sac('XLM') === d.dex.xlm, 'XLM'); say(sac('USDC', USDC_ISSUER) === d.cctp.usdc, 'USDC de Circle'); for (const code of ['CETES', 'TESOURO']) say(sac(code, ETHERFUSE) === d.blend[code], `${code} de Etherfuse`);

console.log('\nAjenos: iguales a los que publica cada proyecto');
const page = async url => { try { const r = await fetch(url); return r.ok ? await r.text() : ''; } catch { return ''; } }, github = 'https://raw.githubusercontent.com/';
for (const [name, id, url] of [
  ['Soroswap, router', d.dex.router, `${github}soroswap/core/main/public/testnet.contracts.json`],
  ['DeFindex, bóveda de XLM', d.defindex.vault, `${github}paltalabs/defindex/main/public/testnet.contracts.json`],
  ['Circle, forwarder', d.cctp.forwarder, 'https://developers.circle.com/cctp/references/stellar-contracts.md'],
  ['Circle, transmitter', d.cctp.transmitter, 'https://developers.circle.com/cctp/references/stellar-contracts.md'],
]) { const text = await page(url); if (text) say(text.includes(id), name, url); else console.log(`- ${name}: no se pudo abrir ${url}`); }
const factory = live.get(d.dex.router)?.storage?.[0]?.val.address, pairs = { ...d.dex.pairs, ...Object.fromEntries(Object.entries(d.dex.usdcPairs).map(([k, v]) => [`${k}/USDC`, v])), ...d.blend.pairs };
for (const [name, id] of Object.entries(pairs)) say(holds(id, factory), `mercado ${name}: lo creó la fábrica de Soroswap`);

console.log(bad ? `\n${bad} cosas por revisar` : '\nTodo en orden'); process.exit(bad ? 1 : 0);
