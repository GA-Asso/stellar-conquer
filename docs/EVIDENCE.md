# Evidence, question by question

[Español](EVIDENCIA.md) · [How to run it](../AGENTS.md) · [What is real and what is simulated](../README.md#what-is-real-and-what-is-simulated)

What we claim, where it is and how to check it, in the order of the four judging questions of Stellar Hacks: Full Orbit. Each part ends with what is still weak.

```bash
git clone --depth 1 https://github.com/GA-Asso/stellar-conquer
cd stellar-conquer/game && pnpm install && pnpm verify
```

`pnpm verify` runs every check that needs no keys or wallet: tests, build, format, documentation links, contract tests and the state of testnet. Without Rust or without network, that row says "skipped". `pnpm verify --json` gives the same to a program.

## 1. Does it build, run and do what the README says?

| Claim | How to check it |
|---|---|
| It builds and its tests pass | `pnpm verify`: 260 game tests and 104 contract tests. [GitHub](https://github.com/GA-Asso/stellar-conquer/actions/workflows/tests.yml) repeats them on every push to `main` |
| You can try it without a wallet | [`/?tour`](https://stellar-conquer.vercel.app/?tour) |
| Our contracts are on testnet and point to each other | `pnpm check:testnet`. Read only |
| The code on the network is the code in this repository | `pnpm check:testnet --build`. Armory is the exception: an older version is deployed and the game doesn't call it |
| A false win is refused and a real one changes the owner | `pnpm e2e:battle` plays a whole battle with a new account, 3 to 5 minutes. A past example: [conquest](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc) |
| Bets are paid without an oracle | `pnpm e2e:duel` opens, bets, is refused an early claim and collects. About 40 seconds |
| The service for agents refuses reused, short or redirected payments | `pnpm dev`, then `pnpm e2e:agents` |

**Still weak.** The item shop, crafting, ships and All-out war run in the browser, not on-chain. Conquest, Armory and Vault are deployed but unused. Passkeys need a person with a fingerprint, face or PIN, so no script covers that step.

## 2. Is it new for Stellar?

| Claim | Where |
|---|---|
| A contract replays a real-time battle of 3 to 5 minutes, rival included, in one transaction | [`sim.rs`](../contracts/galaxy/src/sim.rs). Tests in `contracts/galaxy`: `same_result_as_the_game`, `the_longest_match_fits_in_a_transaction` |
| A prediction market settles on that result, and a trader can go and play for it | [`market`](../contracts/market/src/lib.rs). Test in `contracts/market`: `a_lone_player_buys_conquers_and_collects` |
| Eight worlds where the real protocol is part of the game | [What each world does](WORLDS.md), with what is real and what is simulated in each |
| An agent can pay for an analysis, check an unsigned bet and sign it with its own key | [Prediction markets for agents](AGENT-API.md) |

**Still weak.** Replaying a game in a contract isn't unique to us. [What already exists](../README.md#what-is-new-here) names the projects closest to ours, including four in this hackathon.

## 3. Who is it for, and would they use it?

| Claim | Where |
|---|---|
| For players: free, in the browser, no extension and no seed phrase | [Who it's for](../README.md#who-its-for) |
| For newcomers: a way to get to know the ecosystem | 878 projects from the Raven directory are planets; to win one you open the project's site |
| For projects: a prize on their own planet | It works on testnet through Market. [Business model](../README.md#business-model) says what is live and what is planned |
| There is a plan to reach mainnet | [Roadmap](ROADMAP.md), with how each step can be checked |

**Still weak.** This is our weakest point. Few people outside the team have played, no project has paid for a prize, and most conquests on the map come from our own test wallets. We have no usage numbers to show.

## 4. Would another developer trust the code?

| Claim | Where |
|---|---|
| Two implementations of the rules, kept equal | [`contract.test.ts`](../game/test/contract.test.ts): 120 sample battles that TypeScript writes and Rust replays |
| Money always balances | Tests in `contracts/duel` and `contracts/market`: `the_pot_always_balances`, `the_money_always_balances`, `never_pays_more_than_it_holds` |
| Known threats, what stops each one and what remains | [Threat model](THREAT-MODEL.md) · [our own review](CONTRACTS.md#security-review) |
| Strict types, one format, no known vulnerable dependency | [`tsconfig.json`](../game/tsconfig.json), `pnpm format:check`, `pnpm audit --prod` (checked on 29 December 2026) |
| The documentation doesn't point to things that don't exist | `pnpm check:docs` checks local links and the contract tests cited here |
| How to change it | [Contributing](../CONTRIBUTING.md) · [Code map](../README.md#code-map) |

**Still weak.** No independent audit. Some screen files are long: `hud.ts` and `universe.ts` pass 2,000 lines. Code comments are in Spanish. We wrote the code with help from Claude, an AI model, and the review was done with it too.

## What was built during the hackathon

The game existed before: the 3D universe, the long strategy mode and three contracts are from 25 to 28 November 2026. Everything else started on 14 December. [Before and during](../README.md#built-before-and-during-the-hackathon) lists it, and the dates are in the history:

```bash
git fetch --unshallow
git log --since=2026-12-14 --reverse --format='%ad %s' --date=short
```
