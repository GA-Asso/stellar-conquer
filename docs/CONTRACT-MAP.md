# Contract map by activity

[Español](MAPA-DE-CONTRATOS.md) · Full addresses, creation dates and how to redeploy: [Everything we put on Stellar](ONCHAIN.md)

What happens on the network for each thing you do in the game. All of it is **testnet**: the transactions are real and anyone can check them, but the money is test money and has no value. Checked against the network on 28 December 2026.

## 1. The game: our own contracts

| In the game | Contract | Functions it calls | Examples |
|---|---|---|---|
| Conquer a planet | Galaxy [`CBSM…SK4Y`](https://stellar.expert/explorer/testnet/contract/CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y) | `start` · `conquer` · `resign` | [start](https://stellar.expert/explorer/testnet/tx/ac98228104f1dba54c2a31108342352820bcf31d3f75ced9a524898290be1017) · [conquer](https://stellar.expert/explorer/testnet/tx/262b2bf135ba4dc0fc4ebe832446a318bbbae950ab5c5ac9ff29980cb0c1feab) |
| Prize for winning | Rewards [`CAZF…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7) | `win` | [prize paid](https://stellar.expert/explorer/testnet/tx/6ac522e799b1d7de401fc2311f31736194a0c45f54a1f63ff00f71c9c3510642) |
| Predictions on a live battle, in XLM | Duel [`CAUK…75MH`](https://stellar.expert/explorer/testnet/contract/CAUKL27DXQJZE2A5Y33TQTEDNBGDTKGLT27QFJGJOCCPU5HC77DO75MH) | `open` · `bet` · `claim` | [open](https://stellar.expert/explorer/testnet/tx/ffb66e2036beaf543807b453ee04911970c1db40a3b473cb6da9fccc49119548) · [bet](https://stellar.expert/explorer/testnet/tx/b7ec6bd6876c9d267304d748ba7a8a025e09c4b0bf9daf6e02f7ea107abb1e47) · [claim](https://stellar.expert/explorer/testnet/tx/374ed3a23f0c69c1252b5a96cd5b06641caeff7a54a9efb610eb21b07e9d5eee) |
| The same predictions, in USDC | Duel [`CATW…7B5Z`](https://stellar.expert/explorer/testnet/contract/CATWSW7RFMATBKDFTQNTZB2EEJU7YIDUVO7SK2WETNLIXNRNRY7F7B5Z) | `open` · `bet` · `claim` | [open](https://stellar.expert/explorer/testnet/tx/a3b991cc2694e6b444ec7b58b70619f6a906f17d053e60f70686e069f789b394) · [bet](https://stellar.expert/explorer/testnet/tx/8d199d55e86364691aeee9e51b566f9a5ef6dd0830557a61fe1023914be83683) · [claim](https://stellar.expert/explorer/testnet/tx/4ed21b255eddfa429d9d5bd114c96eb25fe80079fd0237de3a51cf1c98e1afd3) |
| Planet market (prediction market) | Market [`CDND…JJQZ`](https://stellar.expert/explorer/testnet/contract/CDNDPDCG5D33CINCNE6ALTR6BJKUAGA6UQMKAZMXOGTE6PT6OVR6JJQZ) | `open` · `trade` · `cancel` · `provide` · `withdraw` · `claim` | [open](https://stellar.expert/explorer/testnet/tx/e04a4d40a87fa206a2c1dafc40e87d09b535aee83768c2360a87c44863c9cdf5) · [buy](https://stellar.expert/explorer/testnet/tx/bb6c305eb43cd4938c8ec63aa5d0cb2c24e8e62ef06fad3096504c69ec5fa845) · [claim](https://stellar.expert/explorer/testnet/tx/5d9f477932e49361f0fc4486ef5dbb2faa53edd37b6acba1d993ae05854131a8) |
| Bets placed by agents | The same Market contract. The [service for agents](AGENT-API.md) prepares the transaction and charges with x402 in USDC or XLM | `trade` · `provide` · `open` · `claim` | [payment](https://stellar.expert/explorer/testnet/tx/25202a0190fe2eeecced8dc2291db77fbc6c3816a31d4e3e4a8323812541eec7) · [bet](https://stellar.expert/explorer/testnet/tx/ae071d098a510bd415fbdd9010cdd8f55f7a6e9c1a139ceaa8bdca912e026702) |
| Resources, robots and satellites in “My planets” | Mine [`CB2J…TJE7`](https://stellar.expert/explorer/testnet/contract/CB2JFFBUZKTFZQGLWC3NSA46D3MVAGAUKF2TH3FBJM65CDFX3QHRTJE7) | `mine` · `build` | [mine](https://stellar.expert/explorer/testnet/tx/dd682b4478c6f259db5b499c811c47c1052458fb681aea345fb882536f67ed25) · [build](https://stellar.expert/explorer/testnet/tx/9fcd4de2b5e713f34ad3f29b50865e8cf8d6cd6c2ae3ef18b3e4747d7261d85e) |
| Paying what the in-game balance lacks, in the shop, the shipyard, crafting or orders | Rewards [`CAZF…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7) | `spend` | [purchase](https://stellar.expert/explorer/testnet/tx/8ef2ca73ef05c3731207275139805b8afd8bcdef2f8cb4af8abef322036df7d0) |
| Publish or remove your profile | Profile [`CDFR…YLVP`](https://stellar.expert/explorer/testnet/contract/CDFRCGCZMWF3DD7BEPIAE6UXVDXLEHTRAB54RFEP2CC24Q2RTYJRYLVP) | `set` · `clear` | [publish](https://stellar.expert/explorer/testnet/tx/aba533fe2a990b2fd4f0f41fafdda8ef4d62e656050ff47311cecdd9a752ea56) |
| Keeping the game coins near their price | Anchor [`CCPH…TP36`](https://stellar.expert/explorer/testnet/contract/CCPHHNU3GZGMZYWGORTFD65EYLKSHRANBBJS6YW7PMMP4DFCOJ4OTP36) | `settle` | [adjustment](https://stellar.expert/explorer/testnet/tx/d6f17eb61454405585d1e5e44fc7f82a8bcc4ea73568d7c42dd206b44b07462c) |

Duel, Market, Mine and Rewards ask **Galaxy** for the result. Nobody, including us, tells them by hand who won.

## 2. The worlds and the DEX: other projects' contracts

We use theirs, with no contract of ours in between.

| In the game | Contract | Functions it calls | Examples |
|---|---|---|---|
| DEX, and swaps in the Soroswap, Blend and Etherfuse worlds | Soroswap router [`CCJU…7BRD`](https://stellar.expert/explorer/testnet/contract/CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD) | `swap_exact_tokens_for_tokens` | [XLM to CETES](https://stellar.expert/explorer/testnet/tx/5572eb710b488a9026de0d480259492c87b42915b130fc91121cce41477d5aa0) · [XLM to STAR](https://stellar.expert/explorer/testnet/tx/7dba41bb2758840bd0cc2b93b5525e53b5d9abc834f355bb17ac06ddd107170e) |
| Deposit and loan in Blend | Blend pool [`CAPB…5PRW`](https://stellar.expert/explorer/testnet/contract/CAPBMXIQTICKWFPWFDJWMAKBXBPJZUKLNONQH3MLPLLBKQ643CYN5PRW) | `submit` | [deposit](https://stellar.expert/explorer/testnet/tx/f30bcbdc4343d36a830bdc5756f37b3f2157ed901373646bca6efc10b6fdf48d) · [loan](https://stellar.expert/explorer/testnet/tx/af0cb15d806e0daedfa72634688e5275c6b949c1395c6b324e8453972bb8ccd0) · [repayment](https://stellar.expert/explorer/testnet/tx/d88ead68a70711f6b1aae87d380caac6967372bbcd8df7bc7d788ec79fb9a21c) |
| AQUA spring in Aquarius | Aquarius pool [`CCSX…VCRC`](https://stellar.expert/explorer/testnet/contract/CCSXYUVLYALKJGIIYMGYLZI447VS6TDWFTVDL43B4IKK2WERHLWUVCRC) | `swap` · `deposit` · `claim` · `withdraw` | [deposit](https://stellar.expert/explorer/testnet/tx/d7b71122446e2d22bb48841fac797848091de62b81ae7ba9904f0fa85afeab8a) · [rewards](https://stellar.expert/explorer/testnet/tx/f8e40217b78db7e9a694cb96befc5c9fb5e3fe10d1c0f79c02e7d39ce84e8dd8) |
| XLM vault in DeFindex | DeFindex vault [`CCLV…FSF6`](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6) | `deposit` · `withdraw` | [deposit](https://stellar.expert/explorer/testnet/tx/4421ba48a041bad9c69a2a140821e08a70b97896474cfca6578bb16619056217) · [withdrawal](https://stellar.expert/explorer/testnet/tx/8a229bcabf142610f60c8840409d3fb1a5aadbca28f617d1ddd9212f371710b0) |
| Prices and “The last hour” in Reflector | Reflector [`CCYO…RN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) | `lastprice` · `prices` | Read only: it sends no transactions |
| Bringing USDC from other networks | Circle CCTP [`CA66…4VSZ`](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ) | `mint_and_forward` | [20 USDC from Arc](https://stellar.expert/explorer/testnet/tx/214f2a6790f7296042148ec600927681715aabe5d7c852bdda7045bcbaa86ac4) |

- **Varial:** the forge creates a real testnet account; the seal really signs and checks in the browser, but sends nothing.
- **MoneyGram:** “The five-second boat” sends a real XLM payment between two throwaway accounts. It doesn't go through MoneyGram.
- **Etherfuse coins:** CETES [`CC72F57Y…YHIC`](https://stellar.expert/explorer/testnet/contract/CC72F57YTPX76HAA64JQOEGHQAPSADQWSY5DWVBR66JINPFDLNCQYHIC) and TESOURO [`CCKA3OUW…WBEE`](https://stellar.expert/explorer/testnet/contract/CCKA3OUWLZPX3YT335UNHIFMKSYA37M66VKGD5XZOX4BA4IKTYP4WBEE) are the test ones issued by its testnet account. Their Soroswap pools with USDC: [`CD2TAYCQ…76H2`](https://stellar.expert/explorer/testnet/contract/CD2TAYCQZEY7U5CTUOV5QSGWHJNN4ZRPRUSMN2KRM2ZE6ZGX5TNU76H2) and [`CCUYVUS4…7WUH`](https://stellar.expert/explorer/testnet/contract/CCUYVUS4S3HTQ55GRA2NWXQTXWDXWSNVG2LEXQN5EIYJ3WIZAJTF7WUH).
- **Blend's prices** come from the oracle its pool points to, [`CCBTMXJW…4QLE`](https://stellar.expert/explorer/testnet/contract/CCBTMXJW4BCEX2YCCOHQ5RX2C5CS6U4FZAYXFAL7LCB7GSAIHYVW4QLE).
- **AQUA** is the test token of Aquarius, [`CDNVQW44…RRUE`](https://stellar.expert/explorer/testnet/contract/CDNVQW44C3HALYNVQ4SOBXY5EWYTGVYXX6JPESOLQDABJI5FC5LTRRUE).

## 3. What never touches the network

- **All-out war:** it runs entirely in the browser and gives a rank, badges and in-game resources. Conquest, Armory and Vault were built for this mode; they are deployed and tested, but **the game doesn't call them yet**. There is a transaction only if you buy something and your balance falls short (`spend`, above).
- **Quick battle and training** without a wallet, orders, crafting, missions and saved ships.
- **In the worlds:** everything the game calls a simulation, such as the time machine, the votes or the bond scale, and the games where you run, fly or answer.

## 4. The wallet

Each player has their own contract account, opened with a fingerprint. The code is OpenZeppelin's (`c514d35e…`), so the explorer shows it as an address starting with `C`. A throwaway account (`G…`) created by the browser pays the fee: that's why each transaction shows a `G…` that sends it and a `C…` that moves the money.

## 5. Check it yourself

```bash
cd game && pnpm install
pnpm check:testnet           # read only: addresses, links between contracts, tokens and third-party contracts
pnpm check:testnet --build   # also builds the contracts and compares the code (needs Rust 1.93.1 and Stellar CLI 30)
pnpm e2e:duel                # an XLM bet from start to finish, with throwaway accounts, in 40 seconds
```

The code comparison ignores only the section where the tools write their version. Most contracts were built with CLI 25.1 without optimizing, and Market with CLI 30.1, optimized, so both ways are tried. Armory is the exception: its previous version is still the one on the network.

## Questions people ask

- **Why does the Soroswap router have so many transactions?** It's the official contract, shared by everyone on testnet. The game's are the ones that deliver to the player's `C…` wallet; after each swap, the game shows the link to yours.
- **Who decides who won?** Galaxy, which replays the battle from the orders it receives.
- **Does the prediction market use an oracle?** No. It looks up in Galaxy who holds the planet when the market closes.
- **Can you create more STAR?** No: there are 100 million and the issuing account is locked.
- **Is there an audit?** No. There is [our own review](CONTRACTS.md), with its findings. That's why it's on testnet.
