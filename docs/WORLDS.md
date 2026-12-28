# The eight worlds

[Español](MUNDOS.md) · Back to the [README](../README.md#land-and-learn) · Contracts each one uses: [Contract map by activity](CONTRACT-MAP.md)

Each world belongs to a real Stellar project. This page lists what you can do in each and says which parts are real on testnet and which are simulations.

Blend is the most complete one: a laboratory of giant flasks with four experiments. You gather deposits into a shared pool,
break one of three isolated pools and watch its backstop cover the loss, and lower the price of a collateral until the loan
goes to auction. The flasks are our own design, inspired by the project's brand.

Soroswap is a purple crossroads where coins travel along paths of light, with four places of its own:

- **The swap portal.** A real swap between XLM, USDC, CETES and TESOURO, signed with your passkey.
- **The tilting pool.** Pick the size of a swap and watch two tanks and the price curve move, using Soroswap's current testnet reserves. No money moves.
- **The route table.** It compares every path between two coins at current testnet prices and lights up the one that delivers the most. No money moves.
- **The all-or-nothing train.** A simulation of why a swap with several steps either completes in full or is undone.

Aquarius is a violet shore with glowing water, where a floating jar keeps a fountain full. It has three places:

- **The AQUA spring.** The real [Aquarius XLM / AQUA pool on testnet](https://stellar.expert/explorer/testnet/contract/CCSXYUVLYALKJGIIYMGYLZI447VS6TDWFTVDL43B4IKK2WERHLWUVCRC). You swap XLM for AQUA, add both coins, watch your
  AQUA rewards drip second by second, claim them and withdraw. Between reads the counter is estimated with the pool's own reward rate. Code: [`game/src/chain/aqua.ts`](../game/src/chain/aqua.ts).
- **The tide of votes.** A simulation of how votes decide where rewards go, with Aquarius's minimum of 0.5% and cap of 10% per market.
- **The ICE glacier.** A simulation of locking AQUA to get voting power: up to ten times for three years, and it melts as time passes.

The pool belongs to Aquarius, not to us, and its rewards are scheduled by them: if they pause, the game says so.

DeFindex is a green valley of turning gears, with a giant vault door that opens as you light the towers:

- **The XLM vault.** The real [DeFindex vault on testnet](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6). You deposit XLM, receive shares and withdraw them whenever you like. On 28 December 2026 its manager had none of it invested, so it was earning no interest, and the game says so.
- **The strategy board.** A simulation: spread the money across three strategies, stop one and rescue its funds back to the vault.
- **The two savers.** A simulation with made-up figures: Ana joins early, Leo joins late. Work out what each share is worth and why nobody takes the other's earnings.
- **The four roles.** Who can move the money, who handles emergencies, who appoints the others and who can withdraw. The roles come from [DeFindex's published contract](https://github.com/paltalabs/defindex/blob/main/apps/contracts/vault/src/lib.rs).
- **The strategy alarm.** Six strategies work around you. When one fails, reach it before it empties: eight rescues in a minute.

Reflector is a lilac plain with a lighthouse whose mirrors pass the light on:

- **The oracle's prices.** BTC, ETH, SOL and XLM, read live from the [Reflector price contract on testnet](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63), with how long ago they were stored. No wallet needed.
- **The vote of the nodes.** A simulation: choose how many of seven nodes lie and see which price is stored. More than half must sign the same one.
- **The last hour.** Thirteen crystals, one for each of the latest prices the oracle really stored on testnet, five minutes apart. Pick XLM, BTC, ETH or SOL and move through the hour.
- **The mirror board.** Turn the mirrors to take a beam of light, a price from outside, to the oracle. Three boards.
- **The fresh price.** Follow the lighthouse's light before your price gets old, and stay away from the red one.

The vault and the price contract belong to those projects, not to us.

Varial is a blue glacier under moving auroras, with a giant key at its heart:

- **The key forge.** Your browser creates a real Stellar key pair and opens its account on testnet, with no wallet. The secret key is never shown or saved, and it's gone when you leave.
- **The signature seal.** Sign a payment, then let someone change the amount: the gate checks the signature and closes. The signing and the check are real; no payment is sent.
- **The guardian of the twelve words.** Five visitors ask for something. You decide who to trust, and learn to spot the usual scams.
- **The phrase crystals.** Four crystals light up in an order you have to repeat. The same words in another order don't open a wallet.
- **The transaction's flight.** Carry your signed transaction through nine rings, the validators, before time runs out.

MoneyGram is a red harbour with flags, buoys and turquoise water:

- **The there-and-back counter.** A simulation of cash turning into USDC and back into cash in another country, with no fees or personal data.
- **The five-second boat.** The game sends a real XLM payment between two throwaway testnet accounts, and the boat arrives when Stellar confirms it. You see the seconds, the fee and the transaction. It doesn't go through MoneyGram.
- **The memo mailboxes.** Three people get paid into one account. Read the number painted on each payment, the memo, and send it to the mailbox with that number.
- **The three booths.** Which one gets your family the most pesos? Fees and exchange rates are made up, and a different booth wins for each amount.
- **The delivery race.** Run six transfers to the house with the same reference number, against the clock. The numbers look alike on purpose.

Etherfuse is a phosphorescent green valley of pixel arches, with a giant bond press at its heart. The portraits are the official logos of its six bonds, taken unaltered from [Etherfuse's own Stellar file](https://etherfuse.com/.well-known/stellar.toml):

- **The bond counter.** A real swap of XLM for test CETES (Mexico) or TESOURO (Brazil) through Soroswap on testnet, signed with your passkey ([example](https://stellar.expert/explorer/testnet/tx/5572eb710b488a9026de0d480259492c87b42915b130fc91121cce41477d5aa0)).
- **The bond garden.** A simulation with a made-up rate: time passes, you keep the same number of tokens and [each one is worth more](https://support.etherfuse.com/articles/9435502372-how-stablebond-yield-works).
- **The backing scale.** A simulation: read four news items and keep one token in circulation for each bond in storage.
- **The bond gallery.** Which government owes the money behind each portrait?
- **The bond hunt.** Anyone can create a token called CETES. Catch the ones from the verified issuer and dodge the copies.

Every real move on Blend, Soroswap, Aquarius, DeFindex or Etherfuse shows a link to its transaction on Stellar while it confirms, when it finishes and in a list of your latest ones.

| | |
|---|---|
| ![Landing on Blend](img/landing-world-en.jpg) | ![Three isolated pools on Blend: only the orange one has a loss](img/world-en.jpg) |

**On Blend, the money moves in the real protocol.** Deposits and loans happen in [the Blend testnet pool that takes Circle's USDC](https://stellar.expert/explorer/testnet/contract/CAPBMXIQTICKWFPWFDJWMAKBXBPJZUKLNONQH3MLPLLBKQ643CYN5PRW):

- **Deposit.** From the big jar you deposit test USDC, XLM, CETES or TESOURO (test versions of Mexican and Brazilian government bonds, by Etherfuse). Five small jars fill with your interest, second by second, and pour into the big one.
  The amount is read from the pool; between reads it is estimated with the pool's own interest curve.
- **Swap.** At the swap arch you trade XLM, USDC, CETES and TESOURO for each other, through Soroswap markets. Two jars show it: one empties while
  the other fills. The same signature covers trades that pass through a third coin.
- **Time machine.** A giant clock next to the landing pad answers "how much would this earn?". Two sliders move the days and the share of the pool that is lent out, and the
  jars fill using the pool's own interest formula and today's settings, read from the network. It is a simulation, says so, moves no money and works without a wallet.
- **Borrow.** From the scale you lock XLM and borrow 10 test USDC in a single transaction. The scale then shows your real collateral and debt. Lowering the
  price of XLM and opening an auction are simulations and say so. When you repay, you get the collateral back; the interest is owed in USDC the player doesn't
  have, so a tiny debt stays, with a sliver of XLM behind it.

There is no contract of ours in between: funds go from the player's wallet to Blend and back, and each move needs the player's passkey. It is the same USDC everywhere in the game:
what arrives through the bridge can go straight into Blend. This pool belongs to someone else and hangs from Blend's 2.0 backstop; the only pool on the 2.1 one uses
a different USDC. Its rates are low (about 0.003% a year for USDC on December 27), so the small jars scale to your deposit. These are test coins, so the interest says nothing about the real network. Code: [`game/src/chain/blend.ts`](../game/src/chain/blend.ts).

Each tower and experiment ends with a question, and the camera shows what changed.

Open **Explore**, then **Land** and pick one of the eight, or go straight to one: [Blend](https://stellar-conquer.vercel.app/?mundo=blend).
