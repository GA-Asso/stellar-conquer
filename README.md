<div align="center">

**English** · [Español (full docs)](README.es.md)

<img src="docs/img/logo.png" width="200" alt="Stellar Conquer logo: a horned warrior helmet with a golden orbit around it">

# Stellar Conquer

**Pick a faction and conquer the Stellar ecosystem.**

A 3D universe where every planet is a real Stellar project. You conquer it in a 3 to 5 minute battle that a
Soroban contract replays, move by move, before changing its owner on a map shared by every player.

[**Play now**](https://stellar-conquer.vercel.app) · [**Quick tour**](https://stellar-conquer.vercel.app/?tour) · [**Watch the video**](https://youtu.be/_fFK3duVZ3A) · [How it works](#how-it-works) · [On Stellar](#on-stellar-at-a-glance) · [How to run](#how-to-run)

[![Tests](https://github.com/GA-Asso/stellar-conquer/actions/workflows/tests.yml/badge.svg)](https://github.com/GA-Asso/stellar-conquer/actions/workflows/tests.yml)

[![Stellar Conquer demo video](docs/img/video.jpg)](https://youtu.be/_fFK3duVZ3A)

*The demo, 2:13. Everything runs on Stellar testnet, with coins that have no value.*

![Landing page](docs/img/landing-en.jpg)

![Main menu](docs/img/menu-en.jpg)

</div>

## In one minute

| If you want to… | Go here |
|---|---|
| Play without a wallet | [Quick tour](https://stellar-conquer.vercel.app/?tour), five stops |
| See the idea at its best | [Blend's world](https://stellar-conquer.vercel.app/?mundo=blend): walk a lab where jars fill with real interest from a Blend testnet pool |
| Do it all on-chain | [Guided route](https://stellar-conquer.vercel.app/?ruta), about 15 minutes: wallet, prediction, conquest and payout |
| Check a verified win | [A planet conquered with a passkey wallet](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc) |
| Know what is real | [What is real and what is simulated](#what-is-real-and-what-is-simulated) · [Known limits](#known-limits) |
| Check every claim | [Evidence, question by question](docs/EVIDENCE.md), with what is still weak. One command runs the checks: `cd game && pnpm install && pnpm verify` |
| See who pays, and what comes next | [Business model](#business-model) · [Roadmap to mainnet](docs/ROADMAP.md) |
| Read the contracts | [Contract map by activity](docs/CONTRACT-MAP.md) · [Everything on Stellar](docs/ONCHAIN.md) · [Architecture and security review](docs/CONTRACTS.md) · [Threat model](docs/THREAT-MODEL.md) |
| Bet from a program or an AI agent | [Prediction markets for agents](docs/AGENT-API.md): `cd game && pnpm agent --open soroban-domains` |
| Know what we built in the hackathon | [Before and during](#built-before-and-during-the-hackathon) |

## On Stellar, at a glance

**10 contracts of our own · 8 tokens · 5 liquidity pools · bets in XLM and USDC · contracts of [8 other Stellar projects](#other-projects-contracts) · USDC from other networks.** All on testnet, with coins that have no value. Every row has a transaction you can open.

| In the game | On Stellar | Proof |
|---|---|---|
| **Conquer a planet** | The **Galaxy** contract replays the whole battle and only then changes the owner | [conquest](https://stellar.expert/explorer/testnet/tx/262b2bf135ba4dc0fc4ebe832446a318bbbae950ab5c5ac9ff29980cb0c1feab) |
| **Bet on a live battle** | **Duel** holds the stakes in XLM or USDC and pays whoever was right. No oracle: it asks Galaxy | [bet](https://stellar.expert/explorer/testnet/tx/b7ec6bd6876c9d267304d748ba7a8a025e09c4b0bf9daf6e02f7ea107abb1e47) · [payout](https://stellar.expert/explorer/testnet/tx/374ed3a23f0c69c1252b5a96cd5b06641caeff7a54a9efb610eb21b07e9d5eee) |
| **Trade a planet's future** | **Market**: a prediction market with order book and AMM in one contract, settled by Galaxy | [buy](https://stellar.expert/explorer/testnet/tx/bb6c305eb43cd4938c8ec63aa5d0cb2c24e8e62ef06fad3096504c69ec5fa845) · [payout](https://stellar.expert/explorer/testnet/tx/5d9f477932e49361f0fc4486ef5dbb2faa53edd37b6acba1d993ae05854131a8) |
| **Let an agent bet** | A paid service for programs: it charges with **x402** and returns an unsigned bet on Market, which the agent checks and signs. [How it works](docs/AGENT-API.md) | [payment](https://stellar.expert/explorer/testnet/tx/25202a0190fe2eeecced8dc2291db77fbc6c3816a31d4e3e4a8323812541eec7) · [bet](https://stellar.expert/explorer/testnet/tx/ae071d098a510bd415fbdd9010cdd8f55f7a6e9c1a139ceaa8bdca912e026702) |
| **Win coins** | **Rewards** pays each win once, only if Galaxy confirms it | [prize](https://stellar.expert/explorer/testnet/tx/6ac522e799b1d7de401fc2311f31736194a0c45f54a1f63ff00f71c9c3510642) |
| **Make your planets produce** | **Mine** mints four resources and burns them for robots and satellites | [mine](https://stellar.expert/explorer/testnet/tx/dd682b4478c6f259db5b499c811c47c1052458fb681aea345fb882536f67ed25) · [build](https://stellar.expert/explorer/testnet/tx/9fcd4de2b5e713f34ad3f29b50865e8cf8d6cd6c2ae3ef18b3e4747d7261d85e) |
| **Hold the game's tokens** | STAR, LMN, MTL, NRG and four resources are Stellar assets. STAR is fixed at 100 million; both issuer accounts are locked | [lock](https://stellar.expert/explorer/testnet/tx/9a4ff0dca96922dcfefb3851b55bb9421cf93208248090f6ca84abe736764ff7) |
| **Swap** | Five Soroswap pools opened by us; **Anchor** brings four of them back to their price | [swap](https://stellar.expert/explorer/testnet/tx/7dba41bb2758840bd0cc2b93b5525e53b5d9abc834f355bb17ac06ddd107170e) · [adjustment](https://stellar.expert/explorer/testnet/tx/d6f17eb61454405585d1e5e44fc7f82a8bcc4ea73568d7c42dd206b44b07462c) |
| **Use DeFi inside a world** | Real moves in Blend, Soroswap, Aquarius and DeFindex, Etherfuse's test bonds and Reflector's live prices. [Every contract](#other-projects-contracts) | [Blend loan](https://stellar.expert/explorer/testnet/tx/af0cb15d806e0daedfa72634688e5275c6b949c1395c6b324e8453972bb8ccd0) · [AQUA rewards](https://stellar.expert/explorer/testnet/tx/f8e40217b78db7e9a694cb96befc5c9fb5e3fe10d1c0f79c02e7d39ce84e8dd8) · [DeFindex deposit](https://stellar.expert/explorer/testnet/tx/4421ba48a041bad9c69a2a140821e08a70b97896474cfca6578bb16619056217) |
| **Bring USDC from another network** | Circle's CCTP. Real transfers from Arc, Base, Arbitrum, Polygon and OP; Ethereum and Avalanche, only simulated | [20 USDC from Arc](https://stellar.expert/explorer/testnet/tx/214f2a6790f7296042148ec600927681715aabe5d7c852bdda7045bcbaa86ac4) |
| **Play without a seed phrase** | A smart account opened with a passkey, and a 24-hour session that can only call Galaxy | [conquest with it](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc) |

Seven of the ten contracts run the game today. The other three (Conquest, Armory, Vault) are deployed and tested, but the game doesn't call them yet.
Every address: [Everything on Stellar](docs/ONCHAIN.md). Which contract each activity uses: [Contract map](docs/CONTRACT-MAP.md).

## How to run

**Nothing to install:** play the [live version](https://stellar-conquer.vercel.app), or take the [quick tour](https://stellar-conquer.vercel.app/?tour).

**Locally,** one command starts it. There are no environment variables, keys or accounts to set up:

```bash
cd game && pnpm install && pnpm dev   # then open http://localhost:5174
```

You need Node 22.12 or later and pnpm. Passkeys work on `localhost`, not on `127.0.0.1`.

### Check it yourself

| Question | Command | Time |
|---|---|---|
| Everything that needs no keys, at once | `cd game && pnpm verify` | under a minute, a few more the first time |
| Does it build and pass its tests? | `cd game && pnpm test && pnpm build` (259 tests) | under a minute |
| Do the contracts pass theirs? | `cd contracts && cargo test` (104 tests, needs Rust) | a few minutes the first time |
| Do the addresses exist, and do they point to each other? | `cd game && pnpm check:testnet` | seconds |
| Is the deployed code the one in this repository? | `cd game && pnpm check:testnet --build` (needs Rust 1.93.1 and Stellar CLI 30) | about a minute |
| Do bets really pay? | `cd game && pnpm e2e:duel`: two new testnet accounts bet against each other and the winner collects | 40 seconds |
| Does the contract reject a fake win? | `cd game && pnpm e2e:battle`: a new account claims a win without playing, is refused, plays the battle and conquers the planet | 3 to 5 minutes |

The last two create throwaway accounts with Friendbot and send real testnet transactions; no wallet needed. More detail for reviewers and coding agents: [AGENTS.md](AGENTS.md).

## What it looks like

![Your ship arriving at the station of Stellar's native DEX](docs/img/dex-station-en.jpg)

*Fly your ship to the DEX station and swap right there: the trade runs on Soroswap, on testnet.*

| | |
|---|---|
| ![Universe](docs/img/universe-en.jpg) **The universe.** Fly it yourself or press **Next target** and the ship goes alone: first to the eight giant worlds, then to the easiest planet to conquer. It slides into orbit without stopping. Planets orbit the center of their galaxy, each orbit with its own tilt, so you fly above, below and between them, and the autopilot curves around whatever is in the way by the shortest side; the ship travels with the one you visit. Every planet is a Stellar project; the halo shows who controls it. Scouts find targets and your squadrons launch when you attack. | ![Battle](docs/img/battle-en.jpg) **A battle for a planet.** The contract replays it before changing the owner. |
| ![Victory](docs/img/victory-en.jpg) **Win or lose, you see it.** The Core falls, your commander speaks and the camera circles the planet. To continue, you open the website of the project whose planet you conquered. | ![Replay](docs/img/replay-en.jpg) **No blank wait.** While Stellar verifies a win, you watch the same battle in fast forward. |
| ![Attack](docs/img/attack-en.jpg) **The attack.** While Stellar opens the battle, your mothership breaks the planet's shield. | ![Launch](docs/img/launch-en.jpg) **Launch.** A robot looks out at the worlds from the Observatory, walks down to the hangar and starts your ship from the cockpit. The camera stays behind the ship until you take the controls. You can skip it. Then press **E** for scouts: they scan the nearest planets you don't hold and report their owner, defense and reward. |
| ![Wallet](docs/img/wallet-en.jpg) **Your wallet.** One click creates it, funds it with test XLM and opens the day's session. No extension, no seed phrase. | ![Observatory](docs/img/observatory-en.jpg) **Observatory.** SCF funding, TVL and audits. |
| ![All-out war](docs/img/war-en.jpg) **All-out war.** Robots take a planet by orbiting it. Everything in production sits at the top left with its time bar; click to cancel. Double-click a building to select all of its type, marked in gold. A notice counts your idle drones; click it to select them. | ![Shipyard](docs/img/shipyard-en.jpg) **Shipyard (N).** Five more ships to buy with what you earn. Whatever you are doing, you can leave: battles and wars are saved in your browser and the menu lets you continue. |
| ![Coins](docs/img/coins-en.jpg) **Coins (M).** One row per coin: what your testnet wallet holds and what you earned by playing. | ![Orders](docs/img/orders-en.jpg) **Orders.** Stations pay above the usual price, always in STAR; you see the profit before accepting. |
| ![Cockpit](docs/img/cabin-en.jpg) **Three views (V).** Behind the ship, inside the cockpit or the whole map. The sight names the planet ahead; press **Go** and you fly there. | **Made to be easy.** The first flight teaches one move at a time. Two fingers on a trackpad look around, a stick and a **Go** button do it on a phone, and every menu option says what it is for. |
| ![DEX](docs/img/dex-en.jpg) **DEX (X).** One button on the map opens the [real markets](#a-real-dex), with their reserves, prices and a chart of the last 7 days. | ![Commander](docs/img/commander-en.jpg) **Your commander.** Each faction has its own entrance when you choose it. You can skip it. |
| ![Leaderboard](docs/img/leaderboard-en.jpg) **Leaderboard.** Wins the Galaxy contract verified and planets each player holds, read live from testnet. Several of the wallets are our own tests. | ![Profile](docs/img/profile-en.jpg) **Profile (P).** Your name, short bio, rank, planets, resources and items. Publish it with your fingerprint and everyone sees your name on the leaderboard. |

**Stations you can fly around.** The native DEX, the Raven Observatory, the trading port, the Armory market, the strongholds
of the Frontier and protocols like Blend each have their own structure. They are our own designs, not the projects' logos.

![Six stations: the native DEX, the Raven Observatory, the trading port, the Armory market, a Frontier stronghold and Blend](docs/img/stations.jpg)

**Missions: explore, conquer, win the war (J).** Twelve missions in three chapters. First, explore: the eight worlds you can walk
on are giant planets in their own colors, each with its logo on a colossal structure you can spot from the map. Then conquer: nine
missions and 36 real projects, with four planets, a question at each one and a battle in the same galaxy. Last, the five sectors of
All-out war. That's the suggested order, not a lock: start anywhere. Beams of light mark the stops and a card always shows the next one.
Each mission pays a badge and crafting resources, never STAR: your browser keeps the count and Stellar can't check it.

![The mission list, with its three chapters](docs/img/missions-en.jpg)

![Arriving at a giant world, with its logo on a colossal structure](docs/img/giants-en.jpg)

**Four eras you can see.** In All-out war, advancing rebuilds your whole base: copper and scaffolding in Genesis, white hulls and
beacons in Consensus, violet crystals in Soroban, ivory and gold in Galactic.

![The same base in the Genesis, Consensus, Soroban and Galactic eras](docs/img/eras.jpg)

**A Wonder for each faction.** It rises in stages: Zenit's Astrolabe, Magnar's Lance or Aurum's Temple. Keep it standing for 30
ledgers (2.5 minutes) and you win, so everyone sees its countdown at the top; tap it and the camera goes there.

![The three Wonders: Zenit's Astrolabe, Magnar's Lance and Aurum's Temple](docs/img/wonders.jpg)

**All-out war on a phone.** One finger moves the map, buttons under your thumb select the army, an area or the attack, and
buildings snap to the nearest free hexagon.

<img src="docs/img/war-phone-en.jpg" width="720" alt="All-out war on a phone: building, placing and commanding the army">

**Six battlefields.** Each battle picks one from its seed. Crystal planets give extra energy, fortresses have walls and
linked gates let a fleet cross the map in a second. The Galaxy contract replays the same six maps on Stellar
since 24 December 2026, after a public 24-hour notice ([upgrade](https://stellar.expert/explorer/testnet/tx/af6b9b2e0aa0cf48fc6133fad70d2df90e671c4f822724bf03989aa51dd677a1)).

![The six battle maps](docs/img/maps-en.jpg)

**Attack together, know the odds.** Drag across several of your planets and their fleets leave as one. Before you let go, a
label says whether you win and how many ships survive: it plays the fight ahead on a copy of the battle
([`outlook.ts`](game/src/conquest/outlook.ts)). Your own planets warn you when an incoming fleet will take them. Each battle
opens with a short flight from your Core to the enemy's, and the final blow plays in slow motion; you can skip the
flight, and neither runs with "reduce motion".

## Who it's for

- **Players** who want a free strategy game, without buying coins or installing an extension.
- **Stellar newcomers** who want to see what is being built. To win planets, they meet the projects behind them.
- **Ecosystem projects** that need people to find them. They can put up a prize on their own planet.

### If you don't usually play games

![What would you like to do?](docs/img/start-en.jpg)

- **A quick tour.** [Five stops](https://stellar-conquer.vercel.app/?tour), no wallet: fly to a real project, walk around Blend's world, open a verified win on
  Stellar, see the DEX and the planet markets. Take them in any order.
- **A starting point.** The first screen asks what you want to do: take the tour, learn to play, walk around a world, meet the projects or
  open a wallet. Tap the logo to come back to it.
- **Your commander can play for you.** In a planet battle, the **Zenit's help** button (or Magnar's, or Aurum's) gives the
  orders. You can keep giving yours or switch it off. The contract checks those moves like any other. It isn't available
  when there is a bet on the battle.
- **Money screens in plain words.** Each step says what is happening; fees, routes and markets are one tap away.

## Explore the whole ecosystem

The map is also a way to discover Stellar. It places **897 projects and 43 partners** in galaxies by type. Fly to any of
them, or press **/** to search, and its card shows what it does, its SCF funding, TVL, audits, code and website.

### Land and learn

Eight of the big projects have a world you can walk: **Blend, Soroswap, Aquarius, DeFindex, Reflector, Freighter (now Varial),
MoneyGram and Etherfuse**. Your dropship crosses the atmosphere, the ramp opens and your robots step out. Then
you are free to explore. Four towers tell the steps of how that project really works, and they only light up in the right
order. The floating golden crystals hold facts about the project from the Raven directory snapshot. A sign next to the landing
pad shows the project's official logo, unaltered, only to say whose world it is.

![Six of the eight worlds: Blend, Aquarius, Varial (formerly Freighter), Soroswap, Etherfuse and Reflector](docs/img/worlds.jpg)

| World | Real on testnet, from inside the world | Simulations and games |
|---|---|---|
| **Blend** | Deposit, borrow, repay and swap with Circle's test USDC, XLM, CETES or TESOURO | Isolated pools, auctions, time machine |
| **Soroswap** | Swap between four coins; pool reserves and routes read live | Tilting pool, all-or-nothing train |
| **Aquarius** | Swap, add liquidity, claim AQUA rewards and withdraw | Reward votes, ICE locking |
| **DeFindex** | Deposit in the XLM vault and withdraw | Strategies, shares, roles |
| **Reflector** | Prices and the last hour of the oracle, read live | Node vote, mirrors |
| **Varial** (formerly Freighter) | Create a real key pair and its account | Signature check, scams, recovery phrase |
| **MoneyGram** | A real XLM payment between two throwaway accounts; it doesn't go through MoneyGram | Cash counter, memos, exchange booths |
| **Etherfuse** | Swap XLM for test CETES or TESOURO | Bond garden, backing scale, gallery |

Every simulation says so on screen. Every real move that sends a transaction shows its link. What you can do in each world, one by one: **[The eight worlds](docs/WORLDS.md)**.

Open **Explore**, then **Land** and pick one of the eight, or go straight to one: [Blend](https://stellar-conquer.vercel.app/?mundo=blend).

### The Raven Observatory

At the center of the map stands the **Raven Observatory**, a giant dish that receives a signal from every galaxy. Tap its
sign, or press **O**, to see the full picture: funding by category, TVL, stablecoins, real-world assets,
audits, developer activity and hackathons. The data is a snapshot from Stellar Scout, the source Raven queries, taken on December 28, 2026. The map keeps the 897 projects
recorded in the contract; 110 of them have since left the directory and show their last known details.

## Why it needs Stellar

- **No referee.** The browser sends orders, not results. The **Galaxy** contract simulates the whole battle on-chain,
  including the rival, and only then changes the owner. Faking a win gets rejected.
- **No oracle.** The **Duel** contract lets players predict live battles. It asks Galaxy who won, because Galaxy
  already replayed the match.
- **A prediction market you can move by playing.** **Market** trades shares in which side will hold a planet, with an order
  book and an automated market maker in the same contract. Galaxy settles it from its own record: no oracle and no admin. And
  you can go and fight for the outcome you bought.
- **No extension, no seed phrase.** Each player gets an OpenZeppelin smart account controlled by a passkey. They sign
  once and play for 24 hours with a session key that can only call Galaxy.
- **Funding from other networks.** Players bring USDC from Polygon, Base and others with the wallet they already use.
  Circle's CCTP burns it there and mints native USDC in their Stellar wallet.
- **Planets that produce.** Each conquered planet yields a resource issued as a Stellar asset. Only a contract can mint it.
- **Real ecosystem data.** 878 conquerable planets with SCF funding, TVL and audits from Stellar Scout, the source
  behind Raven.

## What is new here

- **The contract referees a real-time battle.** Galaxy replays 3 to 5 minutes of orders, rival included, in one transaction. No zero-knowledge proof, no server and no trusted score.
- **You can play for the outcome you traded.** The market settles on who holds a planet, and anyone can go and take it.
- **A directory you play.** To conquer a planet you meet the project behind it, and in eight worlds you use the real protocol.

**What already exists.** We searched past Stellar hackathon projects with Raven on 28 December 2026. The closest were on-chain strategy games that prove moves with zero knowledge, like [HeistDuel](https://dorahacks.io/buidl/39901);
prediction markets on real-world events, like [KALE-ndar](https://dorahacks.io/buidl/32678); a visual map of the ecosystem, [Stellar Map](https://dorahacks.io/buidl/38216); and a space game that teaches how to write contracts, [Stellar Odyssey](https://dorahacks.io/buidl/25331).
In this same hackathon, [Run It Back](https://dorahacks.io/buidl/56492) and [Orbit Merge](https://dorahacks.io/buidl/54643) also replay a player's run in a contract, for platformer levels and a 2048 puzzle, and
[Stellar Conquest](https://dorahacks.io/buidl/56170), which has no relation to us, and [Crownward](https://dorahacks.io/buidl/57015) are territory games with their combat on-chain.
Outside hackathons, Stellar has already funded [Warmancer](https://lumenloop.com/projects/warmancer), a free strategy game, and [Dogstar](https://lumenloop.com/projects/dogstar), which teaches DeFi by playing.
So replaying a game in a contract isn't unique to us. What we didn't find elsewhere is the combination: a replayed real-time battle against a rival, a market settled by it, and a map of real projects whose protocols you can use. A search can miss things.

## What is real and what is simulated

| Part | Status |
|---|---|
| Planet conquest and shared map | **Real on testnet**: [Galaxy](https://stellar.expert/explorer/testnet/contract/CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y) |
| Leaderboard | **Real on testnet**: wins and planets read from Galaxy. It lists players who hold a planet now, plus you |
| Profile name and bio | Saved in your browser. **Real on testnet** if you choose to publish them: [`CDFRCGCZ…YLVP`](https://stellar.expert/explorer/testnet/contract/CDFRCGCZMWF3DD7BEPIAE6UXVDXLEHTRAB54RFEP2CC24Q2RTYJRYLVP) |
| Live duels (predictions between players) | **Real on testnet** with valueless test money: [`CAUKL27D…75MH`](https://stellar.expert/explorer/testnet/contract/CAUKL27DXQJZE2A5Y33TQTEDNBGDTKGLT27QFJGJOCCPU5HC77DO75MH) (XLM) and [`CATWSW7R…7B5Z`](https://stellar.expert/explorer/testnet/contract/CATWSW7RFMATBKDFTQNTZB2EEJU7YIDUVO7SK2WETNLIXNRNRY7F7B5Z) (USDC) |
| Planet market | **Real on testnet** with valueless test XLM: [`CDNDPDCG…JJQZ`](https://stellar.expert/explorer/testnet/contract/CDNDPDCG5D33CINCNE6ALTR6BJKUAGA6UQMKAZMXOGTE6PT6OVR6JJQZ) |
| Service for agents | **Real on testnet**: x402 payments and bets settle on Stellar. The agent we include is a demo, and the planet estimate is a simple formula. It runs on our server, which holds no keys |
| Player wallet | **Real on testnet**: passkey smart account, funded by Friendbot |
| Space resources, robots and satellites | **Real tokens on testnet**, minted by [`CB2JFFBU…TJE7`](https://stellar.expert/explorer/testnet/contract/CB2JFFBUZKTFZQGLWC3NSA46D3MVAGAUKF2TH3FBJM65CDFX3QHRTJE7). They belong to the game: they don't represent real lithium, satellites or robots, and nothing backs them |
| USDC from other networks | **Real on testnets** through Circle's CCTP. Full transfer tested from Arc; see [what was tested](#usdc-from-other-networks) |
| Network fees | On testnet, a disposable gas account created by the browser. Mainnet needs a relayer; it doesn't exist yet |
| Landing page journey and tutorial commanders | **Concept art**: images and clips generated with Kling AI. The screenshots and clips below the journey are real captures of the game; in the battle clips the fleets were placed on purpose for the shot |
| Commander voices and music | Generated with ElevenLabs, in English and Spanish. The speaker button mutes everything |
| Project data | **Real** snapshot from Stellar Scout |
| Walkable worlds | **They run in the browser**. The steps were written from each project's public documentation; the landscapes are invented. The STAR they pay goes to your in-game balance |
| Initial owner of each planet | Simulated distribution |
| DEX | **Real on testnet**: swaps on Soroswap, signed with the passkey. See [the markets](#a-real-dex) |
| Swap, deposit and loan in Blend's world | **Real on testnet**: in the Blend pool that takes Circle's USDC, signed with the passkey. Price drops and auctions in its world are simulated |
| Prizes for conquering | **Real on testnet**: 10 STAR, 20 LMN, 20 MTL and 10 NRG per win proven by Galaxy, paid by [`CAZFCGUV…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7) |
| Other earnings (stations, orders, All-out war) | **They stay in the game.** The browser counts them, so they can't be proven: they buy and craft items, but never reach your wallet. All-out war pays no STAR; it gives a rank, badges and crafting resources, all kept in your browser |
| Item shop, shipyard, orders, crafting, and the long All-out war mode | **They run in the browser**, items and ships included. When your in-game balance falls short, the rest is paid from your wallet with a real transaction. The Conquest, Armory and Vault contracts are deployed, but the game doesn't call them yet |

## Business model

**Who pays:** the projects on the map. They need developers and users to find them, and here a visit is part of the game.
**Who plays for free:** everyone. Playing never requires money.

| Income | Who pays | Status |
|---|---|---|
| **Sponsored planets.** A project puts up a prize on its own planet and players compete over it | Ecosystem projects | **The contract works on testnet**: anyone can open a market on their own planet with `open` in Market, putting up its liquidity. Selling campaigns, with a price and a report of visits, is the next step |
| **2% of the losing side** in duels and **1% of each trade** in planet markets | Players who bet | **Works on testnet**: the contracts send it to the treasury |
| **Paid answers for agents**: 0.01 USDC per analysis or prepared bet, with x402 | Whoever runs the agent | **Works on testnet**. No one outside the team has used it yet |
| **0.30% per swap** in the STAR, LMN, MTL and NRG pools | Players who swap | **Works on testnet**: the treasury provides nearly all of that liquidity, so it earns nearly all of the fee. The USDC pool isn't ours |
| **Cosmetics and season pass**, priced in USDC | Players | **Planned.** Today the shop charges STAR: half is burned, the rest refills the prize pot, and we keep nothing |

**What USDC is for.** It's how money comes in: a player brings it from another network, buys STAR from the shop with it, or bets it.
Cosmetics never change who wins a conquest.

Nothing here has earned real money: it all runs with test coins. Real bets would need a gambling license in each country, and selling
STAR would need legal review, so sponsored planets and cosmetics come first. What happens with bets on mainnet is still open: [roadmap](docs/ROADMAP.md).

## Tokenomics

Balances read from Stellar testnet on 23 December 2026. The game shows them live: open the DEX (X key) and choose **Supply and distribution**.

| Who holds it | STAR | LMN | MTL | NRG |
|---|---|---|---|---|
| Treasury (one team key) | 59,846,084 | 684,900 | 689,900 | 694,000 |
| Season fund (Conquest contract, not used by the game yet) | 40,000,040 | 0 | 0 | 0 |
| Prizes (Rewards contract) | 99,949 | 199,950 | 199,980 | 199,990 |
| Price reserve (Anchor contract) | 48,821 | 99,184 | 100,000 | 100,000 |
| Soroswap markets | 2,002 | 15,001 | 9,929 | 6,000 |
| Players and test wallets | about 3,010 | about 950 | about 210 | about 20 |
| **Exist today** | **99,999,909** | **999,980** | **1,000,020** | **1,000,010** |

**What each market holds:** 2,002 STAR and 2,006 XLM · 15,001 LMN and 1,500 XLM · 9,929 MTL and 1,511 XLM · 6,000 NRG and 1,500 XLM.
The USDC / XLM market already existed on Soroswap and isn't ours.

- **STAR has a fixed supply.** 100 million were created at the start, 60 for the treasury and 40 for the season fund. The issuer
  account is locked, so nobody can create more. It can only go down: half of every shop purchase paid from a wallet is burned.
- **LMN, MTL and NRG have no fixed maximum.** Only the Vault contract can create more, up to 50,000 of each a day. The game doesn't call it yet.
- **How coins reach players:** by winning (Rewards, at most 5,000 STAR and 20,000 of each other coin a day among everyone) or by buying them on the DEX.
- **How they leave:** the shop, the shipyard (five ships to buy with what you earn), crafting and orders. Half of the STAR is burned, the rest refills the prize pot.
- **Stable price.** The [Anchor contract](docs/CONTRACTS.md#anchor) brings each market back to its price when it drifts more than 2%:
  STAR 1, LMN 0.10, MTL 0.15 and NRG 0.25 XLM. The target is in XLM, not dollars, and lasts as long as its reserve.

**What is missing.** The project controls almost everything: there was no sale and no distribution to people. The treasury has one key
and no release schedule. Before real money it would need several signers and public rules for the team, the community and liquidity.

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
| Same integer-only simulation in TypeScript and Rust | Browser and contract reach the same result; both test suites compare the same 120 sample matches |
| The seed comes from the network | Nobody picks an easy map |
| 878-planet catalog as a Merkle root | The contract stores 32 bytes; each battle carries its planet's proof |
| One storage entry per planet | Players on different planets don't block each other |
| The session key never touches funds | Bets always ask for the passkey. A stolen session can play battles until it expires, nothing else |
| Duel has no admin | Nobody can upgrade it, pause it or withdraw the pot. It trusts Galaxy, which does have an admin: see the [security review](docs/CONTRACTS.md#security-review) |

### Live duels

![Live duels](docs/img/duels-en.jpg)

**Optional.** Nobody needs a wallet or money to play: every screen that asks for one can be skipped.

A pilot stakes test XLM or USDC on their own battle. For 90 seconds anyone can back them or bet against them. Those who are
right share the losing side minus a 2% fee; if nobody takes the other side, everyone is refunded.

### Planet market

![Planet market](docs/img/market-en.jpg)

Which side will hold this planet when time runs out? Each side has shares, and a share of the side that wins pays **1 XLM**. So
a price of 0.40 XLM means the market gives it a 40% chance. Buy low, sell whenever you like, or keep them until the end.

There is no scheduled battle: anyone can conquer the planet until the clock runs out, and only who holds it at that moment
counts. The screen says who holds it now, what happens if nobody attacks, and has a button to go and fight for it.

- **Order book and AMM together.** An order takes whichever is cheaper, step by step, from the players' orders or from the
  automated market maker. With a limit price, whatever isn't filled waits in the book.
- **There is always a price.** Whoever opens a market puts up its liquidity, from 10 XLM. Anyone can add more and earns 1% of
  what the AMM trades. Another 1% goes to the game treasury; leaving an order waiting is free.
- **It never owes more than it holds.** Every set of three shares is created by depositing exactly 1 XLM, and a set can always
  be turned back into 1 XLM.
- **You see the cost first.** The screen asks the contract for the exact result before you sign, and the trade is cancelled if
  the price moves beyond what you accepted.

A market lasts from 10 minutes to 23 hours, and trading stops when a fifth of the time is left. At the exact hour, the
**Market** contract reads the owner from Galaxy. If it can't prove who held the planet, or nobody did, each share pays a third
of an XLM instead of guessing. It has no oracle and no admin, and nobody can change it.

**Want to check it yourself?** [`/?ruta`](https://stellar-conquer.vercel.app/?ruta) is a guided route: create a wallet, make a prediction,
conquer the planet and collect. It takes about 15 minutes, because the shortest market lasts 10.

A real run with two of our test accounts, 26 December 2026: [open with 100 XLM](https://stellar.expert/explorer/testnet/tx/e04a4d40a87fa206a2c1dafc40e87d09b535aee83768c2360a87c44863c9cdf5), [buy from the AMM](https://stellar.expert/explorer/testnet/tx/bb6c305eb43cd4938c8ec63aa5d0cb2c24e8e62ef06fad3096504c69ec5fa845),
[leave a limit order](https://stellar.expert/explorer/testnet/tx/094c063ac09f21d6b93006b9c1754c2618ea5be11e860d75a3e4fbeba9e762b0), [sell into that order](https://stellar.expert/explorer/testnet/tx/30ee4fb3d554b6a0235461f6675130c142126e3614bb1469fd1986ee5c3bbce8), [cancel another](https://stellar.expert/explorer/testnet/tx/0429a62bd918723850e22cb07550fa85c785419ec519695c18c9535e014b52dc), [add](https://stellar.expert/explorer/testnet/tx/f08045eadca8fec97da8f027f2a79967c16d51929a9576f5f2f3642cc9863b22) and [withdraw](https://stellar.expert/explorer/testnet/tx/239a67cb0c651f3e3b5379cfe851972201ce0bd74aef94f0e00004f5c12ca72a) liquidity,
and collect at the end ([13.05 XLM](https://stellar.expert/explorer/testnet/tx/2b122d5a8af5330551516567d0276f97085f7a9922db47d4f2d1a9b288860911) and [103.58 XLM](https://stellar.expert/explorer/testnet/tx/5d9f477932e49361f0fc4486ef5dbb2faa53edd37b6acba1d993ae05854131a8)). Everything adds up: between both accounts, only the 0.22 XLM treasury fee is missing. Repeat it with `node scripts/e2e-market.mjs`.

### Where the money comes from

Always from players, never from the house, and nothing is minted to pay a bet. All of it is test money.

| Situation | Duel: a pilot bets on themselves | Planet market |
|---|---|---|
| Nobody bets the other way | Everything is refunded, win or lose, with no fee | You still trade against the AMM, at its price |
| You are right | Your stake back, plus a share of what the losing side put in | 1 XLM per share |
| You are wrong | Your stake goes to those who bet against you | Your shares pay nothing. You can sell them before trading closes |
| The result can't be proven | It can't happen: the pilot wins or doesn't | Every share pays a third of an XLM |
| Fee | 2% of the losing side, to the game treasury | 1% to the treasury, plus 1% to liquidity on what the AMM trades |

Whoever provides liquidity can lose part of it: when the market closes, the AMM is left holding more shares of the losing sides.

### Planets that produce

![My planets](docs/img/planets-en.jpg)

Each planet yields one of four resources: lithium, helium-3, titanium or ice. Conquering it pays 25 units at once and
10 more per hour, up to 24 hours of storage.

- **Building burns tokens.** A mining robot (20 units) doubles production. A satellite (40, plus 20 of another resource)
  triples storage.
- **What you build stays on the planet.** Whoever conquers it keeps the robot and the satellite, so developed planets are
  worth attacking.
- **Nobody can print them.** The **Mine** contract is the only minter, has no admin and can't be upgraded. The issuer
  account is locked. Ownership comes from Galaxy, so it is as safe as Galaxy is.
- **Extracting needs no signature.** Resources can only go to the planet's owner. [Example on testnet](https://stellar.expert/explorer/testnet/tx/1e960bec0132c66569aa6c0eed0e55ea9691dc08de8a2596d7c799f6b30c2055).

### A real DEX

Press **X** or the **DEX** button on the map. The game trades on [Soroswap](https://soroswap.finance), a third-party
exchange already running on Stellar testnet, from the player's passkey wallet. Prices and reserves are visible without a wallet.

1. The game reads the market reserves from the network and shows the route, the fee and the minimum the player will get.
2. The player signs once with their fingerprint. That signature covers this swap only; the 24-hour game session can't trade.
3. Soroswap's router moves both coins in one transaction. If the result would fall below the minimum, everything is
   cancelled and nothing moves.

| Market | Contract | Who provided the liquidity |
|---|---|---|
| USDC / XLM | [`CCBX3NZT…7RQS`](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS) | Already there, with Circle's test USDC |
| STAR / XLM | [`CALAQ5WT…M45S`](https://stellar.expert/explorer/testnet/contract/CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S) | The game treasury: 2,000 STAR and 2,000 XLM |
| STAR / USDC | [`CBXAM5NR…L77W`](https://stellar.expert/explorer/testnet/contract/CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W) | The game treasury: 4,078 STAR and 1,560 of Circle's test USDC, on 27 December |
| LMN / XLM | [`CAYGIJS6…O2B6`](https://stellar.expert/explorer/testnet/contract/CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6) | The game treasury: 15,000 LMN and 1,500 XLM |
| MTL / XLM | [`CDA44KJM…GKLY`](https://stellar.expert/explorer/testnet/contract/CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY) | The game treasury: 10,000 MTL and 1,500 XLM |
| NRG / XLM | [`CDJUBKLH…6VH5`](https://stellar.expert/explorer/testnet/contract/CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5) | The game treasury: 6,000 NRG and 1,500 XLM |

**The chart is real too.** It shows the price of each market, or the XLM it holds, from the `sync` and `swap` events that Soroswap leaves on the
network, with a link to each of the latest transactions. The public node keeps about 7 days, so that is all the history there is. On STAR,
LMN, MTL and NRG a dashed line marks the value the Anchor defends.

**Where the prices come from.** Each pool holds two coins and the price is one reserve divided by the other. The amounts in
the table set the first price of our five markets (1 STAR = 1 XLM, for example). Since then swaps move it, by the
usual x·y=k rule with a 0.30% fee, and the [Anchor contract](docs/CONTRACTS.md#anchor) brings it back when it drifts more than 2%. These are test coins: the prices say nothing about real value.

Only the DEX needs these pools. Bets don't: the winners are paid with what the losing side staked.

Coins without a direct market go through XLM in the same transaction. Tested with a passkey wallet:
[50 XLM for STAR](https://stellar.expert/explorer/testnet/tx/7dba41bb2758840bd0cc2b93b5525e53b5d9abc834f355bb17ac06ddd107170e) and [20 STAR for LMN, through XLM](https://stellar.expert/explorer/testnet/tx/2369bca02541b2a3bea3d24ab8a806fffa0c82cf07423cecc1ec99f8212eff08).

**What you can do with them.** The shop sells STAR for USDC in packs of 5, 10 and 25, at the market price. The shop, the orders and crafting accept the coins in your wallet: you confirm with your
passkey, half of the STAR is burned and the rest goes back to the prize pot. The All-out war has its own resources.

### Where prizes come from

The **Rewards** contract ([`CAZFCGUV…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7)) holds a pot of 100,000 STAR and 200,000 each of LMN, MTL and NRG, sent from the game
treasury. It has no admin and can't be upgraded: nobody, including us, can withdraw the pot or change the rules.

| Path | Is it proven? | Limits |
|---|---|---|
| `win` pays a conquest | **Yes.** It asks Galaxy, which replayed the battle. Each win is paid once and only to whoever won it | 5,000 STAR and 20,000 of each other coin a day, among all players |
| `cash` pays what the browser counted. **The game no longer uses it** | **No.** The contract can't know if you really won the All-out war | Needs one win in Galaxy. 50 STAR and 300 of each other coin per player and day, inside the limit above |
| `spend` charges a purchase | It moves your coins, with your signature | None |

Since 24 December 2026 the game only pays proven wins: conquering gives coins, All-out war gives progress. The contract can't be
changed, though, so `cash` still exists: someone who has won one battle could call it by hand and take the daily limit. On testnet we
accept that. Before real money, Rewards must be deployed again without `cash` and with a daily limit of wins per player.

### Who issues each coin

| Coin | Issued by | Contract (SAC) | Who can create more |
|---|---|---|---|
| XLM | Stellar | [`CDLZFC3S…CYSC`](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) | The network |
| USDC | Circle | [`CBIELTK6…DAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) | Circle, also through CCTP |
| STAR | The game | [`CAG6VJ3L…PY2N`](https://stellar.expert/explorer/testnet/contract/CAG6VJ3LZIPYEXYNGD5SYV3FPP4IHHU6HUWQTAYAFMVW7U7D7XWPPY2N) | Nobody: 100 million, issuer account locked |
| LMN | The game | [`CA6AOE5T…VDZQ`](https://stellar.expert/explorer/testnet/contract/CA6AOE5TKWSWNWCUNK2XFQHOX4QZQQVAVZAMPWNJCAJQ5H6V4OQJVDZQ) | Only the Vault contract |
| MTL | The game | [`CD2I5LNY…BGUF`](https://stellar.expert/explorer/testnet/contract/CD2I5LNYRKQDJZULV3RC2QBCBUPM7MRHC4APJ4CONUTXSNCAHDHTBGUF) | Only the Vault contract |
| NRG | The game | [`CCKZMTUK…YFXZ`](https://stellar.expert/explorer/testnet/contract/CCKZMTUKMHSM5PXFJWFEGZ7SNGYRVJRBACJVMFPJNJDPDUUZ6LSKYFXZ) | Only the Vault contract |
| Lithium | The game | [`CAFNH3HP…3RSG`](https://stellar.expert/explorer/testnet/contract/CAFNH3HPLRHON2B2LYK5OI4KR36Y7XQZRJOGJXWP32L7AWTVO5Y23RSG) | Only the Mine contract |
| Helium-3 | The game | [`CAG6UO4B…FMM3`](https://stellar.expert/explorer/testnet/contract/CAG6UO4BWLXPF6GGRPJS4CGYYRYOMUU6UFJXYGAIHPXGRQLX7NDOFMM3) | Only the Mine contract |
| Titanium | The game | [`CBWUFF7U…35XE`](https://stellar.expert/explorer/testnet/contract/CBWUFF7UUVBDMRMYSM5MTETL5LVOXWMZEHX4ZISZUVBC55SJKM7635XE) | Only the Mine contract |
| Ice | The game | [`CAI4XNFT…D5XR`](https://stellar.expert/explorer/testnet/contract/CAI4XNFTZTBF3MGO5HT3VRRAPHEMWIDK7WVE5SX3VPN5GRDPWWJKD5XR) | Only the Mine contract |

They are regular Stellar assets, visible in any wallet. Issuer accounts:
[STAR, LMN, MTL and NRG](https://stellar.expert/explorer/testnet/account/GDEGPHV32I4T7AYDL4SQPNJK2XELGPMTSZ7PXBMAXGIYE3WZTWG7I2CC) ·
[resources](https://stellar.expert/explorer/testnet/account/GATNCVKDGZBQRSHGNKKQFPULGTF6FJSCRRPBQSP2OEEDFYEQZ5OKCTOA). Both are locked. The in-game balances shown
as "simulated" are not these tokens.

### USDC from other networks

![Add USDC](docs/img/bridge-en.jpg)

**The problem.** A player with USDC on Polygon or Base can't use it on Stellar. The usual answer is a bridge that locks
the money on one side and hands out an IOU on the other; if the bridge is hacked, the IOU is worthless.

**What we use.** [CCTP](https://developers.circle.com/cctp), from Circle, the company that issues USDC. Nothing is locked:
the USDC is **destroyed** on the source network and the same amount, minus Circle's fee if there is one, is **created** on Stellar. What
arrives is Circle's own USDC, not a copy.

**What the player does**

1. Opens the wallet screen and chooses **Add USDC**. Without USDC elsewhere, one button swaps test XLM for it instead.
2. Picks a network (Polygon Amoy, Base, Ethereum, Arbitrum or OP Sepolia, Avalanche Fuji or Arc).
3. Chooses how to send it:
   - **Connecting a wallet.** Types an amount and confirms twice in MetaMask, Rabby or any EIP-6963 wallet.
   - **To an address, connecting nothing.** The player's fingerprint opens a deposit address, with its QR code. When the USDC
     arrives, the game burns it by itself and takes the network fee out of that same USDC. Works on Polygon Amoy, Base,
     Arbitrum and OP Sepolia, and Arc.
4. Waits for Circle to confirm it. The USDC shows up in the Stellar wallet, with no signature there, ready to bet on a duel
   or to swap on the DEX.

**Try it with free test USDC (about 3 minutes)**

1. In the game: **Create wallet**, then **Add USDC** and **Send it to an address**. Arc is already selected. Press **Create my address**.
2. Press **Copy my address and open Circle**. On the [official Circle faucet](https://faucet.circle.com) choose **Arc Testnet**, paste the
   address and press **Send 20 USDC** (once every 2 hours per network).
3. Go back to the game. When the USDC arrives it is burned on Arc and minted on Stellar, with a link to the transaction.

Connecting a wallet instead? The same faucet covers the seven networks. On all of them but Arc you also need the network's own coin for the fee:

| Network | Coin for the fee |
|---|---|
| Arc Testnet | None: it is paid in USDC |
| Polygon Amoy | POL, [Polygon faucet](https://faucet.polygon.technology) |
| Base Sepolia | ETH, [Coinbase faucet](https://portal.cdp.coinbase.com/products/faucet) (needs an account) |
| Ethereum Sepolia | ETH, [Google Cloud faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia) |
| Arbitrum Sepolia | ETH, [Alchemy faucet](https://www.alchemy.com/faucets/arbitrum-sepolia) |
| OP Sepolia | ETH, [Optimism faucet](https://console.optimism.io/faucet) |
| Avalanche Fuji | AVAX, [Avalanche faucet](https://build.avax.network/console/primary-network/faucet) |

**What happens underneath**

```mermaid
sequenceDiagram
  actor P as Player
  participant E as Source network
  participant I as Circle
  participant F as CctpForwarder on Stellar
  participant W as Passkey wallet
  P->>E: 1. Approve and burn USDC
  E-->>I: 2. Circle sees the burn
  I-->>P: 3. Signed attestation
  P->>F: 4. mint_and_forward (no signature needed)
  F->>W: 5. Native USDC
```

- **Why there is a forwarder.** A CCTP message has 32 bytes for the recipient, and that can't tell a Stellar account from
  a contract. So the USDC is minted to Circle's `CctpForwarder` and the real recipient travels as text next to it. The
  forwarder mints and delivers in the same transaction.
- **Who can touch the money.** Nobody but the recipient written in the burn. Our code only carries Circle's signed
  message; anyone could carry it and the USDC would land in the same wallet.
- **It survives closing the page.** The burn is saved in the browser and finishes on the next visit.
- **Guarded against losing funds.** A badly encoded recipient can't be fixed later, so tests compare every call with the
  output of Foundry's `cast` and the forwarder address with Circle's.
- **The key of the deposit address isn't stored anywhere.** It is derived from the player's passkey (WebAuthn PRF) and stays
  in memory only while the window is open. The browser keeps just the address, which is public. The same passkey opens it again,
  also on another device. A passkey without PRF can't create one, and the game says so.
- **The fee is paid in USDC.** On Arc, USDC is the network's coin. On the others, approval and burn go in one ERC-4337 operation
  (EIP-7702 account) and [Circle Paymaster](https://developers.circle.com/paymaster) charges the USDC. Pimlico's public
  bundler carries it, limited to about 20 requests a minute: enough for a testnet, not for production.
- **What was tested.** With real testnet transfers and a simulated passkey, sending 1 USDC: 0.98 arrived from Base, 0.94 from
  Arbitrum, 0.90 from Polygon and 0.99 or more from OP. From Arc, 0.03 of 0.05. It isn't offered on Avalanche Fuji, which has
  no EIP-7702 yet, or on Ethereum Sepolia, where the bundler dropped our operations. There the player connects a wallet.
- **USDC only.** CCTP doesn't move USDT.

| Circle contract on Stellar testnet | Address |
|---|---|
| `CctpForwarder` | [`CA66Q2WF…4VSZ`](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ) |
| `MessageTransmitter` | [`CBJ6MTCK…VVJY`](https://stellar.expert/explorer/testnet/contract/CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY) |
| USDC | [`CBIELTK6…DAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) |

**What was tested.** A complete transfer of 20 USDC from Arc Testnet, closing the page halfway:
[burn](https://explorer.testnet.arc.io/tx/0xcff96309098d2c0e86e1a36138cb57996daeed804bc5478716d94528e7a24d19) and [mint on Stellar](https://stellar.expert/explorer/testnet/tx/214f2a6790f7296042148ec600927681715aabe5d7c852bdda7045bcbaa86ac4). With a connected wallet, the other
six networks were checked only in a simulation against Circle's real contracts. By deposit address, real transfers also arrived from Base, Arbitrum, Polygon and OP.

**Mainnet.** Circle [lists the same contracts on Stellar mainnet](https://developers.circle.com/cctp/references/stellar-contracts).
The game stays on testnet: moving real money first needs an independent audit and a relayer to pay fees.

## Contracts on testnet

**10 contracts of our own (plus one retired), 8 tokens, 5 markets, USDC from 7 networks and a passkey wallet.** The full list, with the transaction that
created each piece and the steps to deploy it again: **[Everything we put on Stellar](docs/ONCHAIN.md)**.

Which contract each part of the game uses, with example transactions and what is simulated: **[Contract map by activity](docs/CONTRACT-MAP.md)**.

How each one works, how they fit together and what our review found: **[Contracts: architecture and security review](docs/CONTRACTS.md)**.

| Contract | Purpose | Address |
|---|---|---|
| **Galaxy** | Shared map: opens battles, replays them, changes planet owners | [`CBSMPIM3…SK4Y`](https://stellar.expert/explorer/testnet/contract/CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y) |
| **Duel** | Predictions on live battles, settled by Galaxy. One instance per currency | XLM [`CAUKL27D…75MH`](https://stellar.expert/explorer/testnet/contract/CAUKL27DXQJZE2A5Y33TQTEDNBGDTKGLT27QFJGJOCCPU5HC77DO75MH)<br>USDC [`CATWSW7R…7B5Z`](https://stellar.expert/explorer/testnet/contract/CATWSW7RFMATBKDFTQNTZB2EEJU7YIDUVO7SK2WETNLIXNRNRY7F7B5Z) |
| **Market** | Shares in which side will hold a planet, with order book and AMM; settled by Galaxy | [`CDNDPDCG…JJQZ`](https://stellar.expert/explorer/testnet/contract/CDNDPDCG5D33CINCNE6ALTR6BJKUAGA6UQMKAZMXOGTE6PT6OVR6JJQZ) |
| **Mine** | Resources produced by conquered planets, robots and satellites | [`CB2JFFBU…TJE7`](https://stellar.expert/explorer/testnet/contract/CB2JFFBUZKTFZQGLWC3NSA46D3MVAGAUKF2TH3FBJM65CDFX3QHRTJE7) |
| **Rewards** | Pays prizes to the player's wallet and charges purchases. No admin | [`CAZFCGUV…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7) |
| **Profile** | Name and short bio each player chooses to publish | [`CDFRCGCZ…YLVP`](https://stellar.expert/explorer/testnet/contract/CDFRCGCZMWF3DD7BEPIAE6UXVDXLEHTRAB54RFEP2CC24Q2RTYJRYLVP) |
| **Anchor** | Brings the four game coins back to their price with its own reserve. No admin | [`CCPHHNU3…TP36`](https://stellar.expert/explorer/testnet/contract/CCPHHNU3GZGMZYWGORTFD65EYLKSHRANBBJS6YW7PMMP4DFCOJ4OTP36) |
| **Conquest** | Verifiable results, disputes and STAR rewards | [`CDLYRDS5…MH4F`](https://stellar.expert/explorer/testnet/contract/CDLYRDS54S4JORCXDG2WEI4WQM2UHJNTWNPAWRWRM7OOYKNOH3UOMH4F) |
| **Armory** | Items, shop and player market | [`CBTEP7D3…3SVD`](https://stellar.expert/explorer/testnet/contract/CBTEP7D3PBXYIU5NR5MVWZ5QYYMWWJVN2CY4JPZNTS5Q4YIKNAOD3SVD) |
| **Vault** | Match sessions and resource settlement | [`CDXT746J…WOR`](https://stellar.expert/explorer/testnet/contract/CDXT746JJMMTC2ILHGC7WB2QZLXPW7FUABWCUQOF665KW7BRRMWHPWOR) |

### Liquidity pools

The [real DEX](#a-real-dex) uses these Soroswap pools on testnet. The game treasury opened five of them:

| Pool | Address | Opened by us |
|---|---|---|
| USDC / XLM | [`CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS`](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS) | No, it already existed |
| STAR / XLM | [`CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S`](https://stellar.expert/explorer/testnet/contract/CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S) | Yes, 23 December 2026 |
| STAR / USDC | [`CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W`](https://stellar.expert/explorer/testnet/contract/CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W) | Yes, 27 December 2026 |
| LMN / XLM | [`CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6`](https://stellar.expert/explorer/testnet/contract/CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6) | Yes, 23 December 2026 |
| MTL / XLM | [`CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY`](https://stellar.expert/explorer/testnet/contract/CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY) | Yes, 23 December 2026 |
| NRG / XLM | [`CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5`](https://stellar.expert/explorer/testnet/contract/CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5) | Yes, 23 December 2026 |

### Other projects' contracts

The game calls the contracts of **eight Stellar projects** directly. None of these is ours: they already ran on testnet, and `pnpm check:testnet` confirms that they are still there.

| Project | Contracts on testnet | What we use it for | Functions | Proof |
|---|---|---|---|---|
| **Soroswap** | Router [`CCJUD55A…7BRD`](https://stellar.expert/explorer/testnet/contract/CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD)<br>USDC / XLM [`CCBX3NZT…7RQS`](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS) | Every swap in the DEX and in the Soroswap, Blend and Etherfuse worlds | `swap_exact_tokens_for_tokens` · `get_reserves` | [swap](https://stellar.expert/explorer/testnet/tx/7dba41bb2758840bd0cc2b93b5525e53b5d9abc834f355bb17ac06ddd107170e) |
| **Blend** | Pool [`CAPBMXIQ…5PRW`](https://stellar.expert/explorer/testnet/contract/CAPBMXIQTICKWFPWFDJWMAKBXBPJZUKLNONQH3MLPLLBKQ643CYN5PRW)<br>Price oracle [`CCBTMXJW…4QLE`](https://stellar.expert/explorer/testnet/contract/CCBTMXJW4BCEX2YCCOHQ5RX2C5CS6U4FZAYXFAL7LCB7GSAIHYVW4QLE) | Lend, borrow and repay XLM, USDC, CETES and TESOURO | `submit` · `get_reserve` · `get_positions` · `lastprice` | [deposit](https://stellar.expert/explorer/testnet/tx/f30bcbdc4343d36a830bdc5756f37b3f2157ed901373646bca6efc10b6fdf48d) · [loan](https://stellar.expert/explorer/testnet/tx/af0cb15d806e0daedfa72634688e5275c6b949c1395c6b324e8453972bb8ccd0) · [repayment](https://stellar.expert/explorer/testnet/tx/d88ead68a70711f6b1aae87d380caac6967372bbcd8df7bc7d788ec79fb9a21c) |
| **Etherfuse** | CETES [`CC72F57Y…YHIC`](https://stellar.expert/explorer/testnet/contract/CC72F57YTPX76HAA64JQOEGHQAPSADQWSY5DWVBR66JINPFDLNCQYHIC)<br>TESOURO [`CCKA3OUW…WBEE`](https://stellar.expert/explorer/testnet/contract/CCKA3OUWLZPX3YT335UNHIFMKSYA37M66VKGD5XZOX4BA4IKTYP4WBEE)<br>CETES / USDC [`CD2TAYCQ…76H2`](https://stellar.expert/explorer/testnet/contract/CD2TAYCQZEY7U5CTUOV5QSGWHJNN4ZRPRUSMN2KRM2ZE6ZGX5TNU76H2)<br>TESOURO / USDC [`CCUYVUS4…7WUH`](https://stellar.expert/explorer/testnet/contract/CCUYVUS4S3HTQ55GRA2NWXQTXWDXWSNVG2LEXQN5EIYJ3WIZAJTF7WUH) | Test versions of the Mexican and Brazilian tokenized bonds: bought in its world, lent in Blend. The two pools are on Soroswap | Through the Soroswap router | [XLM to CETES](https://stellar.expert/explorer/testnet/tx/5572eb710b488a9026de0d480259492c87b42915b130fc91121cce41477d5aa0) |
| **Aquarius** | XLM / AQUA [`CCSXYUVL…VCRC`](https://stellar.expert/explorer/testnet/contract/CCSXYUVLYALKJGIIYMGYLZI447VS6TDWFTVDL43B4IKK2WERHLWUVCRC)<br>AQUA [`CDNVQW44…RRUE`](https://stellar.expert/explorer/testnet/contract/CDNVQW44C3HALYNVQ4SOBXY5EWYTGVYXX6JPESOLQDABJI5FC5LTRRUE) | Provide liquidity in its world and collect AQUA rewards | `swap` · `deposit` · `claim` · `withdraw` | [deposit](https://stellar.expert/explorer/testnet/tx/d7b71122446e2d22bb48841fac797848091de62b81ae7ba9904f0fa85afeab8a) · [rewards](https://stellar.expert/explorer/testnet/tx/f8e40217b78db7e9a694cb96befc5c9fb5e3fe10d1c0f79c02e7d39ce84e8dd8) |
| **DeFindex** | XLM vault [`CCLV4H7W…FSF6`](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6) | Save in the vault of its world | `deposit` · `withdraw` | [deposit](https://stellar.expert/explorer/testnet/tx/4421ba48a041bad9c69a2a140821e08a70b97896474cfca6578bb16619056217) · [withdrawal](https://stellar.expert/explorer/testnet/tx/8a229bcabf142610f60c8840409d3fb1a5aadbca28f617d1ddd9212f371710b0) |
| **Reflector** | Price oracle [`CCYOZJCO…RN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) | Live prices and the last hour's history in its world | `lastprice` · `prices` | Read only: it sends no transaction |
| **Circle** | USDC [`CBIELTK6…DAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA)<br>CCTP forwarder [`CA66Q2WF…4VSZ`](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ)<br>CCTP transmitter [`CBJ6MTCK…VVJY`](https://stellar.expert/explorer/testnet/contract/CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY) | Bring USDC from other networks; bets, swaps and loans in USDC | `mint_and_forward` · `is_nonce_used` | [20 USDC from Arc](https://stellar.expert/explorer/testnet/tx/214f2a6790f7296042148ec600927681715aabe5d7c852bdda7045bcbaa86ac4) |
| **OpenZeppelin** | Passkey verifier [`CC7EKIHQ…OM3F`](https://stellar.expert/explorer/testnet/contract/CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F)<br>Session verifier [`CAAVTMCB…HKN4`](https://stellar.expert/explorer/testnet/contract/CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4)<br>Account code `c514d35e…` | Each player's smart account, opened with Smart Account Kit | They check the signature of every move | [conquest with a passkey](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc) |

Six of the eight worlds you can walk use their project's contracts: Soroswap, Blend, Etherfuse, Aquarius, DeFindex and Reflector. The other two don't: in **Varial's** you create a real test account and sign in the browser, and in **MoneyGram's** you send a real XLM payment between two test accounts, without going through MoneyGram. [What is real in each world](docs/WORLDS.md).

**Beyond contracts,** we also use the Stellar Scout directory served by Raven (the 878 planets), [x402](https://stellar.expert/explorer/testnet/tx/25202a0190fe2eeecced8dc2291db77fbc6c3816a31d4e3e4a8323812541eec7) payments through x402.org, Circle's API that confirms each USDC transfer, its Paymaster to pay the fee in USDC, and Friendbot for test XLM.

### Resources and main functions

Resource assets: [LITHIUM](https://stellar.expert/explorer/testnet/contract/CAFNH3HPLRHON2B2LYK5OI4KR36Y7XQZRJOGJXWP32L7AWTVO5Y23RSG) · [HELIUM3](https://stellar.expert/explorer/testnet/contract/CAG6UO4BWLXPF6GGRPJS4CGYYRYOMUU6UFJXYGAIHPXGRQLX7NDOFMM3) · [TITANIUM](https://stellar.expert/explorer/testnet/contract/CBWUFF7UUVBDMRMYSM5MTETL5LVOXWMZEHX4ZISZUVBC55SJKM7635XE) · [ICE](https://stellar.expert/explorer/testnet/contract/CAI4XNFTZTBF3MGO5HT3VRRAPHEMWIDK7WVE5SX3VPN5GRDPWWJKD5XR). Issuer: [`GATNCVKD…CTOA`](https://stellar.expert/explorer/testnet/account/GATNCVKDGZBQRSHGNKKQFPULGTF6FJSCRRPBQSP2OEEDFYEQZ5OKCTOA), locked.

| Contract | Main functions |
|---|---|
| Galaxy | `start` opens a battle, `conquer` replays it, `outcome` tells other contracts who won, `resign` gives up |
| Duel | `open` bets on yourself and starts the battle, `bet` takes a side for 90 seconds, `claim` pays |
| Market | `open` starts a market with its liquidity, `trade` buys or sells against the book and the AMM, `cancel` removes an order, `provide` and `withdraw` move liquidity, `claim` settles and pays |
| Mine | `mine` mints what a planet produced for its owner, `build` burns resources for a robot or satellite, `yields` reads production |
| Rewards | `win` pays a win proven by Galaxy, `cash` pays other earnings up to a daily limit (the game doesn't use it), `spend` charges a purchase and burns half the STAR, `left` reads what you can still collect today |
| Profile | `set` publishes or changes your own profile, `clear` removes it, `get` reads one |
| Anchor | `settle` brings a market back to its price, `market` reads the target |

Example: [a planet conquered with a passkey wallet and its session key](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc).

## Known limits

- The contract proves that the orders win, not that a human gave them. A bot could search for a winning match.
- A pilot can lose on purpose with an accomplice betting against them. Duel limits it (each side accepts at most what
  the pilot staked) but can't prevent it. In the planet market, a strong player can bet and then take the planet; that is
  part of the game, and it also means the odds aren't neutral. Real money would need a solution to this and a review of gambling law.
- Names on the leaderboard aren't unique or moderated: the address next to each one is what identifies a player. Published
  profiles can be removed, but the history of a public network can't.
- The shared map is young: most planets conquered so far come from our own test wallets.
- Testnet storage fees rise when the network fills up. On 22 December 2026 uploading a small contract cost about 1,400
  test XLM. Players don't notice: the browser's gas account pays and is replaced when it runs low.
- The service for agents depends on the public x402.org facilitator to charge, and its request limits belong to each copy of the server. [What remains](docs/AGENT-API.md#what-remains).
- None of our contracts has had an independent audit. We did [our own review](docs/CONTRACTS.md#security-review), with its findings and
  the risks that remain. Smart Account Kit, the passkey client, hasn't completed a public audit either.

### Controls

The game is in English and Spanish; the switch is in the menu and in Help.

| Controls | |
|---|---|
| Fly | Click a planet, or pilot the ship: **W** forward · **A** **D** turn · two fingers on the trackpad, or drag with the mouse, to look and aim · **Space** up, **C** down · pinch or wheel to zoom · **Shift** turbo · **F** (or the **Go** button) fly to what you aim at · **V** ship, cockpit or map. The first flight teaches this one step at a time; **Help** repeats it. On a phone: stick, drag to look, and tap a planet |
| Gates | Click the ring at the entrance of a galaxy to jump to another one. It shows how many planets are still free in each |
| On a phone | Rest your thumb on the stick and the ship moves on its own: slide it left or right to turn, up or down to climb or dive. Drag the screen to look around. Pinch to zoom. In All-out war, tap a unit and then its destination; one finger moves the map, **Area** draws a box to select |
| Coins | **X** DEX · **M** balances and crafting |
| Panels | **N** Shipyard · **J** Missions · **O** Observatory · **I** Inventory · **H** Help · **/** search |
| Battle | Drag from your planets to a target |
| Worlds | WASD to walk · **Space** to fly · drag to look · **E** to use what is in front of you. The first landing teaches the controls. On a phone, stick and fly button |

## Code map

```
game/src/landing/   landing page: scroll-driven film and screenshots; the 3D game only downloads on Play
game/src/world/     universe, planets, HUD and panels (wallet, duels, resources, bridge, profile)
game/src/ui/guide.ts spoken tutorial: your side's commander teaches each mode the first time you play it
game/src/conquest/  quick battle: deterministic simulation, rival and screen
game/src/surface/   walkable worlds: landscape, robots, landing and what each project teaches
game/src/sim/       All-out war simulation and saved games
game/src/render/    procedural 3D models with Three.js; matter.ts gives every material noise, relief, occlusion and rim light, mist.ts adds volumetric fog lit by every shot, plus sunset haze and light shafts in the worlds you walk
game/src/chain/     passkey wallet, session key, contract clients and CCTP
game/src/i18n/      English and Spanish
game/server/       service for agents: order checks, x402 payments and unsigned transactions
contracts/          Soroban contracts in Rust: galaxy, duel, market, mine, profile, rewards, anchor, conquest, armory, vault
infra/              deployment scripts
```

## Built before and during the hackathon

- **Before (25 to 28 November 2026):** the 3D universe, the long strategy mode, and the Conquest, Armory and Vault contracts.
- **During Stellar Hacks: Full Orbit (from 14 December 2026):** the quick conquest battle, the Galaxy contract and its
  on-chain replay, the shared map, passkey wallets and sessions, the Duel, Mine, Market, Profile, Rewards and Anchor contracts, the 24-hour notice for admin changes, USDC through CCTP, the new graphics and menu, and
  the English version. The commit history shows each step.
- **AI tools:** we wrote the code with help from Claude. Landing art comes from Kling AI; voices and music, from ElevenLabs.

## Team

Built by [MarxMad](https://github.com/MarxMad), who also runs [GA-Asso](https://github.com/GA-Asso), the account that hosts this
repository.

## License

[MIT](LICENSE) for the code. The [media files](MEDIA-LICENSE.md) (music, voices, videos and images) aren't covered by it. Project names
and logos belong to their owners; appearing on the map doesn't mean they are affiliated with us or endorse the game.
