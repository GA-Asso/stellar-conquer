# Stellar Conquer: guide for reviewers and coding agents

A browser strategy game where every planet is a real Stellar project. Players conquer planets in 3 to 5 minute battles, and a Soroban contract replays each battle before changing the owner. Everything is on Stellar **testnet**, with coins that have no value.

Read this for how to run and check it. Read the [README](README.md) for what it does, who it is for and what is simulated, and [docs/EVIDENCE.md](docs/EVIDENCE.md) for each claim with its proof and its weak points.

## Run it

Node 22.12 or later and pnpm. No environment variables, no keys, no wallet.

```bash
cd game
pnpm install
pnpm dev          # http://localhost:5174 (use localhost: passkeys don't work on 127.0.0.1)
```

Live version: https://stellar-conquer.vercel.app. It needs JavaScript and WebGL, so a plain HTTP fetch only returns a short description.

| Direct link | What opens |
|---|---|
| `/?tour` | Quick tour, five stops, no wallet |
| `/?mundo=blend` | A world you can walk. Also `soroswap`, `aquarius`, `defindex`, `reflector`, `freighter`, `moneygram`, `etherfuse` |
| `/?ruta` | Guided on-chain route, about 15 minutes: wallet, prediction, conquest and payout |

## Check it

```bash
cd game && pnpm verify          # everything below that needs no keys, in under a minute. --json for programs
```

The first Rust build takes a few minutes more. What can't run on your machine is listed as skipped, not as passed.

| Command | What it proves | Needs |
|---|---|---|
| `cd game && pnpm test` | 260 tests: both simulations, economy, CCTP encoding, security policy, translations | Node |
| `cd game && pnpm build` | Types (strict) and production build | Node |
| `cd contracts && cargo test` | 104 contract tests | Rust |
| `cd game && pnpm check:docs` | Every local link and every contract test cited in the documentation exists | Node, git |
| `cd game && pnpm check:testnet` | The addresses exist, our contracts point to each other, tokens derive from their issuer and third-party contracts are the ones each project publishes. Read only | Network |
| `cd game && pnpm check:testnet --build` | The same, and that the deployed code is what this repository builds | Rust 1.93.1, Stellar CLI 30 |
| `cd game && pnpm e2e:duel` | A real bet between two new accounts: open, bet, early claim refused, payout. About 40 seconds | Network |
| `cd game && pnpm e2e:battle` | A new account claims a win without playing and is refused, then plays and conquers a planet. 3 to 5 minutes. It changes the shared map | Network |
| `cd game && pnpm dev`, then `pnpm e2e:agents` | Ten attacks on the service for agents: reused, short and redirected payments are refused, and errors are not charged. Under a minute | Network |

The end-to-end commands use throwaway accounts funded by Friendbot. A Node warning about `--localstorage-file` is harmless.

**About comparing the deployed code.** Most contracts were built with Stellar CLI 25.1 without optimizing, and Market with CLI 30.1, optimized. The check builds both ways and ignores only the metadata section where the tools write their version. Armory is the exception: an older version is on the network, and the game doesn't call it.

## Where each claim lives

| Claim | Code | Test |
|---|---|---|
| The contract replays the battle | [`contracts/galaxy/src/sim.rs`](contracts/galaxy/src/sim.rs), `conquer` in [`lib.rs`](contracts/galaxy/src/lib.rs) | `same_result_as_the_game`, `rejects_what_did_not_happen`, `the_longest_match_fits_in_a_transaction` in [`test.rs`](contracts/galaxy/src/test.rs) |
| The browser runs the same rules | [`game/src/conquest/sim.ts`](game/src/conquest/sim.ts) | [`game/test/contract.test.ts`](game/test/contract.test.ts): 120 sample battles shared with Rust |
| Bets without an oracle | [`contracts/duel/src/lib.rs`](contracts/duel/src/lib.rs) | `the_pot_always_balances`, `never_pays_more_than_it_holds` |
| Prediction market with order book and AMM | [`contracts/market/src/lib.rs`](contracts/market/src/lib.rs) | `the_money_always_balances`, `takers_get_the_best_of_book_and_amm` |
| Agents pay with x402 and bet with their own key | [`game/server`](game/server), [`agent-check.mjs`](game/scripts/agent-check.mjs) | [`game/test/agents.test.ts`](game/test/agents.test.ts), `pnpm e2e:agents` |
| Admin changes to Galaxy wait 24 hours | [`contracts/galaxy/src/lib.rs`](contracts/galaxy/src/lib.rs) | `the_admin_cannot_change_anything_without_notice` |
| Passkey wallet and 24-hour session | [`game/src/chain/wallet.ts`](game/src/chain/wallet.ts), [`session.ts`](game/src/chain/session.ts) | [`game/test/session.test.ts`](game/test/session.test.ts) |
| USDC through Circle's CCTP | [`game/src/chain/cctp.ts`](game/src/chain/cctp.ts), [`bridge.ts`](game/src/chain/bridge.ts), [`deposit.ts`](game/src/chain/deposit.ts) | [`game/test/cctp.test.ts`](game/test/cctp.test.ts) |
| Blend, Soroswap, Aquarius, DeFindex, Reflector | [`blend.ts`](game/src/chain/blend.ts), [`trade.ts`](game/src/chain/trade.ts), [`aqua.ts`](game/src/chain/aqua.ts), [`vault.ts`](game/src/chain/vault.ts), [`prices.ts`](game/src/chain/prices.ts) | Example transactions in the [contract map](docs/CONTRACT-MAP.md) |

Addresses: [`deployment.testnet.json`](game/src/chain/deployment.testnet.json). Each one with the transaction that created it: [docs/ONCHAIN.md](docs/ONCHAIN.md).

## What is not finished

- **Simulated in the browser:** item shop, orders, crafting, ships and the long All-out war mode. The full list is in [What is real and what is simulated](README.md#what-is-real-and-what-is-simulated).
- Conquest, Armory and Vault are deployed and tested, but the game doesn't call them yet.
- No independent audit. [Our own review](docs/CONTRACTS.md#security-review) lists its findings and the risks that remain, and the [threat model](docs/THREAT-MODEL.md) says what is still open.
- Few players so far: most conquests on the map come from our own test wallets.
- The 3D universe, the long mode and those three contracts were built from 25 to 28 November 2026, before the hackathon. The rest started on 14 December: see [Built before and during](README.md#built-before-and-during-the-hackathon).

## If you change the code

- The battle simulation exists twice, in `game/src/conquest/sim.ts` and `contracts/galaxy/src/sim.rs`. Both must give the same result, so change them together.
- Visible text goes through `tr('texto en español')` with its English in `game/src/i18n/en.json`. A test fails if one is missing.
- Format before committing: `pnpm format` in `game/` and `cargo fmt --all` in `contracts/`. GitHub checks both.
- A new server must be added to `connect-src` in `game/vercel.json`.
- A badly encoded CCTP recipient loses the funds. Don't touch `cctp.ts` without running its test.
- Transactions share the account that pays the fee, so they go through the queue in `game/src/chain/net.ts`, never in parallel.
- Code comments are in Spanish; names, tests in Rust and documentation are in English. Every main document has a Spanish pair.
