# Everything we put on Stellar

[Español](EN-LA-RED.md) · How each contract works and what our review found: [Contracts](CONTRACTS.md) · What each part of the game uses: [Contract map by activity](CONTRACT-MAP.md)

**11 contracts of our own · 8 tokens · 5 markets · USDC from 7 networks · a wallet that opens with a fingerprint.**

All of it is on Stellar **testnet** and has no real value. Every row links to the contract and to the transaction that created it, checked against the network on 28 December 2026. Dates are in UTC.

```mermaid
flowchart LR
  U([7 networks]) -->|USDC · Circle CCTP| W[Player wallet · passkey]
  W -->|orders of the battle| G[Galaxy]
  G -->|proven win| R[Rewards]
  R -->|STAR · LMN · MTL · NRG| W
  G -->|who won, who holds it| D[Duel · Market]
  D <-->|XLM · USDC| W
  G -->|owner of the planet| M[Mine]
  M -->|4 resources| W
  W <-->|swaps| S[(5 Soroswap markets)]
  W <-->|deposits| L[(Blend pool)]
  W <-->|liquidity and rewards| Q[(Aquarius pool)]
  W <-->|deposits| F[(DeFindex vault)]
  A[Anchor] <-->|keeps the price| S
```

## 1. Contracts

Written by us in Rust (Soroban). Seven run the game today; Duel is deployed twice, once per currency. Forecast is the first version of Market and is no longer used. The other three belong to the long strategy mode: deployed and tested, but the game doesn’t call them yet.

| Contract | What it does | Used by the game | Address | Created |
|---|---|---|---|---|
| **Galaxy** | The referee. Replays every battle and only then changes a planet’s owner | Yes | [`CBSMPIM3…SK4Y`](https://stellar.expert/explorer/testnet/contract/CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y) | 22 Dec · [26910ae0](https://stellar.expert/explorer/testnet/tx/26910ae02ed1ec2bb24acb16118f759c9b4a6f199702c976115d0210b7e434c9) |
| **Duel (XLM)** | Predictions on live battles, in XLM | Yes | [`CAUKL27D…75MH`](https://stellar.expert/explorer/testnet/contract/CAUKL27DXQJZE2A5Y33TQTEDNBGDTKGLT27QFJGJOCCPU5HC77DO75MH) | 23 Dec · [9bba1c86](https://stellar.expert/explorer/testnet/tx/9bba1c862aa5b3d81d982f82fbc4850500336237dfb50bde2feab2c2466984cc) |
| **Duel (USDC)** | The same contract, in USDC | Yes | [`CATWSW7R…7B5Z`](https://stellar.expert/explorer/testnet/contract/CATWSW7RFMATBKDFTQNTZB2EEJU7YIDUVO7SK2WETNLIXNRNRY7F7B5Z) | 23 Dec · [d2570cd2](https://stellar.expert/explorer/testnet/tx/d2570cd21a0ac50426feaab1aba6bf6e2bce22dd77843b95ee5573a43d9d1b31) |
| **Market** | Prediction market on which side will hold a planet, with order book and AMM | Yes | [`CDNDPDCG…JJQZ`](https://stellar.expert/explorer/testnet/contract/CDNDPDCG5D33CINCNE6ALTR6BJKUAGA6UQMKAZMXOGTE6PT6OVR6JJQZ) | 26 Dec · [386c4e7a](https://stellar.expert/explorer/testnet/tx/386c4e7a0a4cda2e14248a8e53ce3eedce0e50c1251a932cb2f5e120054fd3bc) |
| **Mine** | Mints four resources, only for whoever holds the planet | Yes | [`CB2JFFBU…TJE7`](https://stellar.expert/explorer/testnet/contract/CB2JFFBUZKTFZQGLWC3NSA46D3MVAGAUKF2TH3FBJM65CDFX3QHRTJE7) | 22 Dec · [2aad9019](https://stellar.expert/explorer/testnet/tx/2aad9019b5afb1b8309b0377068d0789f0a03c224f0b8bfc82c52bc005c69b3a) |
| **Rewards** | Pays each proven win and charges purchases | Yes | [`CAZFCGUV…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7) | 23 Dec · [8bf26993](https://stellar.expert/explorer/testnet/tx/8bf26993ef2e8c1d713dbe2ddeb2156672caf36c406e7c15883be632d60a1c7a) |
| **Anchor** | Keeps the four game coins near their price | Yes | [`CCPHHNU3…TP36`](https://stellar.expert/explorer/testnet/contract/CCPHHNU3GZGMZYWGORTFD65EYLKSHRANBBJS6YW7PMMP4DFCOJ4OTP36) | 23 Dec · [b00f2fe6](https://stellar.expert/explorer/testnet/tx/b00f2fe60b423c077dd60e597c2fb4e6d45ef4c3e1376d26b65d8de45fa9260b) |
| **Profile** | Name and bio each player chooses to publish | Yes | [`CDFRCGCZ…YLVP`](https://stellar.expert/explorer/testnet/contract/CDFRCGCZMWF3DD7BEPIAE6UXVDXLEHTRAB54RFEP2CC24Q2RTYJRYLVP) | 23 Dec · [a1ac7db7](https://stellar.expert/explorer/testnet/tx/a1ac7db7ed997ca94fa4380ba802a7d338fce26c1f1e7950baeb234936e2a512) |
| **Forecast** | First version of the planet market, with a shared pot | No longer, replaced by Market | [`CDMHXWUZ…6XET`](https://stellar.expert/explorer/testnet/contract/CDMHXWUZIOSU7SNWUS6O3YQXCHONOOAA7YQ3YGNL6UBC2OSJIXHC6XET) | 23 Dec · [c341a3c2](https://stellar.expert/explorer/testnet/tx/c341a3c2711a2147606dda8d139d795d314f0e2cae4d72f76e80fa6b533b8d59) |
| **Conquest** | Results and prizes of the long mode | Deployed, not yet | [`CDLYRDS5…MH4F`](https://stellar.expert/explorer/testnet/contract/CDLYRDS54S4JORCXDG2WEI4WQM2UHJNTWNPAWRWRM7OOYKNOH3UOMH4F) | 26 Nov · [a220d2b9](https://stellar.expert/explorer/testnet/tx/a220d2b9417cc3abcfe6da761757c6fda1fae94364812f8a0635232f94467606) |
| **Armory** | Items, shop and player market | Deployed, not yet | [`CBTEP7D3…3SVD`](https://stellar.expert/explorer/testnet/contract/CBTEP7D3PBXYIU5NR5MVWZ5QYYMWWJVN2CY4JPZNTS5Q4YIKNAOD3SVD) | 26 Nov · [bbad0ba0](https://stellar.expert/explorer/testnet/tx/bbad0ba01349acb65d72240c3d33a35eca1cc5b3ba3e9c28e941263901fb02d9) |
| **Vault** | Only issuer of LMN, MTL and NRG | Deployed, not yet | [`CDXT746J…PWOR`](https://stellar.expert/explorer/testnet/contract/CDXT746JJMMTC2ILHGC7WB2QZLXPW7FUABWCUQOF665KW7BRRMWHPWOR) | 26 Nov · [9248460c](https://stellar.expert/explorer/testnet/tx/9248460c640dc91890e1e0d19bf9f450306b704bfb94ea38c897fc56cd74bcd7) |

## 2. Tokens

Eight regular Stellar assets, each with its contract (SAC), so any wallet can show them. How they were made:

1. An account created only to issue them, and one contract per token.
2. 100 million STAR were created once: [40 million](https://stellar.expert/explorer/testnet/tx/8146b6297a6cbd4d02c7dec0e8c09b4b1a6c2dceb8c89f4fa44815e25ac4d7c0) for the season fund and [60 million](https://stellar.expert/explorer/testnet/tx/09526c4b6e9e82fce929138be9358f5928cdc2907efa059b3318d91df25f2d55) for the treasury. LMN, MTL and NRG started with 1 million each.
3. The right to create more was handed to a contract: Vault for LMN, MTL and NRG; Mine for the four resources.
4. Both issuing accounts were locked for good (key weight 0). Nobody, including us, can create tokens with them. [First lock](https://stellar.expert/explorer/testnet/tx/9a4ff0dca96922dcfefb3851b55bb9421cf93208248090f6ca84abe736764ff7) · [second lock](https://stellar.expert/explorer/testnet/tx/99511236c39ecfff523a64245cdd6191079c55ed57903e1e7d06aa79666ffd4e)

| Token | Used for | Who can create more | Contract (SAC) | Created |
|---|---|---|---|---|
| **STAR** | Prizes, shop and swaps | Nobody: 100 million, fixed · [lock](https://stellar.expert/explorer/testnet/tx/9a4ff0dca96922dcfefb3851b55bb9421cf93208248090f6ca84abe736764ff7) | [`CAG6VJ3L…PY2N`](https://stellar.expert/explorer/testnet/contract/CAG6VJ3LZIPYEXYNGD5SYV3FPP4IHHU6HUWQTAYAFMVW7U7D7XWPPY2N) | 26 Nov · [baa57593](https://stellar.expert/explorer/testnet/tx/baa57593f67fe8b03ab2bca2d0e5c891b082e6a0e46c90ff72361221c20cb6aa) |
| **LMN** | Crafting | Only Vault · [handover](https://stellar.expert/explorer/testnet/tx/65fa767263f6633f13792e93f0b40697d656c5d3b2e7b5a5f2e7d949f6b7870b) | [`CA6AOE5T…VDZQ`](https://stellar.expert/explorer/testnet/contract/CA6AOE5TKWSWNWCUNK2XFQHOX4QZQQVAVZAMPWNJCAJQ5H6V4OQJVDZQ) | 26 Nov · [d75944b6](https://stellar.expert/explorer/testnet/tx/d75944b67bccdf8c54a1b4d026a8b0022369977058d172c40061ccd5967468c2) |
| **MTL** | Crafting | Only Vault · [handover](https://stellar.expert/explorer/testnet/tx/a9f3bd5b9769a31415603e761ff82a5e06845805d1b4b687793fd381f3f07401) | [`CD2I5LNY…BGUF`](https://stellar.expert/explorer/testnet/contract/CD2I5LNYRKQDJZULV3RC2QBCBUPM7MRHC4APJ4CONUTXSNCAHDHTBGUF) | 26 Nov · [ad83019f](https://stellar.expert/explorer/testnet/tx/ad83019f4906ee3fb230293b2a6e1fd0fbe43ddcf688463dabffea28cbe87c57) |
| **NRG** | Crafting | Only Vault · [handover](https://stellar.expert/explorer/testnet/tx/b6bec8ba5f1c61e5296b275fceeb04edbf4fb7d25e0ca86045026016f2af6f37) | [`CCKZMTUK…YFXZ`](https://stellar.expert/explorer/testnet/contract/CCKZMTUKMHSM5PXFJWFEGZ7SNGYRVJRBACJVMFPJNJDPDUUZ6LSKYFXZ) | 26 Nov · [8d60fb8e](https://stellar.expert/explorer/testnet/tx/8d60fb8e5d2fa81bbcbea4958cebf82f4bf25bd1db075ffcff4525a44c74b433) |
| **LITHIUM** | Produced by planets; robots and satellites burn it | Only Mine · [handover](https://stellar.expert/explorer/testnet/tx/f30d8c40b786f250e1117f513f639d8adc2d3695e8de8bafe5ca23daa9677d90) | [`CAFNH3HP…3RSG`](https://stellar.expert/explorer/testnet/contract/CAFNH3HPLRHON2B2LYK5OI4KR36Y7XQZRJOGJXWP32L7AWTVO5Y23RSG) | 22 Dec · [a77bf46c](https://stellar.expert/explorer/testnet/tx/a77bf46ca79cfdc75407fc6275eace2319f1ca436d6acbfeb19d53e44625a3cd) |
| **HELIUM3** | Produced by planets; robots and satellites burn it | Only Mine · [handover](https://stellar.expert/explorer/testnet/tx/eb3adb3d942336cb6e723b5d28cc98c10ed78629e46b18cb2abd543a29c9e20f) | [`CAG6UO4B…FMM3`](https://stellar.expert/explorer/testnet/contract/CAG6UO4BWLXPF6GGRPJS4CGYYRYOMUU6UFJXYGAIHPXGRQLX7NDOFMM3) | 22 Dec · [9beac585](https://stellar.expert/explorer/testnet/tx/9beac585c3af3fe7aefb06303ddefe19466c26a840bc8d1608c124718eda44f8) |
| **TITANIUM** | Produced by planets; robots and satellites burn it | Only Mine · [handover](https://stellar.expert/explorer/testnet/tx/6021498c81d25170f7a0a8df1d5b5403898eadb50e823955722f6c92bbc97a88) | [`CBWUFF7U…35XE`](https://stellar.expert/explorer/testnet/contract/CBWUFF7UUVBDMRMYSM5MTETL5LVOXWMZEHX4ZISZUVBC55SJKM7635XE) | 22 Dec · [0ce0b01e](https://stellar.expert/explorer/testnet/tx/0ce0b01e5e1ae2c1bbf2712e24476e54a5585872d37c5105afcd102ffae316b7) |
| **ICE** | Produced by planets; robots and satellites burn it | Only Mine · [handover](https://stellar.expert/explorer/testnet/tx/f68bd6e3e800b4cbfdf622c548d449c130e34df02ad354f6771d8a26e8d03d37) | [`CAI4XNFT…D5XR`](https://stellar.expert/explorer/testnet/contract/CAI4XNFTZTBF3MGO5HT3VRRAPHEMWIDK7WVE5SX3VPN5GRDPWWJKD5XR) | 22 Dec · [36a1ee9e](https://stellar.expert/explorer/testnet/tx/36a1ee9ec0f8672c7313366225fe1eb64c23a0bba00e6a403dbab3aae32d9a15) |

Issuing accounts: [`GDEGPHV3…I2CC`](https://stellar.expert/explorer/testnet/account/GDEGPHV32I4T7AYDL4SQPNJK2XELGPMTSZ7PXBMAXGIYE3WZTWG7I2CC) (first four) · [`GATNCVKD…CTOA`](https://stellar.expert/explorer/testnet/account/GATNCVKDGZBQRSHGNKKQFPULGTF6FJSCRRPBQSP2OEEDFYEQZ5OKCTOA) (resources). The resources belong to the game: they don’t represent real materials. Who holds each coin today is in [Tokenomics](../README.md#tokenomics).

## 3. Markets

We opened four on [Soroswap](https://soroswap.finance) on 23 December 2026 and a fifth, STAR / USDC, on the 27th. The market contract is Soroswap’s; the first liquidity came from our treasury and set the starting price.

| Market | What we put in | Starting price | Address | Opened |
|---|---|---|---|---|
| STAR / XLM | 2,000 STAR + 2,000 XLM | 1 XLM | [`CALAQ5WT…M45S`](https://stellar.expert/explorer/testnet/contract/CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S) | [414747d7](https://stellar.expert/explorer/testnet/tx/414747d7a6b004bb32bd34e7f5d6a0259e3f45e31fbc3ac15394cf1b5d24e6f0) |
| STAR / USDC (27 Dec) | 4,078 STAR + 1,560 USDC | 0.3825 USDC | [`CBXAM5NR…L77W`](https://stellar.expert/explorer/testnet/contract/CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W) | [693b815a](https://stellar.expert/explorer/testnet/tx/693b815ab4c1ffa89fe7f5233c4a13ee5ac0aaf3bcd8cca49b60e0261ca104b3) |
| LMN / XLM | 15,000 LMN + 1,500 XLM | 0.10 XLM | [`CAYGIJS6…O2B6`](https://stellar.expert/explorer/testnet/contract/CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6) | [fe100db6](https://stellar.expert/explorer/testnet/tx/fe100db6d4fe8d03e9aa584eae50e4c0899577f9e35011a10528e2cd9c824d8e) |
| MTL / XLM | 10,000 MTL + 1,500 XLM | 0.15 XLM | [`CDA44KJM…GKLY`](https://stellar.expert/explorer/testnet/contract/CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY) | [b04c77b4](https://stellar.expert/explorer/testnet/tx/b04c77b44c0220b73ee063bd37a7035c215fcdc884c3b6eec47f3044f9e04ea5) |
| NRG / XLM | 6,000 NRG + 1,500 XLM | 0.25 XLM | [`CDJUBKLH…6VH5`](https://stellar.expert/explorer/testnet/contract/CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5) | [f32f9600](https://stellar.expert/explorer/testnet/tx/f32f9600e0114064dcfe84edc1b2d73e14921fea5691fad202dcd6a0c02ab0f8) |

The game also uses the USDC / XLM market ([`CCBX3NZT…7RQS`](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS)), which already existed. When one of ours drifts more than 2% from its price, Anchor brings it back while its reserve lasts. Anchor only looks at the markets against XLM, so nobody corrects STAR / USDC but the traders.

Players can also deposit test USDC, XLM, CETES or TESOURO in a Blend testnet pool that takes Circle's USDC ([`CAPBMXIQ…5PRW`](https://stellar.expert/explorer/testnet/contract/CAPBMXIQTICKWFPWFDJWMAKBXBPJZUKLNONQH3MLPLLBKQ643CYN5PRW)) and borrow test USDC against XLM, with their passkey and no contract of ours in between. The pool is not ours; it hangs from Blend's 2.0 backstop. Until December 27 the game used the 2.1 pool ([`CB3447A4…A52Q`](https://stellar.expert/explorer/testnet/contract/CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q)), and the Blend panel offers to bring back anything left there. Tests from throwaway accounts: [XLM to CETES swap](https://stellar.expert/explorer/testnet/tx/f85c2eb880f32d15481b373edf786f3d3d41f10da1541859580ab46f786dc5ab) · [USDC deposit](https://stellar.expert/explorer/testnet/tx/f30bcbdc4343d36a830bdc5756f37b3f2157ed901373646bca6efc10b6fdf48d) · [collateral and loan](https://stellar.expert/explorer/testnet/tx/af0cb15d806e0daedfa72634688e5275c6b949c1395c6b324e8453972bb8ccd0) · [repayment](https://stellar.expert/explorer/testnet/tx/d88ead68a70711f6b1aae87d380caac6967372bbcd8df7bc7d788ec79fb9a21c).

In the Aquarius world, players use Aquarius's own XLM / AQUA testnet pool ([`CCSXYUVL…VCRC`](https://stellar.expert/explorer/testnet/contract/CCSXYUVLYALKJGIIYMGYLZI447VS6TDWFTVDL43B4IKK2WERHLWUVCRC)), which charges 0.30% and pays AQUA rewards while Aquarius has them scheduled. Tests from a throwaway account on 28 December 2026: [XLM to AQUA swap](https://stellar.expert/explorer/testnet/tx/e7d4085fcf70f6887577448f787a081d83ca5234f24cfc9af1f1bc74e46550d1) · [deposit](https://stellar.expert/explorer/testnet/tx/d7b71122446e2d22bb48841fac797848091de62b81ae7ba9904f0fa85afeab8a) · [reward claim](https://stellar.expert/explorer/testnet/tx/f8e40217b78db7e9a694cb96befc5c9fb5e3fe10d1c0f79c02e7d39ce84e8dd8) · [withdrawal](https://stellar.expert/explorer/testnet/tx/45c4570479f46525cee005cc7bce789ce4a11c8f3dcb69e98c3fbd6bc33e36c9).

In the DeFindex world, players use DeFindex's own XLM vault on testnet ([`CCLV4H7W…GFSF6`](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6)). Tests from a throwaway account on 28 December 2026: [deposit](https://stellar.expert/explorer/testnet/tx/4421ba48a041bad9c69a2a140821e08a70b97896474cfca6578bb16619056217) and [withdrawal](https://stellar.expert/explorer/testnet/tx/8a229bcabf142610f60c8840409d3fb1a5aadbca28f617d1ddd9212f371710b0). The Reflector world only reads prices from [`CCYOZJCO…JRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) and sends no transactions.

## 4. USDC from other networks

We use Circle’s [CCTP](https://developers.circle.com/cctp): the USDC is destroyed on the source network and created on Stellar. It isn’t our bridge and nobody holds the money in between. Our part is the game’s client, the deposit address that opens with a fingerprint, and finishing the transfer if the player closes the page.

- **Networks:** Polygon Amoy, Base, Ethereum, Arbitrum and OP Sepolia, Avalanche Fuji and Arc.
- **Circle’s contracts on Stellar:** forwarder [`CA66Q2WF…4VSZ`](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ) · transmitter [`CBJ6MTCK…VVJY`](https://stellar.expert/explorer/testnet/contract/CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY) · USDC [`CBIELTK6…DAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA)
- **Proof:** 20 USDC from Arc, [burned there](https://explorer.testnet.arc.io/tx/0xcff96309098d2c0e86e1a36138cb57996daeed804bc5478716d94528e7a24d19) and [created on Stellar](https://stellar.expert/explorer/testnet/tx/214f2a6790f7296042148ec600927681715aabe5d7c852bdda7045bcbaa86ac4). Which networks were tested, and how: [README](../README.md#usdc-from-other-networks).

## 5. Player wallet

Each player gets their own contract account, owned by a passkey (fingerprint, face or security key). The account code is OpenZeppelin’s, and so are the signature verifiers; we didn’t write or deploy them.

- **One signature a day:** opens a 24-hour session that can only call Galaxy. Money always asks for the fingerprint.
- **Verifiers:** passkey [`CC7EKIHQ…OM3F`](https://stellar.expert/explorer/testnet/contract/CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F) · session [`CAAVTMCB…HKN4`](https://stellar.expert/explorer/testnet/contract/CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4)
- **Proof:** [a planet conquered with that wallet](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc) · [a swap signed with the fingerprint](https://stellar.expert/explorer/testnet/tx/7dba41bb2758840bd0cc2b93b5525e53b5d9abc834f355bb17ac06ddd107170e)

**Service for agents.** x402 payments arrive at [`GA5QL4EV…DDZX`](https://stellar.expert/explorer/testnet/account/GA5QL4EVEXBN3ZFKLY7RDK5GVYAQN32WAL76636ZGO35CG3H3PMQDDZX), created on 29 December 2026. It only receives, and its key is not on the server. [Guide](AGENT-API.md).

## 6. How to deploy it again

With the Stellar CLI and Rust, on testnet. The scripts create their own test identities. Run them in this order: each one needs the addresses of the previous ones, which are copied to [`deployment.testnet.json`](../game/src/chain/deployment.testnet.json).

| Step | Command | What it creates |
|---|---|---|
| 1 | `infra/deploy.sh` | STAR, LMN, MTL, NRG, Armory, Conquest, Vault and the issuer lock |
| 2 | `stellar contract deploy` with `galaxy.wasm` (`--admin --catalog`), `duel.wasm` (`--galaxy --token --treasury`), `profile.wasm` | The shared map, bets and profiles |
| 3 | `GALAXY=C… ISSUER=… infra/deploy-mine.sh` | Mine and its four resources |
| 4 | `SEND=1 infra/seed-dex.sh` | The five markets. STAR / USDC needs USDC in the treasury first |
| 5 | `SEND=1 infra/deploy-rewards.sh` | Rewards and its prize pot |
| 6 | `SEND=1 infra/deploy-anchor.sh` | Anchor and its reserve |
| 7 | `SEND=1 infra/deploy-market.sh` | The planet market |
| 8 | `node infra/keep-alive.mjs status` | Nothing: shows when each contract expires, and can renew it |

## What is not on the network

The item shop, orders, crafting and All-out war run in the browser. There is no independent audit, nothing is on mainnet and no coin has value.
