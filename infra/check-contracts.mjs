// Comprueba, solo leyendo, que las direcciones que usa el juego existen en testnet, que nuestro código publicado es el de este
// repositorio, que los contratos apuntan unos a otros y que los ajenos son los que publica cada proyecto.
//   node infra/check-contracts.mjs            (antes: cd game && pnpm install)
//   node infra/check-contracts.mjs --build    además compila contracts/ y compara el código (pide Rust y la CLI de Stellar)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

const root = new URL("..", import.meta.url).pathname,
  sdk = createRequire(`${root}game/package.json`)("@stellar/stellar-sdk");
const d = JSON.parse(
    readFileSync(`${root}game/src/chain/deployment.testnet.json`, "utf8"),
  ),
  server = new sdk.rpc.Server("https://soroban-testnet.stellar.org");
const c = d.contracts,
  USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  ETHERFUSE = "GC3CW7EDYRTWQ635VDIGY6S4ZUF5L6TQ7AA4MWS7LEQDBLUSZXV7UPS4";
let bad = 0;
const say = (ok, what, note = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "✓" : "✗"} ${what}${note ? ` · ${note}` : ""}`);
};
const plain = (v) =>
  JSON.stringify(v, (_, x) =>
    typeof x === "bigint"
      ? String(x)
      : x?.type === "Buffer"
        ? Buffer.from(x.data).toString("hex")
        : x,
  ) ?? "";

/** instancia de cada contrato: su código, lo que guarda y cuánto le queda pagado */
const wanted = [];
(function walk(o, path) {
  for (const [k, v] of Object.entries(o))
    if (typeof v === "object") walk(v, `${path}${k}.`);
    else if (/^C[A-Z2-7]{55}$/.test(v)) wanted.push([path + k, v]);
})(d, "");
const { sequence } = await server.getLatestLedger(),
  live = new Map(),
  { entries } = await server.getLedgerEntries(
    ...[...new Set(wanted.map(([, id]) => id))].map((id) =>
      new sdk.Contract(id).getFootprint(),
    ),
  );
for (const e of entries) {
  const x = JSON.parse(plain(e.val)).contract_data;
  live.set(x.contract, {
    ...x.val.contract_instance,
    days: Math.round(((e.liveUntilLedgerSeq - sequence) * 5) / 86400),
  });
}

console.log("\nThey exist on testnet");
for (const [name, id] of wanted)
  say(
    live.has(id),
    name,
    live.has(id)
      ? `${id} · storage paid for ${live.get(id).days} days`
      : "MISSING",
  );

/** El código sin la sección que anota la versión de las herramientas, y esas versiones aparte. */
function bare(wasm) {
  const kept = [wasm.subarray(0, 8)];
  let i = 8,
    notes = "";
  const leb = () => {
    let n = 0,
      shift = 0,
      byte;
    do {
      byte = wasm[i++];
      n |= (byte & 127) << shift;
      shift += 7;
    } while (byte & 128);
    return n;
  };
  while (i < wasm.length) {
    const start = i,
      id = wasm[i++],
      size = leb(),
      end = i + size;
    let name = "";
    if (id === 0) {
      const n = leb();
      name = wasm.subarray(i, i + n).toString();
    }
    if (name === "contractmetav0")
      notes += wasm.subarray(i, end).toString("latin1");
    else kept.push(wasm.subarray(start, end));
    i = end;
  }
  return {
    hash: createHash("sha256").update(Buffer.concat(kept)).digest("hex"),
    rust: notes.match(/rsver\W+(\d+\.\d+\.\d+)/)?.[1],
  };
}
// La CLI 25 publicó casi todos los contratos sin optimizar y la 30, Market ya optimizado: se compila de las dos formas.
const builds = ["plain", "optimized"].map(
  (kind) => `${root}contracts/target/check/${kind}`,
);
if (process.argv.includes("--build"))
  for (const [i, dir] of builds.entries()) {
    console.log(
      `\nBuilding contracts/ (${i ? "optimized" : "not optimized"})…`,
    );
    execFileSync(
      "stellar",
      ["contract", "build", `--optimize=${Boolean(i)}`, "--out-dir", dir],
      { cwd: `${root}contracts`, stdio: ["ignore", "ignore", "pipe"] },
    );
  }
console.log("\nOur code: what is deployed is what this repository builds");
if (!existsSync(builds[0]))
  console.log(
    "- skipped: add --build to compile contracts/ and compare (needs Rust and the Stellar CLI)",
  );
else
  for (const [name, id] of Object.entries(c)) {
    const hash = live.get(id)?.executable.wasm,
      there = bare(Buffer.from(await server.getContractWasmByContractId(id)));
    const mine = builds.map((dir) =>
      bare(readFileSync(`${dir}/${name.replace("Usdc", "")}.wasm`)),
    );
    if (mine.some((m) => m.hash === there.hash)) say(true, name, hash);
    // Armory se desplegó antes de su última revisión y el juego no lo llama
    else if (name === "armory")
      console.log(
        `- armory · older version than this repository (${hash}); the game does not use it`,
      );
    else if (mine[0].rust !== there.rust)
      console.log(
        `- ${name} · can't compare: deployed with Rust ${there.rust}, built here with ${mine[0].rust}`,
      );
    else say(false, name, hash);
  }

console.log("\nThey point to each other");
const holds = (id, other) => plain(live.get(id)?.storage).includes(other);
for (const name of ["duel", "duelUsdc", "market", "mine", "rewards"])
  say(holds(c[name], c.galaxy), `${name} → galaxy`);
say(holds(c.duel, d.dex.xlm), "duel is paid in XLM");
say(holds(c.duelUsdc, d.cctp.usdc), "duelUsdc is paid in Circle's USDC");
say(
  holds(c.market, d.cctp.usdc) || holds(c.market, d.dex.xlm),
  "market: known currency",
);
for (const [name, id] of Object.entries(d.assets))
  say(holds(c.rewards, id), `rewards holds ${name}`);

console.log("\nTokens: the contract derives from the asset and its issuer");
const sac = (code, issuer) =>
  (code === "XLM"
    ? sdk.Asset.native()
    : new sdk.Asset(code, issuer)
  ).contractId(sdk.Networks.TESTNET);
for (const [code, id] of Object.entries(d.assets))
  say(sac(code, d.issuer) === id, code);
for (const [code, id] of Object.entries(d.resources))
  if (code !== "issuer") say(sac(code, d.resources.issuer) === id, code);
say(sac("XLM") === d.dex.xlm, "XLM");
say(sac("USDC", USDC_ISSUER) === d.cctp.usdc, "Circle's USDC");
for (const code of ["CETES", "TESOURO"])
  say(sac(code, ETHERFUSE) === d.blend[code], `${code} by Etherfuse`);

console.log("\nThird parties: same address each project publishes");
const page = async (url) => {
    try {
      const r = await fetch(url);
      return r.ok ? await r.text() : "";
    } catch {
      return "";
    }
  },
  github = "https://raw.githubusercontent.com/";
for (const [name, id, url] of [
  [
    "Soroswap, router",
    d.dex.router,
    `${github}soroswap/core/main/public/testnet.contracts.json`,
  ],
  [
    "DeFindex, XLM vault",
    d.defindex.vault,
    `${github}paltalabs/defindex/main/public/testnet.contracts.json`,
  ],
  [
    "Circle, forwarder",
    d.cctp.forwarder,
    "https://developers.circle.com/cctp/references/stellar-contracts.md",
  ],
  [
    "Circle, transmitter",
    d.cctp.transmitter,
    "https://developers.circle.com/cctp/references/stellar-contracts.md",
  ],
]) {
  const text = await page(url);
  if (text) say(text.includes(id), name, url);
  else console.log(`- ${name}: could not open ${url}`);
}
const factory = live.get(d.dex.router)?.storage?.[0]?.val.address,
  pairs = {
    ...d.dex.pairs,
    ...Object.fromEntries(
      Object.entries(d.dex.usdcPairs).map(([k, v]) => [`${k}/USDC`, v]),
    ),
    ...d.blend.pairs,
  };
for (const [name, id] of Object.entries(pairs))
  say(holds(id, factory), `market ${name}: created by the Soroswap factory`);

console.log(bad ? `\n${bad} things to look at` : "\nAll good");
process.exit(bad ? 1 : 0);
