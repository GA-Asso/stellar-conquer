// Sube un WASM a testnet o alarga la vida del código de un contrato, con la comisión que haga falta.
//
//   SK=$(stellar keys secret sc-admin) node infra/keep-alive.mjs upload contracts/target/wasm32v1-none/release/mine.wasm
//   SK=$(stellar keys secret sc-admin) node infra/keep-alive.mjs extend <hash del wasm> 30
//
// Con testnet llena, guardar código cuesta más de 429 XLM, el máximo que cabe en la comisión de una transacción normal
// (u32). Una transacción fee-bump admite más: la interior lleva una comisión mínima y la exterior paga el total.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const S = createRequire(new URL('../game/package.json', import.meta.url))('@stellar/stellar-sdk');
const [, , mode, target, days = '30'] = process.argv;
if (!process.env.SK || !['upload', 'extend'].includes(mode) || !target) { console.error('uso: SK=S... node infra/keep-alive.mjs upload <wasm> | extend <hash> [días]'); process.exit(1); }
const PASS = 'Test SDF Network ; September 2015', server = new S.rpc.Server('https://soroban-testnet.stellar.org'), kp = S.Keypair.fromSecret(process.env.SK);
const op = mode === 'upload' ? S.Operation.uploadContractWasm({ wasm: readFileSync(target) }) : S.Operation.extendFootprintTtl({ extendTo: Number(days) * 17_280 });
const code = mode === 'extend' && S.xdr.LedgerKey.contractCode(new S.xdr.LedgerKeyContractCode({ hash: Buffer.from(target, 'hex') }));
const sequence = (await server.getAccount(kp.publicKey())).sequenceNumber();
const build = data => {
  const b = new S.TransactionBuilder(new S.Account(kp.publicKey(), sequence), { fee: '100', networkPassphrase: PASS }).addOperation(op).setTimeout(120);
  return (data ? b.setSorobanData(data) : b).build();
};
const sim = await server.simulateTransaction(build(code && new S.SorobanDataBuilder().setReadOnly([code]).build()));
if (sim.error) { console.error(sim.error); process.exit(1); }
const fee = BigInt(sim.minResourceFee) * 103n / 100n;
console.log(`cuesta ${Number(sim.minResourceFee) / 1e7} XLM de prueba`);
if (process.env.DRY) process.exit(0);
// el SDK no deja construir una comisión de recursos mayor que u32: se pone después, en el XDR
const xdr = (...args) => execFileSync('stellar', ['xdr', ...args.slice(0, -1)], { input: args.at(-1) }).toString().trim();
const raw = JSON.parse(xdr('decode', '--type', 'TransactionEnvelope', '--output', 'json', build(sim.transactionData.setResourceFee(1000n).build()).toXDR()));
raw.tx.tx.ext.v1.resource_fee = String(fee);
const inner = S.TransactionBuilder.fromXDR(xdr('encode', '--type', 'TransactionEnvelope', '--input', 'json', JSON.stringify(raw)), PASS);
inner.sign(kp);
const bump = S.TransactionBuilder.buildFeeBumpTransaction(kp, '1000', inner, PASS);
bump.sign(kp);
const sent = await server.sendTransaction(bump);
console.log(sent.hash, sent.status === 'PENDING' ? (await server.pollTransaction(sent.hash, { attempts: 30 })).status : JSON.stringify(sent.errorResult ?? sent.status));
