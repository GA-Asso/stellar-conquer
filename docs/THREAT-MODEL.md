# Threat model

[Español](MODELO-DE-AMENAZAS.md) · [Architecture and our own review](CONTRACTS.md) · [Security policy](../SECURITY.md)

It follows the STRIDE questions that [Stellar's security guide](https://developers.stellar.org/docs/build/security-docs/threat-modeling) recommends. Written by the team with help from Claude, an AI model, on 29 December 2026. It isn't an audit.

## What we are protecting

| What | Where it lives | Who can move it |
|---|---|---|
| Who owns each planet | Galaxy | Only a win that Galaxy replays |
| Stakes, shares and liquidity | Duel and Market | Their rules. No admin, not upgradeable |
| Prize pot and price reserve | Rewards and Anchor | Their rules. No admin, not upgradeable |
| The player's money | Their smart account | Their passkey |

```mermaid
flowchart LR
  subgraph untrusted[We don't trust]
    P[Player's browser] --- A[Agent] --- W[Our website and server]
  end
  subgraph trusted[Decides on Stellar]
    G[Galaxy: replays] --> D[Duel · Market · Mine · Rewards]
  end
  untrusted -->|orders, signatures| trusted
  K([Admin key, 24 h notice]) --> G
```

The browser, the agents and our own server are on the untrusted side: none of them can decide a winner.

## Threats

Severity assumes real money. On testnet the coins are worth nothing.

| ID | Threat | Severity | What stops it | Test or proof | What remains |
|---|---|---|---|---|---|
| Spoof.1 | Playing or betting in someone else's name | High | Every action asks for the owner's signature | `betting_needs_the_bettors_signature`, `moving_money_needs_its_owner`, `nobody_writes_for_someone_else` | Names on the leaderboard aren't unique: the address identifies the player |
| Spoof.2 | A stolen 24-hour session key | Medium | It can only call Galaxy and expires on its own | The rule in [`wallet.ts`](../game/src/chain/wallet.ts); expiry in [`session.test.ts`](../game/test/session.test.ts) | It could lose or resign an open battle, and with it a duel |
| Tamper.1 | Claiming a win that didn't happen | Critical | Galaxy replays the orders from its own seed and catalog | `rejects_what_did_not_happen`, `the_catalog_cannot_be_faked`, `hostile_orders_never_break_the_replay` | It proves that the orders win, not that a person gave them |
| Tamper.2 | The browser and the contract disagree | High | 120 sample battles, replayed on both sides | `same_result_as_the_game` | A rule changed on one side only: the test fails |
| Tamper.3 | Searching for a winning match with the seed | High | A battle can't be sent before the time it lasts; bets close at 90 seconds | `rejects_what_did_not_happen`, `rules_of_the_bets` | **Open:** the rival is predictable. Real money needs randomness revealed after bets close |
| Tamper.4 | Moving a pool's price to profit from Anchor | Medium | The cost of moving the price is higher than what Anchor returns | `pushing_the_price_to_profit_from_it_loses_money` | The reserve can run out |
| Repud.1 | Denying a conquest, bet or payout | Low | Each one is a public transaction | [Examples](ONCHAIN.md) | Public servers keep about 7 days; explorers keep the rest |
| Info.1 | Linking a player to their moves | Low | We ask for no email or name | [Security policy](../SECURITY.md) | Everything on a public network can be seen by anyone |
| Deny.1 | Freezing a payout | High | A failed fee payment doesn't stop anyone from collecting | `a_broken_treasury_does_not_freeze_the_pot`, `a_broken_treasury_does_not_freeze_the_market` | If the asset itself stops working, the contract can't pay |
| Deny.2 | A battle or market too large for a transaction | Medium | Limits on orders, checked at the worst case | `the_longest_match_fits_in_a_transaction`, `the_worst_trade_fits_in_a_transaction` | Network limits can change |
| Deny.3 | Emptying the prize pot | Medium | Daily limits, and each win pays once | `nobody_can_drain_the_pot_in_a_day`, `a_victory_pays_once_and_without_a_signature` | `cash` trusts the browser up to its limit. The game doesn't call it, but the contract still has it |
| Deny.4 | A Stellar server goes down | Low | The game also asks a second one | [`sturdy.test.ts`](../game/test/sturdy.test.ts) | Both could fail |
| Elev.1 | A stolen admin key changes Galaxy and decides open bets | Critical | Every change is announced on-chain and waits 24 hours; a battle lasts one hour at most | `the_admin_cannot_change_anything_without_notice`, `the_admin_key_can_be_replaced` | **Open:** one key. It needs several signers |
| Elev.2 | Minting resources without conquering | High | Mine is the only issuer and asks Galaxy | `nobody_else_can_print_resources`, `only_the_owner_builds_and_only_with_enough_resources` | One person can pass a planet between accounts to repeat the loot |
| Web.1 | Injected code on the site, or the game inside another page | High | Security policy with a closed list of servers | [`security.test.ts`](../game/test/security.test.ts) | Whoever controls our hosting controls the site. The passkey still has to sign |
| Web.2 | An agent pays twice, or signs a bet that isn't the one it asked for | High | Each payment is used once, and the agent checks the transaction before signing | [`agents.test.ts`](../game/test/agents.test.ts), `pnpm e2e:agents` | Two copies of the server at the same instant could accept one payment twice: one cent |

## Before real money

1. An independent audit of Galaxy and of every contract that holds funds.
2. Several signers for the Galaxy admin.
3. A rival nobody can predict before bets close.
4. A monitoring plan built from this table: admin announcements, unusual payouts and balances against what the contract owes.
5. Legal review. Whether bets reach mainnet is [still undecided](ROADMAP.md).
