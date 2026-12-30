# Contributing

Issues and pull requests are welcome in English or Spanish. / Se aceptan avisos y cambios en inglés o español.

## Before you send a change

```bash
cd game && pnpm install
pnpm format && (cd ../contracts && cargo fmt --all)
pnpm verify        # tests, build, format, docs, contracts and testnet
```

One change per pull request, saying what was wrong and how you checked it. GitHub runs the same tests, plus Clippy on the contracts.

## Rules that aren't obvious

- **The battle rules exist twice**, in [`sim.ts`](game/src/conquest/sim.ts) and [`sim.rs`](contracts/galaxy/src/sim.rs). Change both together, or the contract will refuse wins that the game shows.
- **Every visible text** goes through `tr('texto en español')`, with its English in [`en.json`](game/src/i18n/en.json).
- **Main documents come in pairs**, English and Spanish.
- **No keys in the repository**, not even testnet ones.
- **Say what is simulated.** If something doesn't happen on Stellar, the screen and the README say so.

The rest is in [AGENTS.md](AGENTS.md#if-you-change-the-code). Security problems: [SECURITY.md](SECURITY.md).

By contributing you agree that your code is published under the [MIT license](LICENSE).
