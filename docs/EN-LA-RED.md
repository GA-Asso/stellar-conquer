# Todo lo que pusimos en Stellar

[English](ONCHAIN.md) · Cómo funciona cada contrato y qué encontró nuestra revisión: [Contratos](CONTRATOS.md) · Qué usa cada parte del juego: [Mapa de contratos por actividad](MAPA-DE-CONTRATOS.md)

**11 contratos propios · 8 monedas · 5 mercados · USDC desde 7 redes · una wallet que se abre con la huella.**

Todo está en la **red de pruebas** de Stellar y no tiene valor real. Cada fila enlaza al contrato y a la transacción que lo creó, comprobadas en la red el 28 de diciembre de 2026. Fechas en UTC.

```mermaid
flowchart LR
  U([7 redes]) -->|USDC · Circle CCTP| W[Wallet del jugador · huella]
  W -->|órdenes de la batalla| G[Galaxy]
  G -->|victoria comprobada| R[Rewards]
  R -->|STAR · LMN · MTL · NRG| W
  G -->|quién ganó, quién lo tiene| D[Duel · Market]
  D <-->|XLM · USDC| W
  G -->|dueño del planeta| M[Mine]
  M -->|4 recursos| W
  W <-->|cambios| S[(5 mercados en Soroswap)]
  W <-->|depósitos| L[(Pool de Blend)]
  W <-->|liquidez y premios| Q[(Pool de Aquarius)]
  W <-->|depósitos| F[(Bóveda de DeFindex)]
  A[Anchor] <-->|mantiene el precio| S
```

## 1. Contratos

Escritos por nosotros en Rust (Soroban). Siete mueven el juego hoy; Duel está desplegado dos veces, una por moneda. Forecast es la primera versión de Market y ya no se usa. Los otros tres son del modo largo de estrategia: están desplegados y probados, pero el juego todavía no los llama.

| Contrato | Qué hace | Lo usa el juego | Dirección | Creación |
|---|---|---|---|---|
| **Galaxy** | El árbitro. Repite cada batalla y solo entonces cambia el dueño del planeta | Sí | [`CBSMPIM3…SK4Y`](https://stellar.expert/explorer/testnet/contract/CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y) | 22 dic · [26910ae0](https://stellar.expert/explorer/testnet/tx/26910ae02ed1ec2bb24acb16118f759c9b4a6f199702c976115d0210b7e434c9) |
| **Duel (XLM)** | Pronósticos sobre batallas en vivo, en XLM | Sí | [`CAUKL27D…75MH`](https://stellar.expert/explorer/testnet/contract/CAUKL27DXQJZE2A5Y33TQTEDNBGDTKGLT27QFJGJOCCPU5HC77DO75MH) | 23 dic · [9bba1c86](https://stellar.expert/explorer/testnet/tx/9bba1c862aa5b3d81d982f82fbc4850500336237dfb50bde2feab2c2466984cc) |
| **Duel (USDC)** | El mismo contrato, en USDC | Sí | [`CATWSW7R…7B5Z`](https://stellar.expert/explorer/testnet/contract/CATWSW7RFMATBKDFTQNTZB2EEJU7YIDUVO7SK2WETNLIXNRNRY7F7B5Z) | 23 dic · [d2570cd2](https://stellar.expert/explorer/testnet/tx/d2570cd21a0ac50426feaab1aba6bf6e2bce22dd77843b95ee5573a43d9d1b31) |
| **Market** | Mercado de predicciones sobre qué bando tendrá un planeta, con libro de órdenes y AMM | Sí | [`CDNDPDCG…JJQZ`](https://stellar.expert/explorer/testnet/contract/CDNDPDCG5D33CINCNE6ALTR6BJKUAGA6UQMKAZMXOGTE6PT6OVR6JJQZ) | 26 dic · [386c4e7a](https://stellar.expert/explorer/testnet/tx/386c4e7a0a4cda2e14248a8e53ce3eedce0e50c1251a932cb2f5e120054fd3bc) |
| **Mine** | Emite cuatro recursos, solo a quien controla el planeta | Sí | [`CB2JFFBU…TJE7`](https://stellar.expert/explorer/testnet/contract/CB2JFFBUZKTFZQGLWC3NSA46D3MVAGAUKF2TH3FBJM65CDFX3QHRTJE7) | 22 dic · [2aad9019](https://stellar.expert/explorer/testnet/tx/2aad9019b5afb1b8309b0377068d0789f0a03c224f0b8bfc82c52bc005c69b3a) |
| **Rewards** | Paga cada victoria comprobada y cobra las compras | Sí | [`CAZFCGUV…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7) | 23 dic · [8bf26993](https://stellar.expert/explorer/testnet/tx/8bf26993ef2e8c1d713dbe2ddeb2156672caf36c406e7c15883be632d60a1c7a) |
| **Anchor** | Mantiene las cuatro monedas del juego cerca de su precio | Sí | [`CCPHHNU3…TP36`](https://stellar.expert/explorer/testnet/contract/CCPHHNU3GZGMZYWGORTFD65EYLKSHRANBBJS6YW7PMMP4DFCOJ4OTP36) | 23 dic · [b00f2fe6](https://stellar.expert/explorer/testnet/tx/b00f2fe60b423c077dd60e597c2fb4e6d45ef4c3e1376d26b65d8de45fa9260b) |
| **Profile** | Nombre y bio que cada jugador decide publicar | Sí | [`CDFRCGCZ…YLVP`](https://stellar.expert/explorer/testnet/contract/CDFRCGCZMWF3DD7BEPIAE6UXVDXLEHTRAB54RFEP2CC24Q2RTYJRYLVP) | 23 dic · [a1ac7db7](https://stellar.expert/explorer/testnet/tx/a1ac7db7ed997ca94fa4380ba802a7d338fce26c1f1e7950baeb234936e2a512) |
| **Forecast** | Primera versión del mercado de planetas, con un bote común | Ya no: lo sustituye Market | [`CDMHXWUZ…6XET`](https://stellar.expert/explorer/testnet/contract/CDMHXWUZIOSU7SNWUS6O3YQXCHONOOAA7YQ3YGNL6UBC2OSJIXHC6XET) | 23 dic · [c341a3c2](https://stellar.expert/explorer/testnet/tx/c341a3c2711a2147606dda8d139d795d314f0e2cae4d72f76e80fa6b533b8d59) |
| **Conquest** | Resultados y premios del modo largo | Desplegado, todavía no | [`CDLYRDS5…MH4F`](https://stellar.expert/explorer/testnet/contract/CDLYRDS54S4JORCXDG2WEI4WQM2UHJNTWNPAWRWRM7OOYKNOH3UOMH4F) | 26 nov · [a220d2b9](https://stellar.expert/explorer/testnet/tx/a220d2b9417cc3abcfe6da761757c6fda1fae94364812f8a0635232f94467606) |
| **Armory** | Ítems, tienda y mercado entre jugadores | Desplegado, todavía no | [`CBTEP7D3…3SVD`](https://stellar.expert/explorer/testnet/contract/CBTEP7D3PBXYIU5NR5MVWZ5QYYMWWJVN2CY4JPZNTS5Q4YIKNAOD3SVD) | 26 nov · [bbad0ba0](https://stellar.expert/explorer/testnet/tx/bbad0ba01349acb65d72240c3d33a35eca1cc5b3ba3e9c28e941263901fb02d9) |
| **Vault** | Único emisor de LMN, MTL y NRG | Desplegado, todavía no | [`CDXT746J…PWOR`](https://stellar.expert/explorer/testnet/contract/CDXT746JJMMTC2ILHGC7WB2QZLXPW7FUABWCUQOF665KW7BRRMWHPWOR) | 26 nov · [9248460c](https://stellar.expert/explorer/testnet/tx/9248460c640dc91890e1e0d19bf9f450306b704bfb94ea38c897fc56cd74bcd7) |

## 2. Monedas

Ocho activos normales de Stellar, cada uno con su contrato (SAC), así que cualquier wallet los puede mostrar. Cómo se hicieron:

1. Una cuenta creada solo para emitirlos y un contrato por moneda.
2. Los 100 millones de STAR se crearon una sola vez: [40 millones](https://stellar.expert/explorer/testnet/tx/8146b6297a6cbd4d02c7dec0e8c09b4b1a6c2dceb8c89f4fa44815e25ac4d7c0) para el fondo de temporadas y [60 millones](https://stellar.expert/explorer/testnet/tx/09526c4b6e9e82fce929138be9358f5928cdc2907efa059b3318d91df25f2d55) para la tesorería. LMN, MTL y NRG empezaron con 1 millón cada una.
3. El permiso de crear más pasó a un contrato: Vault para LMN, MTL y NRG; Mine para los cuatro recursos.
4. Las dos cuentas emisoras se bloquearon para siempre (peso de la llave 0). Nadie, tampoco nosotros, puede crear monedas con ellas. [Primer bloqueo](https://stellar.expert/explorer/testnet/tx/9a4ff0dca96922dcfefb3851b55bb9421cf93208248090f6ca84abe736764ff7) · [segundo bloqueo](https://stellar.expert/explorer/testnet/tx/99511236c39ecfff523a64245cdd6191079c55ed57903e1e7d06aa79666ffd4e)

| Moneda | Para qué sirve | Quién puede crear más | Contrato (SAC) | Creación |
|---|---|---|---|---|
| **STAR** | Premios, tienda y cambios | Nadie: 100 millones, fijos · [bloqueo](https://stellar.expert/explorer/testnet/tx/9a4ff0dca96922dcfefb3851b55bb9421cf93208248090f6ca84abe736764ff7) | [`CAG6VJ3L…PY2N`](https://stellar.expert/explorer/testnet/contract/CAG6VJ3LZIPYEXYNGD5SYV3FPP4IHHU6HUWQTAYAFMVW7U7D7XWPPY2N) | 26 nov · [baa57593](https://stellar.expert/explorer/testnet/tx/baa57593f67fe8b03ab2bca2d0e5c891b082e6a0e46c90ff72361221c20cb6aa) |
| **LMN** | Fabricar | Solo Vault · [entrega](https://stellar.expert/explorer/testnet/tx/65fa767263f6633f13792e93f0b40697d656c5d3b2e7b5a5f2e7d949f6b7870b) | [`CA6AOE5T…VDZQ`](https://stellar.expert/explorer/testnet/contract/CA6AOE5TKWSWNWCUNK2XFQHOX4QZQQVAVZAMPWNJCAJQ5H6V4OQJVDZQ) | 26 nov · [d75944b6](https://stellar.expert/explorer/testnet/tx/d75944b67bccdf8c54a1b4d026a8b0022369977058d172c40061ccd5967468c2) |
| **MTL** | Fabricar | Solo Vault · [entrega](https://stellar.expert/explorer/testnet/tx/a9f3bd5b9769a31415603e761ff82a5e06845805d1b4b687793fd381f3f07401) | [`CD2I5LNY…BGUF`](https://stellar.expert/explorer/testnet/contract/CD2I5LNYRKQDJZULV3RC2QBCBUPM7MRHC4APJ4CONUTXSNCAHDHTBGUF) | 26 nov · [ad83019f](https://stellar.expert/explorer/testnet/tx/ad83019f4906ee3fb230293b2a6e1fd0fbe43ddcf688463dabffea28cbe87c57) |
| **NRG** | Fabricar | Solo Vault · [entrega](https://stellar.expert/explorer/testnet/tx/b6bec8ba5f1c61e5296b275fceeb04edbf4fb7d25e0ca86045026016f2af6f37) | [`CCKZMTUK…YFXZ`](https://stellar.expert/explorer/testnet/contract/CCKZMTUKMHSM5PXFJWFEGZ7SNGYRVJRBACJVMFPJNJDPDUUZ6LSKYFXZ) | 26 nov · [8d60fb8e](https://stellar.expert/explorer/testnet/tx/8d60fb8e5d2fa81bbcbea4958cebf82f4bf25bd1db075ffcff4525a44c74b433) |
| **LITHIUM** | Lo producen los planetas; robots y satélites lo queman | Solo Mine · [entrega](https://stellar.expert/explorer/testnet/tx/f30d8c40b786f250e1117f513f639d8adc2d3695e8de8bafe5ca23daa9677d90) | [`CAFNH3HP…3RSG`](https://stellar.expert/explorer/testnet/contract/CAFNH3HPLRHON2B2LYK5OI4KR36Y7XQZRJOGJXWP32L7AWTVO5Y23RSG) | 22 dic · [a77bf46c](https://stellar.expert/explorer/testnet/tx/a77bf46ca79cfdc75407fc6275eace2319f1ca436d6acbfeb19d53e44625a3cd) |
| **HELIUM3** | Lo producen los planetas; robots y satélites lo queman | Solo Mine · [entrega](https://stellar.expert/explorer/testnet/tx/eb3adb3d942336cb6e723b5d28cc98c10ed78629e46b18cb2abd543a29c9e20f) | [`CAG6UO4B…FMM3`](https://stellar.expert/explorer/testnet/contract/CAG6UO4BWLXPF6GGRPJS4CGYYRYOMUU6UFJXYGAIHPXGRQLX7NDOFMM3) | 22 dic · [9beac585](https://stellar.expert/explorer/testnet/tx/9beac585c3af3fe7aefb06303ddefe19466c26a840bc8d1608c124718eda44f8) |
| **TITANIUM** | Lo producen los planetas; robots y satélites lo queman | Solo Mine · [entrega](https://stellar.expert/explorer/testnet/tx/6021498c81d25170f7a0a8df1d5b5403898eadb50e823955722f6c92bbc97a88) | [`CBWUFF7U…35XE`](https://stellar.expert/explorer/testnet/contract/CBWUFF7UUVBDMRMYSM5MTETL5LVOXWMZEHX4ZISZUVBC55SJKM7635XE) | 22 dic · [0ce0b01e](https://stellar.expert/explorer/testnet/tx/0ce0b01e5e1ae2c1bbf2712e24476e54a5585872d37c5105afcd102ffae316b7) |
| **ICE** | Lo producen los planetas; robots y satélites lo queman | Solo Mine · [entrega](https://stellar.expert/explorer/testnet/tx/f68bd6e3e800b4cbfdf622c548d449c130e34df02ad354f6771d8a26e8d03d37) | [`CAI4XNFT…D5XR`](https://stellar.expert/explorer/testnet/contract/CAI4XNFTZTBF3MGO5HT3VRRAPHEMWIDK7WVE5SX3VPN5GRDPWWJKD5XR) | 22 dic · [36a1ee9e](https://stellar.expert/explorer/testnet/tx/36a1ee9ec0f8672c7313366225fe1eb64c23a0bba00e6a403dbab3aae32d9a15) |

Cuentas emisoras: [`GDEGPHV3…I2CC`](https://stellar.expert/explorer/testnet/account/GDEGPHV32I4T7AYDL4SQPNJK2XELGPMTSZ7PXBMAXGIYE3WZTWG7I2CC) (las cuatro primeras) · [`GATNCVKD…CTOA`](https://stellar.expert/explorer/testnet/account/GATNCVKDGZBQRSHGNKKQFPULGTF6FJSCRRPBQSP2OEEDFYEQZ5OKCTOA) (recursos). Los recursos son del juego: no representan materiales de verdad. Quién tiene cada moneda está en [Tokenomics](../README.md#tokenomics).

## 3. Mercados

Abrimos cuatro en [Soroswap](https://soroswap.finance) el 23 de diciembre de 2026 y un quinto, STAR / USDC, el 27. El contrato del mercado es de Soroswap; la primera liquidez salió de nuestra tesorería y fijó el precio de salida.

| Mercado | Lo que pusimos | Precio de salida | Dirección | Apertura |
|---|---|---|---|---|
| STAR / XLM | 2,000 STAR + 2,000 XLM | 1 XLM | [`CALAQ5WT…M45S`](https://stellar.expert/explorer/testnet/contract/CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S) | [414747d7](https://stellar.expert/explorer/testnet/tx/414747d7a6b004bb32bd34e7f5d6a0259e3f45e31fbc3ac15394cf1b5d24e6f0) |
| STAR / USDC (27 dic) | 4.078 STAR + 1.560 USDC | 0,3825 USDC | [`CBXAM5NR…L77W`](https://stellar.expert/explorer/testnet/contract/CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W) | [693b815a](https://stellar.expert/explorer/testnet/tx/693b815ab4c1ffa89fe7f5233c4a13ee5ac0aaf3bcd8cca49b60e0261ca104b3) |
| LMN / XLM | 15,000 LMN + 1,500 XLM | 0.10 XLM | [`CAYGIJS6…O2B6`](https://stellar.expert/explorer/testnet/contract/CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6) | [fe100db6](https://stellar.expert/explorer/testnet/tx/fe100db6d4fe8d03e9aa584eae50e4c0899577f9e35011a10528e2cd9c824d8e) |
| MTL / XLM | 10,000 MTL + 1,500 XLM | 0.15 XLM | [`CDA44KJM…GKLY`](https://stellar.expert/explorer/testnet/contract/CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY) | [b04c77b4](https://stellar.expert/explorer/testnet/tx/b04c77b44c0220b73ee063bd37a7035c215fcdc884c3b6eec47f3044f9e04ea5) |
| NRG / XLM | 6,000 NRG + 1,500 XLM | 0.25 XLM | [`CDJUBKLH…6VH5`](https://stellar.expert/explorer/testnet/contract/CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5) | [f32f9600](https://stellar.expert/explorer/testnet/tx/f32f9600e0114064dcfe84edc1b2d73e14921fea5691fad202dcd6a0c02ab0f8) |

El juego usa también el mercado USDC / XLM ([`CCBX3NZT…7RQS`](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS)), que ya existía. Si uno de los nuestros se aleja más de 2 % de su precio, Anchor lo devuelve mientras le dure la reserva.

También se pueden depositar USDC, XLM, CETES o TESOURO de prueba en un pool de Blend en testnet que acepta el USDC de Circle ([`CAPBMXIQ…5PRW`](https://stellar.expert/explorer/testnet/contract/CAPBMXIQTICKWFPWFDJWMAKBXBPJZUKLNONQH3MLPLLBKQ643CYN5PRW)) y pedir USDC de prueba con XLM de garantía, con la passkey y sin contrato nuestro de por medio. El pool no es nuestro; cuelga del respaldo 2.0 de Blend. Hasta el 27 de diciembre el juego usaba el pool 2.1 ([`CB3447A4…A52Q`](https://stellar.expert/explorer/testnet/contract/CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q)), y la ventana de Blend ofrece traer de vuelta lo que quedara allí. Pruebas desde cuentas desechables: [cambio de XLM a CETES](https://stellar.expert/explorer/testnet/tx/f85c2eb880f32d15481b373edf786f3d3d41f10da1541859580ab46f786dc5ab) · [depósito de USDC](https://stellar.expert/explorer/testnet/tx/f30bcbdc4343d36a830bdc5756f37b3f2157ed901373646bca6efc10b6fdf48d) · [garantía y préstamo](https://stellar.expert/explorer/testnet/tx/af0cb15d806e0daedfa72634688e5275c6b949c1395c6b324e8453972bb8ccd0) · [devolución](https://stellar.expert/explorer/testnet/tx/d88ead68a70711f6b1aae87d380caac6967372bbcd8df7bc7d788ec79fb9a21c).

En el mundo de Aquarius se usa su propio pool de XLM y AQUA en testnet ([`CCSXYUVL…VCRC`](https://stellar.expert/explorer/testnet/contract/CCSXYUVLYALKJGIIYMGYLZI447VS6TDWFTVDL43B4IKK2WERHLWUVCRC)), que cobra 0,30 % y reparte premios en AQUA mientras Aquarius los tenga programados. Pruebas desde una cuenta desechable el 28 de diciembre de 2026: [cambio de XLM a AQUA](https://stellar.expert/explorer/testnet/tx/e7d4085fcf70f6887577448f787a081d83ca5234f24cfc9af1f1bc74e46550d1) · [aporte](https://stellar.expert/explorer/testnet/tx/d7b71122446e2d22bb48841fac797848091de62b81ae7ba9904f0fa85afeab8a) · [cobro del premio](https://stellar.expert/explorer/testnet/tx/f8e40217b78db7e9a694cb96befc5c9fb5e3fe10d1c0f79c02e7d39ce84e8dd8) · [retiro](https://stellar.expert/explorer/testnet/tx/45c4570479f46525cee005cc7bce789ce4a11c8f3dcb69e98c3fbd6bc33e36c9).

En el mundo de DeFindex se usa su propia bóveda de XLM en testnet ([`CCLV4H7W…GFSF6`](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6)). Pruebas desde una cuenta desechable el 28 de diciembre de 2026: [depósito](https://stellar.expert/explorer/testnet/tx/4421ba48a041bad9c69a2a140821e08a70b97896474cfca6578bb16619056217) y [retiro](https://stellar.expert/explorer/testnet/tx/8a229bcabf142610f60c8840409d3fb1a5aadbca28f617d1ddd9212f371710b0). El mundo de Reflector solo lee precios de [`CCYOZJCO…JRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) y no envía transacciones.

## 4. USDC desde otras redes

Usamos [CCTP](https://developers.circle.com/cctp), de Circle: el USDC se destruye en la red de origen y se crea en Stellar. El puente no es nuestro y nadie guarda el dinero en medio. Lo nuestro es el cliente del juego, la dirección de depósito que se abre con la huella y terminar la transferencia si el jugador cierra la página.

- **Redes:** Polygon Amoy, Base, Ethereum, Arbitrum y OP Sepolia, Avalanche Fuji y Arc.
- **Contratos de Circle en Stellar:** forwarder [`CA66Q2WF…4VSZ`](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ) · transmitter [`CBJ6MTCK…VVJY`](https://stellar.expert/explorer/testnet/contract/CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY) · USDC [`CBIELTK6…DAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA)
- **Comprobante:** 20 USDC desde Arc, [quemados allá](https://explorer.testnet.arc.io/tx/0xcff96309098d2c0e86e1a36138cb57996daeed804bc5478716d94528e7a24d19) y [creados en Stellar](https://stellar.expert/explorer/testnet/tx/214f2a6790f7296042148ec600927681715aabe5d7c852bdda7045bcbaa86ac4). Qué redes se probaron, y cómo: [README](../README.es.md#usdc-desde-otras-redes).

## 5. Wallet del jugador

Cada jugador tiene su propia cuenta-contrato, cuya dueña es una passkey (huella, cara o llave física). El código de la cuenta es de OpenZeppelin, igual que los verificadores de firma; no los escribimos ni los desplegamos nosotros.

- **Una firma al día:** abre una sesión de 24 horas que solo puede llamar a Galaxy. Para mover dinero siempre se pide la huella.
- **Verificadores:** passkey [`CC7EKIHQ…OM3F`](https://stellar.expert/explorer/testnet/contract/CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F) · sesión [`CAAVTMCB…HKN4`](https://stellar.expert/explorer/testnet/contract/CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4)
- **Comprobante:** [un planeta conquistado con esa wallet](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc) · [un cambio firmado con la huella](https://stellar.expert/explorer/testnet/tx/7dba41bb2758840bd0cc2b93b5525e53b5d9abc834f355bb17ac06ddd107170e)

**Servicio para agentes.** Los pagos x402 llegan a [`GA5QL4EV…DDZX`](https://stellar.expert/explorer/testnet/account/GA5QL4EVEXBN3ZFKLY7RDK5GVYAQN32WAL76636ZGO35CG3H3PMQDDZX), creada el 29 de diciembre de 2026. Solo recibe, y su llave no está en el servidor. [Guía](API-PARA-AGENTES.md).

## 6. Cómo volver a desplegarlo

Con la CLI de Stellar y Rust, en la red de pruebas. Los scripts crean sus propias identidades de prueba. Van en este orden: cada uno necesita las direcciones de los anteriores, que se copian a [`deployment.testnet.json`](../game/src/chain/deployment.testnet.json).

| Paso | Comando | Qué crea |
|---|---|---|
| 1 | `infra/deploy.sh` | STAR, LMN, MTL, NRG, Armory, Conquest, Vault y el bloqueo del emisor |
| 2 | `stellar contract deploy` con `galaxy.wasm` (`--admin --catalog`), `duel.wasm` (`--galaxy --token --treasury`), `profile.wasm` | El mapa compartido, las apuestas y los perfiles |
| 3 | `GALAXY=C… ISSUER=… infra/deploy-mine.sh` | Mine y sus cuatro recursos |
| 4 | `SEND=1 infra/seed-dex.sh` | Los cinco mercados. El de STAR / USDC necesita antes USDC en la tesorería |
| 5 | `SEND=1 infra/deploy-rewards.sh` | Rewards y su fondo de premios |
| 6 | `SEND=1 infra/deploy-anchor.sh` | Anchor y su reserva |
| 7 | `SEND=1 infra/deploy-market.sh` | El mercado de planetas |
| 8 | `node infra/keep-alive.mjs status` | Nada: dice cuándo vence cada contrato y puede renovarlo |

## Lo que no está en la red

La tienda de ítems, los encargos, la fabricación y la Guerra total funcionan en el navegador. No hay auditoría independiente, no hay nada en la red principal y ninguna moneda tiene valor.
