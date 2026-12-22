<div align="center">

**English** · [Español (full docs)](README.es.md)

<img src="docs/img/logo.png" width="200" alt="Stellar Conquer logo: a colossus helmet in front of a planet, crossed by Stellar's two bars">

# Stellar Conquer

**Pick a faction and conquer the Stellar ecosystem.**

A 3D universe where every planet is a real Stellar project. You conquer it in a 3 to 5 minute battle that a
Soroban contract replays, move by move, before changing its owner on a map shared by every player.

[**Play now**](https://stellar-conquer.vercel.app) · [How it works](#how-it-works) · [Contracts](#contracts-on-testnet) · [Run it](#run-it-locally)

![Main menu](docs/img/menu-en.jpg)

</div>

## Why it needs Stellar

- **No referee.** The browser sends orders, not results. The **Galaxy** contract simulates the whole battle on-chain,
  including the rival, and only then changes the owner. Faking a win gets rejected.
- **No oracle.** The **Duel** contract lets players predict live battles. It asks Galaxy who won, because Galaxy
  already replayed the match.
- **No extension, no seed phrase.** Each player gets an OpenZeppelin smart account controlled by a passkey. They sign
  once and play for 24 hours with a session key that can only call Galaxy.
- **Real ecosystem data.** 878 conquerable planets with SCF funding, TVL and audits from Stellar Scout, the source
  behind Raven.

## What is real and what is simulated

| Part | Status |
|---|---|
| Planet conquest and shared map | **Real on testnet**: [Galaxy](https://stellar.expert/explorer/testnet/contract/CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y) |
| Live duels (predictions between players) | **Real on testnet** with valueless test XLM: [`CB7U5MSB…JFHW`](https://stellar.expert/explorer/testnet/contract/CB7U5MSBF2QNIH3JXXCCR76XNOS7PCTLJHVGHTEGGDCRLBDATHDJJFHW) |
| Player wallet | **Real on testnet**: passkey smart account, funded by Friendbot |
| Network fees | On testnet, a disposable gas account created by the browser. Mainnet needs a relayer; it doesn't exist yet |
| Project data | **Real** snapshot from Stellar Scout |
| Initial owner of each planet | Simulated distribution |
| In-game DEX, market, inventory, and the long All-out war mode | **Simulated in the browser**. Their contracts (Conquest, Armory, Vault) are deployed, but the game doesn't call them yet |

## How it works

```mermaid
sequenceDiagram
  actor P as Player
  participant W as Passkey smart account
  participant G as Galaxy
  participant D as Duel
  actor R as Another player
  P->>W: Create with passkey, claim test XLM, open 24 h session
  alt Normal battle
    P->>G: start (session key)
  else Betting on yourself
    P->>D: open with a stake (passkey)
    D->>G: start
    R->>D: bet: wins or loses (90 seconds)
  end
  G-->>P: Seed drawn by the network
  P->>P: Plays for 3 to 5 minutes
  P->>G: conquer(orders)
  G->>G: Replays the whole battle
  G-->>P: New owner of the planet
  D->>G: outcome?
  D-->>R: Pays whoever was right
```

| Decision | Why |
|---|---|
| Same integer-only simulation in TypeScript and Rust | Browser and contract reach the same result; both test suites compare the same 90 sample matches |
| The seed comes from the network | Nobody picks an easy map |
| 878-planet catalog as a Merkle root | The contract stores 32 bytes; each battle carries its planet's proof |
| One storage entry per planet | Players on different planets don't block each other |
| The session key never touches funds | Bets always ask for the passkey. A stolen session can play battles until it expires, nothing else |
| Duel has no admin | Nobody can upgrade it, pause it or withdraw the pot |

### Live duels

![Live duels](docs/img/duels.jpg)

A pilot stakes test XLM on their own battle. For 90 seconds anyone can back them or bet against them. Those who are
right share the losing side minus a 2% fee; if nobody takes the other side, everyone is refunded.

## Contracts on testnet

| Contract | Purpose | Address |
|---|---|---|
| **Galaxy** | Shared map: opens battles, replays them, changes planet owners | [`CBSMPIM3…SK4Y`](https://stellar.expert/explorer/testnet/contract/CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y) |
| **Duel** | Predictions on live battles, settled by Galaxy | [`CB7U5MSB…JFHW`](https://stellar.expert/explorer/testnet/contract/CB7U5MSBF2QNIH3JXXCCR76XNOS7PCTLJHVGHTEGGDCRLBDATHDJJFHW) |
| **Conquest** | Verifiable results, disputes and STAR rewards | [`CDLYRDS5…MH4F`](https://stellar.expert/explorer/testnet/contract/CDLYRDS54S4JORCXDG2WEI4WQM2UHJNTWNPAWRWRM7OOYKNOH3UOMH4F) |
| **Armory** | Items, shop and player market | [`CBTEP7D3…3SVD`](https://stellar.expert/explorer/testnet/contract/CBTEP7D3PBXYIU5NR5MVWZ5QYYMWWJVN2CY4JPZNTS5Q4YIKNAOD3SVD) |
| **Vault** | Match sessions and resource settlement | [`CDXT746J…WOR`](https://stellar.expert/explorer/testnet/contract/CDXT746JJMMTC2ILHGC7WB2QZLXPW7FUABWCUQOF665KW7BRRMWHPWOR) |

Example: [a planet conquered with a passkey wallet and its session key](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc).

## Known limits

- The contract proves that the orders win, not that a human gave them. A bot could search for a winning match.
- A pilot can lose on purpose with an accomplice betting against them. Duel limits it (each side accepts at most what
  the pilot staked) but can't prevent it. Real money would need a solution to this and a review of gambling law.
- None of our contracts has been audited. Smart Account Kit, the passkey client, hasn't completed a public audit either.

## Run it locally

Node 22.12 or later, pnpm, and Rust with the Stellar CLI for the contracts.

```bash
cd game && pnpm install
pnpm dev      # open http://localhost:5174 (passkeys don't work on 127.0.0.1)
pnpm test     # 72 tests
pnpm build

cd ../contracts
cargo test    # 32 tests
stellar contract build
```

The game is in English and Spanish; the switch is in the menu and in Help.

## Built before and during the hackathon

- **Before (25 to 28 November 2026):** the 3D universe, the long strategy mode, and the Conquest, Armory and Vault contracts.
- **During Stellar Hacks: Full Orbit (from 14 December 2026):** the quick conquest battle, the Galaxy contract and its
  on-chain replay, the shared map, passkey wallets and sessions, the Duel contract, the new graphics and menu, and
  the English version. The commit history shows each step.
