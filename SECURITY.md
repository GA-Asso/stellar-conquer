# Security policy

[Español](#política-de-seguridad)

Stellar Conquer runs on **testnet**, with coins that have no value. None of our contracts has had an independent audit: don't use this code with real money.

**Found something?** [Open an issue](https://github.com/GA-Asso/stellar-conquer/issues) with the steps to repeat it and, if there is one, the transaction. No real funds are at risk, so it can be public. Never include keys or recovery phrases.

- **In scope:** the contracts in [`contracts/`](contracts), the game and the service for agents.
- **Out of scope:** Blend, Soroswap, Aquarius, DeFindex, Circle and the other protocols we use. Report those to their teams.
- **Please don't** overload the public site or testnet to prove a point. Everything can be run locally.

What we already know: [threat model](docs/THREAT-MODEL.md) · [our own review and accepted risks](docs/CONTRACTS.md#security-review) · [limits of the service for agents](docs/AGENT-API.md#what-remains).

## Política de seguridad

Stellar Conquer funciona en **testnet**, con monedas sin valor. Ninguno de nuestros contratos ha tenido una auditoría independiente: no uses este código con dinero real.

**¿Encontraste algo?** [Abre un aviso](https://github.com/GA-Asso/stellar-conquer/issues) con los pasos para repetirlo y, si existe, la transacción. No hay fondos reales en riesgo, así que puede ser público. Nunca incluyas llaves ni frases de recuperación.

Lo que ya sabemos: [modelo de amenazas](docs/MODELO-DE-AMENAZAS.md) · [nuestra revisión](docs/CONTRATOS.md).
