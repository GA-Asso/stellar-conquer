# Roadmap: from testnet to mainnet

[Español](HOJA-DE-RUTA.md) · [Threat model](THREAT-MODEL.md) · [Business model](../README.md#business-model)

A proposal, not a promise. We haven't applied to any fund, and nothing here is approved or financed. The numbers are the targets we would set for ourselves.

## What goes to mainnet and what doesn't

| Part | Plan | Why |
|---|---|---|
| Galaxy (battles and owners) and Profile | Mainnet first | They hold no money, and they are the heart of the game |
| Worlds that use Blend, Soroswap, Aquarius, DeFindex and Etherfuse | Mainnet, one at a time | The protocols are already there. Each needs its own limits and warnings |
| Prizes on a planet, paid by its project | Mainnet, with a simple prize contract | Today a project puts up a prize by opening a prediction market, which also asks for liquidity |
| Duel, Market and bets by agents | **Undecided.** They stay on testnet meanwhile | With real money they may need a gambling license in each country. We will decide with legal advice |
| Selling STAR | Not planned | It needs legal review, and the game works without it |

## Steps

| # | Deliverable | Finished when |
|---|---|---|
| 1 | **Prize contract.** A project deposits a prize; whoever conquers its planet and holds it at closing time collects. Without a winner it goes back | Tests published, address on testnet and one prize paid between accounts that aren't ours |
| 2 | **Test with people.** At least 20 players from outside the team | A public summary: how many finished the tutorial, conquered a planet and came back, and what failed |
| 3 | **Report for projects.** Visits and conquests on their planet | One project outside the team uses it with its own prize |
| 4 | **Security before mainnet.** Several signers for the Galaxy admin, a rival nobody can predict, a monitoring plan and an independent audit | The findings are published with their fixes |
| 5 | **Mainnet.** Galaxy, Profile and Prize, plus one DeFi world | Addresses, reproducible build and the first conquest by a player we don't know |

**How we would measure it:** conquests on-chain by accounts that aren't ours, and prizes paid. Both can be read from the contracts, without trusting our word.

## Against the Stellar Community Fund's criteria

Our reading of its [submission criteria](https://stellar.gitbook.io/scf-handbook/scf-awards/build-award/submission-criteria) and [official rules](https://stellar.gitbook.io/scf-handbook/scf-awards/official-rules-for-submissions) on 29 December 2026.

| It asks for | Where we are |
|---|---|
| A clear use of Stellar in the main feature | Ready: the contract decides every conquest. [Architecture](CONTRACTS.md) |
| Open-source contracts | Ready: MIT |
| Technical detail and complete architecture | Ready for what exists; the prize contract isn't designed yet |
| Use of existing building blocks | Ready on testnet: Blend, Soroswap, Aquarius, DeFindex, Reflector, CCTP and OpenZeppelin smart accounts |
| Threat model and monitoring plan | [Threat model](THREAT-MODEL.md) written; monitoring plan missing |
| Disclosure of AI use | Ready: [in the README](../README.md#built-before-and-during-the-hackathon) |
| Different from what is already funded | Partly. [Warmancer](https://lumenloop.com/projects/warmancer) is a strategy game and [Dogstar](https://lumenloop.com/projects/dogstar) teaches DeFi by playing. We join both ideas on a map of real projects, with results the contract checks |
| Traction or a validated need | **Missing.** Step 2 comes first for this reason |
| No gambling | **To be resolved:** Duel and Market are bets with test coins. We would ask the fund before applying |

With no traction yet, the realistic entry is an [Instaward](https://stellar.gitbook.io/scf-handbook/scf-awards/instawards): a small award for a 30-day scope, through a local ambassador chapter. Steps 1 and 2 are cut to that size.
