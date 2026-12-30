// Ejecuta de una vez todas las comprobaciones que no necesitan llaves ni wallet y enseña una tabla.
//   cd game && pnpm verify            tabla legible; termina en error si algo falla
//   cd game && pnpm verify --json     lo mismo para un programa
// Lo que no se puede comprobar en esta computadora (sin Rust o sin red) sale como «skipped», nunca como correcto.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)),
  json = process.argv.includes("--json");

const run = (cmd, args, cwd) =>
  new Promise((done) => {
    const started = Date.now();
    let out = "";
    const child = spawn(cmd, args, { cwd: root + cwd, env: process.env }),
      end = (code) =>
        done({ code, out, seconds: Math.round((Date.now() - started) / 1000) });
    child.stdout.on("data", (x) => (out += x));
    child.stderr.on("data", (x) => (out += x));
    child.on("error", () => end(null));
    child.on("close", end);
  });
const plain = (s) => s.replace(/\u001b\[[0-9;]*m/g, "");
const online = () =>
  fetch("https://soroban-testnet.stellar.org", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: '{"jsonrpc":"2.0","id":1,"method":"getHealth"}',
    signal: AbortSignal.timeout(8000),
  }).then(
    (r) => r.ok,
    () => false,
  );

const checks = [
  {
    what: "Game tests",
    command: "cd game && pnpm test",
    go: () => run("pnpm", ["test"], "game"),
    note: (o) => /Tests\s+(.+)/.exec(o)?.[1],
  },
  {
    what: "Types and production build",
    command: "cd game && pnpm build",
    go: () => run("pnpm", ["build"], "game"),
  },
  {
    what: "Format",
    command: "cd game && pnpm format:check",
    go: () => run("pnpm", ["format:check"], "game"),
  },
  {
    what: "Links and cited tests in the docs",
    command: "cd game && pnpm check:docs",
    go: () => run("node", ["infra/check-docs.mjs"], ""),
    note: (o) => o.trim().split("\n").at(-1),
  },
  {
    what: "Contract tests",
    command: "cd contracts && cargo test --locked",
    needs: async () =>
      (await run("cargo", ["--version"], "")).code === 0 || "needs Rust",
    go: () => run("cargo", ["test", "--locked"], "contracts"),
    note: (o) =>
      `${[...o.matchAll(/test result: \w+\. (\d+) passed/g)].reduce((n, m) => n + +m[1], 0)} passed`,
  },
  {
    what: "Contracts, tokens and pools on testnet",
    command: "cd game && pnpm check:testnet",
    needs: async () => (await online()) || "can't reach Stellar testnet",
    go: () => run("node", ["infra/check-contracts.mjs"], ""),
    note: (o) => `${o.match(/^✓/gm)?.length ?? 0} checks`,
  },
];

if (!json)
  console.log("Running every check that needs no keys. About a minute.\n");
const results = await Promise.all(
  checks.map(async ({ what, command, needs, go, note }) => {
    const ready = needs ? await needs() : true;
    if (ready !== true)
      return { what, command, status: "skipped", note: ready };
    const { code, out, seconds } = await go();
    const text = plain(out);
    return {
      what,
      command,
      status: code === 0 ? "pass" : "fail",
      seconds,
      note:
        code === 0 ? (note?.(text)?.trim() ?? "") : text.trim().slice(-1500),
    };
  }),
);
if (json) console.log(JSON.stringify(results, null, 2));
else {
  const mark = { pass: "✓", fail: "✗", skipped: "–" };
  for (const r of results)
    console.log(
      `${mark[r.status]} ${r.what}${r.status === "skipped" ? " (skipped)" : ""} · ${r.note ? `${r.note} · ` : ""}${r.command}`,
    );
  const count = (s) => results.filter((r) => r.status === s).length;
  console.log(
    `\n${count("pass")} passed, ${count("fail")} failed, ${count("skipped")} skipped`,
  );
}
process.exitCode = results.some((r) => r.status === "fail") ? 1 : 0;
