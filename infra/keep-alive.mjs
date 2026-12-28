// Sube un WASM a testnet o alarga la vida del código de un contrato, con la comisión que haga falta.
//
//   SK=$(stellar keys secret sc-admin) node infra/keep-alive.mjs upload contracts/target/wasm32v1-none/release/mine.wasm
//   SK=$(stellar keys secret sc-admin) node infra/keep-alive.mjs extend <hash del wasm> 30
//   SK=$(stellar keys secret sc-admin) node infra/keep-alive.mjs renew datos 45    (contratos, activos y saldos; «todo» añade los códigos, que es lo caro)
//   node infra/keep-alive.mjs status                                               (cuánto le queda a cada uno; sin llave)
//
// Con testnet llena, guardar código cuesta más de 429 XLM, el máximo que cabe en la comisión de una transacción normal
// (u32). Una transacción fee-bump admite más: la interior lleva una comisión mínima y la exterior paga el total.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const S = createRequire(new URL("../game/package.json", import.meta.url))(
  "@stellar/stellar-sdk",
);
const [, , mode, target, days = "30"] = process.argv;
if (mode === "status" || mode === "renew") {
  await fleet();
  process.exit(0);
}
if (!process.env.SK || !["upload", "extend"].includes(mode) || !target) {
  console.error(
    "uso: SK=S... node infra/keep-alive.mjs upload <wasm> | extend <hash> [días]",
  );
  process.exit(1);
}
const PASS = "Test SDF Network ; September 2015",
  server = new S.rpc.Server("https://soroban-testnet.stellar.org"),
  kp = S.Keypair.fromSecret(process.env.SK);
const op =
  mode === "upload"
    ? S.Operation.uploadContractWasm({ wasm: readFileSync(target) })
    : S.Operation.extendFootprintTtl({ extendTo: Number(days) * 17_280 });
const code =
  mode === "extend" &&
  S.xdr.LedgerKey.contractCode(
    new S.xdr.LedgerKeyContractCode({ hash: Buffer.from(target, "hex") }),
  );
const sequence = (await server.getAccount(kp.publicKey())).sequenceNumber();
const build = (data) => {
  const b = new S.TransactionBuilder(new S.Account(kp.publicKey(), sequence), {
    fee: "100",
    networkPassphrase: PASS,
  })
    .addOperation(op)
    .setTimeout(120);
  return (data ? b.setSorobanData(data) : b).build();
};
const sim = await server.simulateTransaction(
  build(code && new S.SorobanDataBuilder().setReadOnly([code]).build()),
);
if (sim.error) {
  console.error(sim.error);
  process.exit(1);
}
const fee = (BigInt(sim.minResourceFee) * 103n) / 100n;
console.log(`cuesta ${Number(sim.minResourceFee) / 1e7} XLM de prueba`);
if (process.env.DRY) process.exit(0);
// el SDK no deja construir una comisión de recursos mayor que u32: se pone después, en el XDR
const xdr = (...args) =>
  execFileSync("stellar", ["xdr", ...args.slice(0, -1)], { input: args.at(-1) })
    .toString()
    .trim();
const raw = JSON.parse(
  xdr(
    "decode",
    "--type",
    "TransactionEnvelope",
    "--output",
    "json",
    build(sim.transactionData.setResourceFee(1000n).build()).toXDR(),
  ),
);
raw.tx.tx.ext.v1.resource_fee = String(fee);
const inner = S.TransactionBuilder.fromXDR(
  xdr(
    "encode",
    "--type",
    "TransactionEnvelope",
    "--input",
    "json",
    JSON.stringify(raw),
  ),
  PASS,
);
inner.sign(kp);
const bump = S.TransactionBuilder.buildFeeBumpTransaction(
  kp,
  "1000",
  inner,
  PASS,
);
bump.sign(kp);
const sent = await server.sendTransaction(bump);
console.log(
  sent.hash,
  sent.status === "PENDING"
    ? (await server.pollTransaction(sent.hash, { attempts: 30 })).status
    : JSON.stringify(sent.errorResult ?? sent.status),
);

/** todo lo que mantiene vivo al juego: contratos, activos, los saldos que guardan y sus códigos */
async function fleet() {
  const rpc = new S.rpc.Server("https://soroban-testnet.stellar.org"),
    d = JSON.parse(
      readFileSync(
        new URL("../game/src/chain/deployment.testnet.json", import.meta.url),
      ),
    );
  const coins = {
      ...d.assets,
      ...Object.fromEntries(
        Object.entries(d.resources).filter(([, id]) => id[0] === "C"),
      ),
    },
    keys = new Map();
  const add = (name, key) => keys.set(key.toXDR("base64"), { name, key });
  for (const [name, id] of Object.entries({ ...d.contracts, ...coins }))
    add(name, new S.Contract(id).getFootprint());
  for (const holder of [
    "rewards",
    "anchor",
    "duel",
    "duelUsdc",
    "forecast",
    "market",
  ].filter((h) => d.contracts[h]))
    for (const [coin, id] of Object.entries({
      ...d.assets,
      XLM: d.dex.xlm,
      USDC: d.cctp.usdc,
    }))
      add(
        `saldo ${coin} de ${holder}`,
        S.xdr.LedgerKey.contractData(
          new S.xdr.LedgerKeyContractData({
            contract: new S.Address(id).toScAddress(),
            key: S.nativeToScVal(
              ["Balance", S.Address.fromString(d.contracts[holder])],
              { type: ["symbol", "address"] },
            ),
            durability: S.xdr.ContractDataDurability.persistent,
          }),
        ),
      );
  const read = async () => {
    const all = [...keys.values()],
      { entries, latestLedger } = await rpc.getLedgerEntries(
        ...all.map((k) => k.key),
      );
    return entries.map((e) => ({
      ...keys.get(e.key.toXDR("base64")),
      left: (e.liveUntilLedgerSeq - latestLedger) / 17_280,
      wasm: JSON.parse(
        JSON.stringify(e.val, (_, v) =>
          typeof v === "bigint" ? String(v) : v,
        ),
      ).contract_data?.val?.contract_instance?.executable?.wasm,
    }));
  };
  for (const e of await read())
    if (e.wasm)
      add(
        `código ${e.wasm.slice(0, 8)} (${e.name})`,
        S.xdr.LedgerKey.contractCode(
          new S.xdr.LedgerKeyContractCode({ hash: Buffer.from(e.wasm, "hex") }),
        ),
      );
  const now = (await read()).sort((a, b) => a.left - b.left);
  for (const e of now)
    console.log(`${e.left.toFixed(1).padStart(6)} días  ${e.name}`);
  if (mode === "status") return;
  const want = Number(days),
    low = now.filter((e) => e.left < want - 1),
    signer = S.Keypair.fromSecret(process.env.SK);
  if (!low.length) {
    console.log("nada que renovar");
    return;
  }
  const account = await rpc.getAccount(signer.publicKey()),
    code =
      target === "todo" ? low.filter((e) => e.name.startsWith("código")) : [],
    data = low.filter((e) => !e.name.startsWith("código"));
  // cada código en su transacción, que es lo caro; el resto junto
  for (const part of [data, ...code.map((e) => [e])].filter((p) => p.length)) {
    const tx = new S.TransactionBuilder(account, {
      fee: "100",
      networkPassphrase: S.Networks.TESTNET,
    })
      .addOperation(S.Operation.extendFootprintTtl({ extendTo: want * 17_280 }))
      .setTimeout(120)
      .setSorobanData(
        new S.SorobanDataBuilder().setReadOnly(part.map((e) => e.key)).build(),
      )
      .build();
    const ready = await rpc.prepareTransaction(tx),
      cost = Number(ready.fee) / 1e7,
      what = part.length > 1 ? `${part.length} entradas` : part[0].name;
    if (process.env.DRY) {
      console.log(`${what}: ${cost} XLM de prueba`);
      continue;
    }
    ready.sign(signer);
    const r = await rpc.sendTransaction(ready);
    console.log(
      `${what}: ${cost} XLM de prueba`,
      r.hash,
      r.status === "PENDING"
        ? (await rpc.pollTransaction(r.hash, { attempts: 30 })).status
        : r.status,
    );
  }
}
