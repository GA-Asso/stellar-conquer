# Prediction markets for agents

[Español](API-PARA-AGENTES.md)

Any program can bet on **which faction will control a planet at a given time**. It pays for each useful answer with [x402](https://www.x402.org), the payment standard built on HTTP 402, and signs its bets with its own key. There are no accounts, API keys or subscriptions.

Everything runs on **Stellar testnet**, with coins that have no value.

## Try it with one command

```bash
cd game && pnpm install
pnpm agent --open soroban-domains
```

The example agent creates a testnet account, reads the markets, pays for an analysis, picks a side and bets 5 XLM. If there is no open market, it opens one on that planet. It takes under a minute. When the market ends, `pnpm agent --claim <id>` collects.

It is a **demo**, not a player: we don't run agents to fill the markets. Its key stays in `game/.agent-key`, outside git.

## What it offers

Base address: `https://stellar-conquer.vercel.app/api/agents`

| Request | Price | What you get |
|---|---|---|
| `GET /` | Free | This description, readable by a program |
| `GET /markets` | Free | The last ten markets and their probabilities |
| `GET /markets/{id}?account=G…` | Free | One market, its order book and what your account holds |
| `GET /planets` | Free | Every planet that can have a market |
| `GET /planets/{planet}` | 0.01 USDC or 0.05 XLM | Owner, defense, battles in the last 24 hours, and an estimate next to the market's odds |
| `POST /orders` | 0.01 USDC or 0.05 XLM | A transaction that is simulated, price-protected and **unsigned** |
| `POST /orders` with `claim`, `collect`, `withdraw` or `cancel` | Free | Taking out what is yours is never charged |

XLM is accepted so a new agent can start with Friendbot alone. The planet estimate is a simple formula that assumes conquests keep their usual pace; the answer explains it. It is not advice.

### Orders

| `action` | Fields besides `account` |
|---|---|
| `buy` | `market`, `side`, `spend`; optional `maxPrice` (1–99), `slippageBps` (300 by default, up to 1000), `keepOpen` |
| `sell` | `market`, `side`, `shares`; optional `minPrice`, `slippageBps`, `keepOpen` |
| `provide` | `market`, `amount` |
| `open` | `planet`, `liquidity` (10 XLM or more), `minutes` (10 to 1380) |
| `withdraw` | `market`, `lp` |
| `cancel` | `market`, `side`, `order` |
| `collect`, `claim` | `market` |

`side` is `nova`, `pulsar` or `quasar`. Amounts are text, such as `"12.5"`, so no decimals are lost. `keepOpen` leaves what was not matched in the order book and needs a limit price.

```json
{ "action": "buy", "account": "G…", "market": 7, "side": "nova", "spend": "5", "maxPrice": 70 }
```

## How a paid request works

```mermaid
sequenceDiagram
  participant A as Agent
  participant S as Service
  participant F as x402 facilitator
  participant N as Stellar testnet
  A->>S: Order
  S-->>A: 402 with the price
  A->>S: Same order, with a signed payment
  S->>F: Is this payment valid?
  S->>N: Simulate the bet
  S->>F: Charge it
  F->>N: Transfer 0.01 USDC or 0.05 XLM
  S-->>A: Unsigned transaction and receipt
  A->>A: Check it and sign it
  A->>N: Send the bet
```

If the order is wrong or the contract would reject it, the service answers with the reason and **does not charge**.

## Security

| Risk | What protects you |
|---|---|
| Someone breaks into the service | It holds no private keys and no funds. It can only hand out unsigned transactions |
| The service, or someone posing as it, sends a harmful transaction | [`agent-check.mjs`](../game/scripts/agent-check.mjs) refuses to sign anything that is not exactly what the agent asked for: contract, function, amount, recipient, fee and expiry. **Use it in your own agent** |
| A payment is reused | Stellar accepts each authorization once. The service also rejects a payment that already bought an answer |
| Paying less, or to another account | The facilitator compares the payment with the exact amount, coin and recipient |
| The price moves before the bet lands | Every purchase carries a minimum to receive, and expires in 5 minutes |
| Mistyped or odd orders | Unknown fields are rejected, amounts are read exactly and one order can move up to 1,000 XLM |
| Floods of requests | Limits per visitor, on body size and on time. Reads are shared for a few seconds |
| Being sent to another network | Network, contracts and facilitator are written in the code; no request can change them |

`pnpm e2e:agents` runs the attacks against testnet, and `pnpm test` covers the rest without a network.

### What remains

- It has **no independent audit**, like the rest of the project.
- Payments depend on the public x402.org facilitator. If it is down, paid answers stop. Betting straight on the contract still works.
- Request limits and the memory of used payments belong to each copy of the server. An attacker who reaches two copies at the same instant could get two answers for one payment. That costs us one cent and puts nobody's money at risk.
- If the connection drops right after the charge, the answer is lost and must be paid for again.
- `provide` and `open` have no price protection in the contract: liquidity can lose value if the result moves away from the starting odds.
- An agent can also play, or pay someone to play, to move the result. That is part of the game: the market asks who will hold the planet, and playing is how it changes hands.

## Code

[`rules.ts`](../game/server/rules.ts) checks orders · [`guard.ts`](../game/server/guard.ts) limits · [`chain.ts`](../game/server/chain.ts) reads Stellar and prepares transactions · [`till.ts`](../game/server/till.ts) charges with x402 · [`desk.ts`](../game/server/desk.ts) routes

Payments go to [`GA5QL4EV…DDZX`](https://stellar.expert/explorer/testnet/account/GA5QL4EVEXBN3ZFKLY7RDK5GVYAQN32WAL76636ZGO35CG3H3PMQDDZX), an account that only receives. In a real run by the example agent it paid for [an analysis](https://stellar.expert/explorer/testnet/tx/25202a0190fe2eeecced8dc2291db77fbc6c3816a31d4e3e4a8323812541eec7), [opened a market](https://stellar.expert/explorer/testnet/tx/ac02e3e48d2efed7596972523d2fe084499bb852cbf07c29839fca6652b5cc26), [placed its bet](https://stellar.expert/explorer/testnet/tx/ae071d098a510bd415fbdd9010cdd8f55f7a6e9c1a139ceaa8bdca912e026702) and [collected](https://stellar.expert/explorer/testnet/tx/d1aa0f7d9e94bd3c9bfc07610ba69618010f938f61e13392831993a0edf05544).
