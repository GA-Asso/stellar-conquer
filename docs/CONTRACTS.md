# Contracts: architecture and security review

[Español](CONTRATOS.md) · Code: [`contracts/`](../contracts) · Addresses: [`deployment.testnet.json`](../game/src/chain/deployment.testnet.json)

Everything here runs on Stellar **testnet** with valueless test assets.

## The big picture

```mermaid
flowchart LR
  P([Player · passkey]) --> W[Smart account]
  S([24 h session key]) --> W
  W -->|start · conquer · resign| G[Galaxy]
  W -->|open · bet| D[Duel XLM / USDC]
  W -->|open · trade · provide| F[Market]
  W -->|build| M[Mine]
  W -->|spend| Q[Rewards]
  B([Anyone]) -->|win| Q
  W -->|set · clear| N[Profile]
  B -->|settle| K[Anchor]
  K <-->|sells or buys| L[(Soroswap markets)]
  D -->|start · outcome| G
  F -->|planet| G
  M -->|planet| G
  Q -->|outcome · pilot| G
  Q <-->|prizes and purchases| V[(STAR · LMN · MTL · NRG)]
  D <-->|stakes and payouts| T[(XLM · USDC)]
  F <-->|shares, liquidity and payouts| T
  M -->|mint · burn| R[(LITHIUM · HELIUM3 · TITANIUM · ICE)]
  A([Admin]) -->|announce, wait 24 h, apply| G
```

**Galaxy is the only source of truth.** It decides who won by replaying the battle. Duel, Market, Mine and Rewards ask
Galaxy and none of them has an admin. Only one function trusts the browser: `cash` in Rewards. It has a daily limit and the game no longer calls it. That makes Galaxy the contract to protect.

A second group, **Conquest, Armory and Vault**, is the economy of the long strategy mode. It is deployed and tested, but
the game doesn't call it yet.

| Contract | Holds money | Admin | Upgradeable | Trusts |
|---|---|---|---|---|
| Galaxy | No | Yes, with 24 h notice | Yes, with 24 h notice | Nobody |
| Duel | Yes: open pots | No | No | Galaxy, the token |
| Market | Yes: shares, orders and liquidity | No | No | Galaxy, the token |
| Mine | No, but it is the only minter | No | No | Galaxy |
| Rewards | Yes: the prize pot | No | No | Galaxy, the tokens. `cash` also trusts the browser, up to a daily limit |
| Anchor | Yes: the price reserve | No | No | Soroswap, the tokens |
| Profile | No | No | No | Nobody |
| Conquest | Yes: STAR rewards and bonds | Yes | Yes | An off-chain verifier's signature |
| Armory | Items on sale | Yes | Yes | Its admin |
| Vault | No, but it mints LMN, MTL and NRG | Yes | Yes | The verifier, Armory |

## One conquest, step by step

```mermaid
sequenceDiagram
  participant B as Browser
  participant D as Duel
  participant G as Galaxy
  participant M as Mine
  B->>D: open(stake, planet, proof)
  D->>G: start(planet, proof)
  G-->>D: random seed
  Note over B: the battle is played locally, 1 to 5 minutes
  B->>G: conquer(orders)
  Note over G: replays every tick, moving the rival itself
  G-->>B: new owner
  B->>D: claim()
  D->>G: outcome(seed)
  G-->>D: Won
  B->>M: mine(planet)
  M->>G: planet()
  M-->>B: 25 units of its resource
```

Without a bet, the browser calls `Galaxy.start` directly with the session key and Duel isn't involved.

## Galaxy

The shared map. It stores which side controls each planet.

| Function | Who signs | What it does |
|---|---|---|
| `start` | Player | Checks the planet against the catalog, fixes the pilot's side forever, draws the seed and opens the battle |
| `conquer` | Player | Replays the battle from the orders. If the player wins, the planet changes hands |
| `resign` | Player | Gives up the open battle |
| `outcome` | Nobody | `Open`, `Won` or `Lost`, for other contracts |
| `announce` · `apply` · `cancel` | Admin | Changes the code, the catalog or the admin, 24 hours after announcing it |
| `notice` · `planet` · `pilot` · `battle` · `catalog` | Nobody | Reads |

- **Orders, not results.** Each order takes 4 bytes. One impossible order rejects the whole battle.
- **Integers only.** The same simulation exists in TypeScript and Rust.
- **Catalog in 32 bytes.** 878 planets, their defense and first owner fit in a Merkle root; each battle carries its proof.
  Leaves and nodes are hashed with different prefixes, so a node can't pass as a planet.
- **Storage.** Planets, pilots and victories are persistent. Open battles are temporary and expire after an hour.

## Duel

Predictions on a live battle. There is one instance per currency.

| Function | Who signs | What it does |
|---|---|---|
| `open` | Pilot's passkey | Opens the battle in Galaxy and stakes 1 to 500 on themselves |
| `bet` | Bettor's passkey | Backs the pilot or bets against them, for 90 seconds |
| `claim` | Nobody | Pays `who` their share. Money can only go to `who` |
| `duel` · `bet_of` · `recent` | Nobody | Reads |

- The winning side recovers its stake and shares the losing side, minus 2%. With nobody against, everything is refunded.
- Each side accepts at most what the pilot staked.
- State is saved before money moves, and Soroban doesn't allow a contract to be re-entered.

## Market

A prediction market on which side will hold a planet at a given hour, with order book and AMM. It runs in XLM.

| Function | Who signs | What it does |
|---|---|---|
| `open` | Opener's passkey | Opens a market on a planet with 10 to 50,000 XLM of liquidity, for 10 minutes to 23 hours |
| `trade` | Trader's passkey | Buys or sells shares against the book and the AMM, with a limit price and a minimum to receive |
| `cancel` | Owner's passkey | Removes an order and returns what it held |
| `split` · `merge` | Trader's passkey | Turns 1 XLM into one share of each side, and back |
| `provide` · `withdraw` | Provider's passkey | Adds or removes AMM liquidity |
| `collect` | Nobody | Delivers what filled orders earned. Money can only go to its owner |
| `observe` | Nobody | Writes down who holds the planet now, as evidence for the close |
| `settle` · `claim` | Nobody | After the hour, decides from Galaxy and pays everyone their share |
| `quote` · `market` · `book` · `position` · `recent` | Nobody | Reads |

- **Prices are probabilities.** 1 XLM creates one share of each side, so the contract always holds 1 XLM per set and can't owe
  more. The AMM keeps the product of its three balances constant.
- **Best price first.** `trade` walks up to 8 orders of the book and fills with the AMM up to the price of each one. The book
  holds 16 orders per side; when it's full, a better order pushes out the worst, which gets its money back.
- **Fees:** 1% to liquidity on what the AMM trades and 1% to the treasury, paid by whoever takes. A waiting order is free.
- **Trading stops at four fifths of the time**, so nobody can buy a result that is already decided. Cap: 100,000 XLM per market.
- **If the owner can't be proven**, or the planet is free, every share pays a third.

It replaces **Forecast** (23 December 2026), a simpler version with a shared pot that the game no longer calls. Its code is still in `contracts/forecast`.

## Profile

The name and short bio a player chooses to make public.

| Function | Who signs | What it does |
|---|---|---|
| `set` | Player's passkey | Publishes or changes their own profile: name up to 96 bytes, bio up to 640, no control characters |
| `clear` | Player's passkey | Removes it. Past transactions stay in the network's history |
| `get` | Nobody | Reads |

- Nobody can write someone else's profile, and there is no admin. The 24-hour session key can't sign this: it only works with Galaxy.
- Anyone can call the contract without the game, so the game cleans and escapes every name it reads.

## Mine

Conquered planets produce game resources, issued as Stellar assets.

| Function | Who signs | What it does |
|---|---|---|
| `mine` | Nobody | Mints what the planet produced. It can only go to the owner Galaxy reports |
| `build` | Owner | Burns resources for a robot (double production) or a satellite (triple storage) |
| `yields` · `kind` · `resources` | Nobody | Reads |

- Each conquest pays 25 units, then 10 per hour, up to 24 hours of storage.
- The issuing account is locked (master weight 0) and Mine is the admin of the four assets.

## Rewards

Takes what a player earns to their wallet and charges what they spend. Address: [`CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7).
WASM hash: `32de9e4dbde5d2870d4e816c068c74de86e30e36cf4b8c6963e8662e73f0b238`.

| Function | Who signs | What it does |
|---|---|---|
| `win` | Nobody | Asks Galaxy if the player won that battle and pays 10 STAR, 20 LMN, 20 MTL and 10 NRG, once per battle |
| `cash` | Player's passkey | **Not used by the game since 24 December 2026.** Pays earnings counted by the browser. Needs a win in Galaxy; up to 50 STAR and 300 of each other coin per player and day. Returns what it really paid |
| `spend` | Player's passkey | Charges a purchase. Half of the STAR is burned; the rest returns to the pot. The game delivers the item: the contract only keeps the receipt |
| `left` · `paid` | Nobody | Reads |

- At most 5,000 STAR and 20,000 of each other coin leave the pot per day, among all players.
- It can't mint, has no admin and can't be upgraded. The pot (100,000 STAR and 200,000 of each other coin) only leaves through `win` and `cash`.
- `win` needs no signature because the prize can only go to the winner. If the network fails, the game tries again on the next visit.
- Checked on testnet with `game/scripts/e2e-rewards.mjs`: [a prize](https://stellar.expert/explorer/testnet/tx/03a58e8fe74e5fc8460ce7a11d78d6f3f15be3c0e4ef4542f2fb7157d488e0c0), [80 STAR requested and 50 paid](https://stellar.expert/explorer/testnet/tx/6991e9a9141f577a11ae91b93f4045e8c75647b60c5e36e9518a6f43dec5a868) because of the
  daily limit, and [a purchase](https://stellar.expert/explorer/testnet/tx/a2b8a1beb4125082bb53924433430b5a999ab85d28bd9907934664d56def71f6). Collecting the same win twice, or without a win, was rejected.

## Anchor

Keeps the STAR, LMN, MTL and NRG markets close to their price. Address: [`CCPHHNU3GZGMZYWGORTFD65EYLKSHRANBBJS6YW7PMMP4DFCOJ4OTP36`](https://stellar.expert/explorer/testnet/contract/CCPHHNU3GZGMZYWGORTFD65EYLKSHRANBBJS6YW7PMMP4DFCOJ4OTP36).
WASM hash: `a85038d4a09fc779881c883558d6b1a4b8b6fd83f182ddc21706d20d61f42756`.

| Function | Who signs | What it does |
|---|---|---|
| `settle` | Nobody | If a market is more than 2% away from its price, sells the coin when it is expensive or buys it when it is cheap, just enough to bring it back |
| `market` | Nobody | Reads the market and price of a coin |

- Prices, fixed at deployment: STAR 1, LMN 0.10, MTL 0.15 and NRG 0.25 XLM. **They are in XLM, not dollars.**
- It never trades at a worse price than the target, so pushing the market on purpose to profit from it costs whoever does it.
- It started with 50,000 STAR, 100,000 LMN, 100,000 MTL, 100,000 NRG and 1,500 XLM. The price holds while that reserve lasts.
- It has no admin and can't be upgraded: nobody, including us, can withdraw the reserve or change the prices.
- The game calls it when someone opens the DEX and finds a price out of place. Anyone else can do it too.
- First use on testnet: it sold 1,178.88 STAR for 2,863.29 XLM and 816.49 LMN for 86.10 XLM, and both markets returned to their price.

## Liquidity pools

The five markets the game treasury opened on Soroswap (four on 23 December 2026, STAR / USDC on the 27th), with `infra/seed-dex.sh`. The code is Soroswap's, not
ours, and our review doesn't cover it. We supplied the first liquidity, which set the first price.

| Pool | Address | What we put in |
|---|---|---|
| STAR / XLM | [`CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S`](https://stellar.expert/explorer/testnet/contract/CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S) | 2,000 STAR + 2,000 XLM |
| STAR / USDC | [`CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W`](https://stellar.expert/explorer/testnet/contract/CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W) | 4,078 STAR + 1,560 USDC |
| LMN / XLM | [`CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6`](https://stellar.expert/explorer/testnet/contract/CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6) | 15,000 LMN + 1,500 XLM |
| MTL / XLM | [`CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY`](https://stellar.expert/explorer/testnet/contract/CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY) | 10,000 MTL + 1,500 XLM |
| NRG / XLM | [`CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5`](https://stellar.expert/explorer/testnet/contract/CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5) | 6,000 NRG + 1,500 XLM |

The game also uses the [USDC / XLM pool](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS), which already existed.

## Conquest, Armory and Vault

- **Conquest** pays STAR for All-out war matches. A verifier signs the result (`report`), anyone can `dispute` it with a
  bond during the window, the admin settles the dispute (`resolve`) and the winner collects (`claim`). There are caps per
  player, per day and per pair of rivals.
- **Armory** holds the items: official shop (half of each payment is burned) and player market with a 5% royalty. Items on
  sale stay in the contract. `consume` needs both the vault's and the owner's authorization.
- **Vault** links a match to the economy. `deposit` burns resources, `sell` records sales and `settle` mints the result
  signed by the verifier, with daily caps.

---

# Security review

**22 December 2026.** This is our own review, done with Claude, an AI model. **It is not an independent audit.** Before
handling real money, the contracts need one.

**Method:** we read the six contracts line by line, wrote a failing test for the main findings before fixing them, sent
20,000 hostile battles to the replay, settled 3,000 random duels and compared 4,000 new matches between TypeScript and Rust.
We also checked that the testnet bytecode matched the repository and that both issuing accounts were locked.

> **Status:** every finding below is fixed in this repository. Galaxy and Duel run the fixed
> version on testnet since 23 December 2026 ([upgrade](https://stellar.expert/explorer/testnet/tx/d057101765405198f7853e1350973cbe8336fe1b05a34a5efb25ebbbd41bd805)). Vault and
> Conquest followed the same day. Armory still runs the previous one there, but the game doesn't call it.

Galaxy changed again on 24 December 2026 to replay the six battle maps ([upgrade](https://stellar.expert/explorer/testnet/tx/af6b9b2e0aa0cf48fc6133fad70d2df90e671c4f822724bf03989aa51dd677a1)). That change is newer than this review.

## Findings

| # | Severity | Contract | Problem | Fix |
|---|---|---|---|---|
| 1 | High | Galaxy | The admin key could replace the code or the catalog instantly. Whoever stole it could decide open duels and mint resources, because Duel and Mine trust Galaxy | Every change is announced on-chain and waits 24 hours. A battle lasts one hour at most, so no change reaches an open duel |
| 2 | Medium | Galaxy | Two allies attacking the same planet at once could both conquer it: the second took it from the first, and Mine paid the loot twice | If an ally already holds the planet, it stays theirs. The win still counts for whoever bet on it |
| 3 | Medium | Duel | If the treasury couldn't receive the fee (for example, a missing USDC trustline), nobody could collect and the pot stayed frozen | A failed fee payment no longer stops the payouts |
| 4 | Medium | Conquest | Anyone could call `claim` for the winner when the day's budget was used up, leaving them with 0 STAR | Only the winner can claim |
| 5 | Low | Conquest | Rewards could spend the bonds held for disputes, so a bond might not be returned | Bonds are counted separately |
| 6 | Low | Armory | The admin could raise the supply of a limited edition already sold | A limited supply can only go down |
| 7 | Low | Game | The screen allowed more than the 600 orders Galaxy accepts, so a very long win could be rejected | The game applies the same limit |
| 8 | Low | Armory, Vault | A wrong setting at deployment (royalty above 100%, missing assets) was accepted | The constructor rejects it |
| 9 | Info | Galaxy | A lost or leaked admin key couldn't be replaced | It can now be changed, with the same 24-hour notice |

## Risks we know and accept on testnet

- **Rewards and Anchor are newer than this review.** They were written on 23 December 2026 and have 5 tests each.
- **Anchor's reserve can run out.** If many people sell the same coin, its XLM ends and the price moves freely again. Nobody can take
  back what is left in it either.
- **`cash` can be abused.** The game no longer calls it, but the contract can't be changed. Someone who has won one battle can collect the daily limit without earning it, and repeat it with
  several accounts until the shared daily limit. The coins are worth nothing, but at that pace the pot would last at least 20 days in STAR
  and 10 in the others. When it runs out, prizes stop until someone sends more coins.
- **Profile is newer than this review** too. It has 3 tests and holds no money. Names aren't unique or moderated, so the game
  always shows the address next to them.
- **Market is newer than this review.** It was written on 26 December 2026 and has 27 tests, including random trades that check
  it always holds enough to pay, but it wasn't part of the line-by-line review above.
- **A late attack can cloud a result in Market.** If a planet changes hands right after the hour and nobody had called `observe`,
  the owner can't be proven and every share pays a third. The game calls `observe` after each conquest to prevent it.
- **Liquidity can lose money in Market.** It is the counterpart of whoever is right. The fee makes up for it only with enough trading.
- **Someone can buy and then conquer.** That is the game, but it means prices reflect who is willing to fight, not only opinions.
- **A pilot can lose on purpose** with an accomplice betting against them. The cap per side limits the damage but doesn't
  prevent it.
- **The rival is predictable.** With the seed, a program can look for a winning match before the 90 seconds end. A pilot
  can also discard a battle and ask for another seed. Real money would need randomness revealed after bets close.
- **One person can have several accounts** and pass a planet between sides to repeat the loot. Each round costs a full
  battle, and resources are worth nothing.
- **Vault's admin has to wait.** Until 23 December 2026 a stolen key could mint LMN, MTL and NRG without limit and sell them to
  Anchor's reserve. Now every change is announced and waits 24 hours, like in Galaxy ([upgrade](https://stellar.expert/explorer/testnet/tx/7356f9e312bcd320e42d5ae1f853e7c71bb7b1f4af9d807aa3fd6e7565b75d36)).
  That gives time to react, but a stolen key still has to be replaced within that day.
- **Conquest's admin has to wait too** ([upgrade](https://stellar.expert/explorer/testnet/tx/756868b3f51efe1761299df4b66938bcff52671a213278534bf50a5ce618174d)). It holds the season fund, 40 million STAR, and a stolen key could
  have taken it at once.
- **Armory keeps an admin without notice period**, and Conquest and Vault depend on one verifier key. They need a multisig before
  being used. The game doesn't call them.
- **The treasury and the admin are controlled by one key each.** They need several signers before handling real money.
- **A stolen session key** can play, resign or replace battles for up to 24 hours, which could lose an open duel. It can't
  move funds.
- **Everything on chain has a lifetime.** On testnet a new entry lasts 7 days and can be extended up to 180; temporary data lasts at least 1 hour. When it ends, contracts and balances are archived, not lost: the next call that needs them restores them and pays the rent. The game keeps planets for 90 days and an open battle for 2 hours. `node infra/keep-alive.mjs status` lists what is left for every contract, asset and balance; `renew` extends them. (Network values read on Dec 23, 2026.)
- **Testnet is wiped** two to four times a year, announced at least two weeks ahead. Stellar's docs list no more resets for 2026 and no 2027 dates yet. After a wipe, the contracts must be deployed again. Public RPC servers keep about 7 days of transactions; explorers keep the older ones.
- **Smart Account Kit**, the passkey client, hasn't completed a public audit.

## The website

Reviewed on 23 December 2026 with the Stellar security guide that Raven serves.

- **Only our own code runs.** A content security policy blocks injected scripts and any connection to a server the game doesn't use.
  We checked it on the production build: an injected script didn't run and a request to another site was refused.
- **Nobody can embed the game** in another page to trick a player into signing.
- **Text from outside is never treated as code:** pilot names, planets and error messages. We found no way to exploit it before,
  but some error messages weren't filtered.
- **What the browser keeps:** a 24-hour session key that can only call Galaxy, and a throwaway testnet account that pays fees. The
  wallet's own key is the passkey and never leaves the device.

## Checked, no problem found

- Missing or replaceable signatures, double claims, re-entrancy and payouts above the pot.
- Integer overflow: the build keeps overflow checks on, so it would revert instead of giving a wrong number.
- Forged planets, defenses or proofs, and battles sent before the time they last.
- Signatures reused in another contract or network: they include the contract's address.
- Someone initializing a contract first: settings are fixed in the constructor.
- Cost: the most expensive sample battle uses 167 of the 400 million instructions a transaction allows.

## Reproduce it

```bash
cd contracts
cargo test                                      # 104 tests
stellar contract build
cargo test -p galaxy -- --ignored --nocapture   # real cost of the longest battles
```

Found something? Open an issue in the repository.
