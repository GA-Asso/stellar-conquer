# Mapa de contratos por actividad

[English](CONTRACT-MAP.md) · Direcciones completas, fecha de creación y cómo redesplegar: [Todo lo que pusimos en Stellar](EN-LA-RED.md)

Qué pasa en la red con cada cosa que se hace en el juego. Todo es **testnet**: las transacciones son reales y cualquiera puede comprobarlas, pero el dinero es de prueba y no vale nada. Comprobado contra la red el 28 de diciembre de 2026.

## 1. El juego: contratos nuestros

| En el juego | Contrato | Funciones que llama | Ejemplos |
|---|---|---|---|
| Conquistar un planeta | Galaxy [`CBSM…SK4Y`](https://stellar.expert/explorer/testnet/contract/CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y) | `start` · `conquer` · `resign` | [empezar](https://stellar.expert/explorer/testnet/tx/ac98228104f1dba54c2a31108342352820bcf31d3f75ced9a524898290be1017) · [conquistar](https://stellar.expert/explorer/testnet/tx/262b2bf135ba4dc0fc4ebe832446a318bbbae950ab5c5ac9ff29980cb0c1feab) |
| Premio por ganar | Rewards [`CAZF…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7) | `win` | [cobro del premio](https://stellar.expert/explorer/testnet/tx/6ac522e799b1d7de401fc2311f31736194a0c45f54a1f63ff00f71c9c3510642) |
| Pronósticos en una batalla en vivo, en XLM | Duel [`CAUK…75MH`](https://stellar.expert/explorer/testnet/contract/CAUKL27DXQJZE2A5Y33TQTEDNBGDTKGLT27QFJGJOCCPU5HC77DO75MH) | `open` · `bet` · `claim` | [abrir](https://stellar.expert/explorer/testnet/tx/ffb66e2036beaf543807b453ee04911970c1db40a3b473cb6da9fccc49119548) · [apostar](https://stellar.expert/explorer/testnet/tx/b7ec6bd6876c9d267304d748ba7a8a025e09c4b0bf9daf6e02f7ea107abb1e47) · [cobrar](https://stellar.expert/explorer/testnet/tx/374ed3a23f0c69c1252b5a96cd5b06641caeff7a54a9efb610eb21b07e9d5eee) |
| Los mismos pronósticos, en USDC | Duel [`CATW…7B5Z`](https://stellar.expert/explorer/testnet/contract/CATWSW7RFMATBKDFTQNTZB2EEJU7YIDUVO7SK2WETNLIXNRNRY7F7B5Z) | `open` · `bet` · `claim` | [abrir](https://stellar.expert/explorer/testnet/tx/a3b991cc2694e6b444ec7b58b70619f6a906f17d053e60f70686e069f789b394) · [apostar](https://stellar.expert/explorer/testnet/tx/8d199d55e86364691aeee9e51b566f9a5ef6dd0830557a61fe1023914be83683) · [cobrar](https://stellar.expert/explorer/testnet/tx/4ed21b255eddfa429d9d5bd114c96eb25fe80079fd0237de3a51cf1c98e1afd3) |
| Mercado de planetas (prediction market) | Market [`CDND…JJQZ`](https://stellar.expert/explorer/testnet/contract/CDNDPDCG5D33CINCNE6ALTR6BJKUAGA6UQMKAZMXOGTE6PT6OVR6JJQZ) | `open` · `trade` · `cancel` · `provide` · `withdraw` · `claim` | [abrir](https://stellar.expert/explorer/testnet/tx/e04a4d40a87fa206a2c1dafc40e87d09b535aee83768c2360a87c44863c9cdf5) · [comprar](https://stellar.expert/explorer/testnet/tx/bb6c305eb43cd4938c8ec63aa5d0cb2c24e8e62ef06fad3096504c69ec5fa845) · [cobrar](https://stellar.expert/explorer/testnet/tx/5d9f477932e49361f0fc4486ef5dbb2faa53edd37b6acba1d993ae05854131a8) |
| Apuestas de agentes | El mismo contrato Market. El [servicio para agentes](API-PARA-AGENTES.md) prepara la transacción y cobra con x402 en USDC o XLM | `trade` · `provide` · `open` · `claim` | [pago](https://stellar.expert/explorer/testnet/tx/25202a0190fe2eeecced8dc2291db77fbc6c3816a31d4e3e4a8323812541eec7) · [apuesta](https://stellar.expert/explorer/testnet/tx/ae071d098a510bd415fbdd9010cdd8f55f7a6e9c1a139ceaa8bdca912e026702) |
| Recursos, robots y satélites de «Mis planetas» | Mine [`CB2J…TJE7`](https://stellar.expert/explorer/testnet/contract/CB2JFFBUZKTFZQGLWC3NSA46D3MVAGAUKF2TH3FBJM65CDFX3QHRTJE7) | `mine` · `build` | [extraer](https://stellar.expert/explorer/testnet/tx/dd682b4478c6f259db5b499c811c47c1052458fb681aea345fb882536f67ed25) · [construir](https://stellar.expert/explorer/testnet/tx/9fcd4de2b5e713f34ad3f29b50865e8cf8d6cd6c2ae3ef18b3e4747d7261d85e) |
| Pagar en la tienda, el astillero, la fabricación o los encargos lo que falte del saldo del juego | Rewards [`CAZF…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7) | `spend` | [compra](https://stellar.expert/explorer/testnet/tx/8ef2ca73ef05c3731207275139805b8afd8bcdef2f8cb4af8abef322036df7d0) |
| Publicar o borrar el perfil | Profile [`CDFR…YLVP`](https://stellar.expert/explorer/testnet/contract/CDFRCGCZMWF3DD7BEPIAE6UXVDXLEHTRAB54RFEP2CC24Q2RTYJRYLVP) | `set` · `clear` | [publicar](https://stellar.expert/explorer/testnet/tx/aba533fe2a990b2fd4f0f41fafdda8ef4d62e656050ff47311cecdd9a752ea56) |
| Mantener el precio de las monedas del juego | Anchor [`CCPH…TP36`](https://stellar.expert/explorer/testnet/contract/CCPHHNU3GZGMZYWGORTFD65EYLKSHRANBBJS6YW7PMMP4DFCOJ4OTP36) | `settle` | [ajuste](https://stellar.expert/explorer/testnet/tx/d6f17eb61454405585d1e5e44fc7f82a8bcc4ea73568d7c42dd206b44b07462c) |

Duel, Market, Mine y Rewards le preguntan el resultado a **Galaxy**. Nadie, tampoco nosotros, les dice a mano quién ganó.

## 2. Los mundos y el DEX: contratos de otros proyectos

Usamos los suyos, sin ningún contrato nuestro en medio.

| En el juego | Contrato | Funciones que llama | Ejemplos |
|---|---|---|---|
| DEX, y cambios en los mundos de Soroswap, Blend y Etherfuse | Soroswap router [`CCJU…7BRD`](https://stellar.expert/explorer/testnet/contract/CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD) | `swap_exact_tokens_for_tokens` | [XLM a CETES](https://stellar.expert/explorer/testnet/tx/5572eb710b488a9026de0d480259492c87b42915b130fc91121cce41477d5aa0) · [XLM a STAR](https://stellar.expert/explorer/testnet/tx/7dba41bb2758840bd0cc2b93b5525e53b5d9abc834f355bb17ac06ddd107170e) |
| Depósito y préstamo en Blend | Blend pool [`CAPB…5PRW`](https://stellar.expert/explorer/testnet/contract/CAPBMXIQTICKWFPWFDJWMAKBXBPJZUKLNONQH3MLPLLBKQ643CYN5PRW) | `submit` | [depósito](https://stellar.expert/explorer/testnet/tx/f30bcbdc4343d36a830bdc5756f37b3f2157ed901373646bca6efc10b6fdf48d) · [préstamo](https://stellar.expert/explorer/testnet/tx/af0cb15d806e0daedfa72634688e5275c6b949c1395c6b324e8453972bb8ccd0) · [devolución](https://stellar.expert/explorer/testnet/tx/d88ead68a70711f6b1aae87d380caac6967372bbcd8df7bc7d788ec79fb9a21c) |
| Manantial de AQUA en Aquarius | Aquarius pool [`CCSX…VCRC`](https://stellar.expert/explorer/testnet/contract/CCSXYUVLYALKJGIIYMGYLZI447VS6TDWFTVDL43B4IKK2WERHLWUVCRC) | `swap` · `deposit` · `claim` · `withdraw` | [depósito](https://stellar.expert/explorer/testnet/tx/d7b71122446e2d22bb48841fac797848091de62b81ae7ba9904f0fa85afeab8a) · [premios](https://stellar.expert/explorer/testnet/tx/f8e40217b78db7e9a694cb96befc5c9fb5e3fe10d1c0f79c02e7d39ce84e8dd8) |
| Bóveda de XLM en DeFindex | DeFindex vault [`CCLV…FSF6`](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6) | `deposit` · `withdraw` | [depósito](https://stellar.expert/explorer/testnet/tx/4421ba48a041bad9c69a2a140821e08a70b97896474cfca6578bb16619056217) · [retiro](https://stellar.expert/explorer/testnet/tx/8a229bcabf142610f60c8840409d3fb1a5aadbca28f617d1ddd9212f371710b0) |
| Precios y «La última hora» en Reflector | Reflector [`CCYO…RN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) | `lastprice` · `prices` | Solo lee: no envía transacciones |
| Traer USDC de otras redes | Circle CCTP [`CA66…4VSZ`](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ) | `mint_and_forward` | [20 USDC desde Arc](https://stellar.expert/explorer/testnet/tx/214f2a6790f7296042148ec600927681715aabe5d7c852bdda7045bcbaa86ac4) |

- **Varial:** la forja crea una cuenta real en testnet; el sello firma y comprueba de verdad en el navegador, pero no envía nada.
- **MoneyGram:** «El barco de los cinco segundos» envía un pago real de XLM entre dos cuentas desechables. No pasa por MoneyGram.
- **Monedas de Etherfuse:** CETES [`CC72F57Y…YHIC`](https://stellar.expert/explorer/testnet/contract/CC72F57YTPX76HAA64JQOEGHQAPSADQWSY5DWVBR66JINPFDLNCQYHIC) y TESOURO [`CCKA3OUW…WBEE`](https://stellar.expert/explorer/testnet/contract/CCKA3OUWLZPX3YT335UNHIFMKSYA37M66VKGD5XZOX4BA4IKTYP4WBEE) son las de prueba que emite su cuenta de testnet. Sus pools de Soroswap con USDC: [`CD2TAYCQ…76H2`](https://stellar.expert/explorer/testnet/contract/CD2TAYCQZEY7U5CTUOV5QSGWHJNN4ZRPRUSMN2KRM2ZE6ZGX5TNU76H2) y [`CCUYVUS4…7WUH`](https://stellar.expert/explorer/testnet/contract/CCUYVUS4S3HTQ55GRA2NWXQTXWDXWSNVG2LEXQN5EIYJ3WIZAJTF7WUH).
- **Los precios de Blend** salen del oráculo al que apunta su pool, [`CCBTMXJW…4QLE`](https://stellar.expert/explorer/testnet/contract/CCBTMXJW4BCEX2YCCOHQ5RX2C5CS6U4FZAYXFAL7LCB7GSAIHYVW4QLE).
- **AQUA** es la moneda de prueba de Aquarius, [`CDNVQW44…RRUE`](https://stellar.expert/explorer/testnet/contract/CDNVQW44C3HALYNVQ4SOBXY5EWYTGVYXX6JPESOLQDABJI5FC5LTRRUE).

## 3. Lo que no toca la red

- **Guerra total:** se juega entera en el navegador y da rango, insignias y recursos dentro del juego. Conquest, Armory y Vault se hicieron para este modo; están desplegados y probados, pero **el juego todavía no los llama**. Solo hay transacción si compras algo y te falta saldo (`spend`, arriba).
- **Batalla rápida y entrenamiento** sin wallet, encargos, fabricación, misiones y naves guardadas.
- **En los mundos:** todo lo que el juego llama simulación, como la máquina del tiempo, las votaciones o la balanza de los bonos, y los juegos de correr, volar y responder.

## 4. La wallet

Cada jugador tiene su propia cuenta-contrato, que se abre con huella. El código es de OpenZeppelin (`c514d35e…`), así que en el explorador aparece como una dirección que empieza por `C`. La comisión la paga una cuenta desechable (`G…`) que crea el navegador: por eso en cada transacción se ve una `G…` que la envía y una `C…` que mueve el dinero.

## 5. Compruébalo

```bash
cd game && pnpm install
pnpm check:testnet           # solo lee: direcciones, conexiones, monedas y contratos ajenos
pnpm check:testnet --build   # además compila los contratos y compara el código (pide Rust 1.93.1 y la CLI 30 de Stellar)
pnpm e2e:duel                # una apuesta en XLM de principio a fin, con cuentas desechables, en 40 segundos
```

La comparación del código ignora solo la sección donde las herramientas anotan su versión. Casi todos los contratos se compilaron con la CLI 25.1 sin optimizar, y Market con la 30.1 optimizado, así que se prueban las dos formas. Armory es la excepción: en la red sigue su versión anterior.

## Preguntas que suelen hacer

- **¿Por qué el router de Soroswap tiene tantas transacciones?** Es el contrato oficial y lo comparte todo el mundo en testnet. Las del juego son las que entregan a la wallet `C…` del jugador; tras cada cambio, el juego enseña el enlace a la suya.
- **¿Quién decide quién ganó?** Galaxy, que vuelve a jugar la batalla con las órdenes recibidas.
- **¿El mercado de predicciones usa un oráculo?** No. Mira en Galaxy quién tiene el planeta cuando se cierra.
- **¿Pueden crear más STAR?** No: son 100 millones y la cuenta emisora está bloqueada.
- **¿Hay auditoría?** No. Hay una [revisión propia](CONTRATOS.md), con sus hallazgos. Por eso está en testnet.
