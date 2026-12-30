<div align="center">

[English](README.md) · **Español**

<img src="docs/img/logo.png" width="220" alt="Logo de Stellar Conquer: casco de guerrero con cuernos y una órbita dorada alrededor">

# Stellar Conquer

**Elige un bando y conquista el ecosistema Stellar.**

Un universo 3D donde cada planeta es un proyecto real de Stellar. Se conquista en batallas de 3 a 5 minutos
que un contrato de Soroban vuelve a jugar antes de cambiar el dueño en un mapa compartido por todos.

[**Jugar ahora**](https://stellar-conquer.vercel.app) · [**Recorrido rápido**](https://stellar-conquer.vercel.app/?tour) ·
[**Ver el video**](https://youtu.be/jnTzWYKCkjE) ·
[El universo](#el-universo) ·
[Conquista](#conquistar-un-planeta) ·
[Guerra total](#la-frontera-estrategia-en-tiempo-real) ·
[Arquitectura](#arquitectura) ·
[Edificios](#edificios-de-la-estación) ·
[Para la comunidad](#qué-aporta-a-la-comunidad-de-stellar) ·
[En Stellar](#en-stellar-de-un-vistazo) ·
[Contratos](#contratos-desplegados-en-testnet)

[![Pruebas](https://github.com/GA-Asso/stellar-conquer/actions/workflows/tests.yml/badge.svg)](https://github.com/GA-Asso/stellar-conquer/actions/workflows/tests.yml)

[![Video demo de Stellar Conquer, en inglés](docs/img/video.jpg)](https://youtu.be/jnTzWYKCkjE)

![Portada](docs/img/landing.jpg)

![Menú de entrada](docs/img/menu.jpg)

</div>

## En un minuto

| Si quieres… | Entra aquí |
|---|---|
| Jugar sin wallet | [Recorrido rápido](https://stellar-conquer.vercel.app/?tour), cinco paradas |
| Ver la idea en su mejor momento | [El mundo de Blend](https://stellar-conquer.vercel.app/?mundo=blend): un laboratorio donde los frascos se llenan con intereses reales de un pool de Blend en testnet |
| Hacerlo todo en la red | [Ruta guiada](https://stellar-conquer.vercel.app/?ruta), unos 15 minutos: wallet, pronóstico, conquista y cobro |
| Comprobar una victoria | [Un planeta conquistado con wallet de huella](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc) |
| Comprobar cada afirmación | [Evidencia, pregunta por pregunta](docs/EVIDENCIA.md), con lo que sigue flojo. Un comando hace las comprobaciones: `cd game && pnpm install && pnpm verify` |
| Saber quién paga y qué sigue | [Modelo de negocio](#modelo-de-negocio) · [Hoja de ruta a mainnet](docs/HOJA-DE-RUTA.md) |
| Leer los contratos | [Mapa de contratos por actividad](docs/MAPA-DE-CONTRATOS.md) · [Todo lo que hay en Stellar](docs/EN-LA-RED.md) · [Arquitectura y revisión de seguridad](docs/CONTRATOS.md) · [Modelo de amenazas](docs/MODELO-DE-AMENAZAS.md) |
| Apostar desde un programa o un agente de IA | [Mercado de predicciones para agentes](docs/API-PARA-AGENTES.md): `cd game && pnpm agent --open soroban-domains` |

## En Stellar, de un vistazo

**10 contratos propios · 8 monedas · 5 pools de liquidez · apuestas en XLM y USDC · contratos de [otros 8 proyectos de Stellar](#contratos-de-otros-proyectos) · USDC desde otras redes.** Todo en testnet, con monedas sin valor. Cada fila trae una transacción que puedes abrir.

| En el juego | En Stellar | Comprobante |
|---|---|---|
| **Conquistar un planeta** | El contrato **Galaxy** repite la batalla entera y solo entonces cambia el dueño | [conquista](https://stellar.expert/explorer/testnet/tx/262b2bf135ba4dc0fc4ebe832446a318bbbae950ab5c5ac9ff29980cb0c1feab) |
| **Apostar en una batalla en vivo** | **Duel** guarda las apuestas en XLM o USDC y paga a quien acertó. Sin oráculo: le pregunta a Galaxy | [apuesta](https://stellar.expert/explorer/testnet/tx/b7ec6bd6876c9d267304d748ba7a8a025e09c4b0bf9daf6e02f7ea107abb1e47) · [cobro](https://stellar.expert/explorer/testnet/tx/374ed3a23f0c69c1252b5a96cd5b06641caeff7a54a9efb610eb21b07e9d5eee) |
| **Comprar el futuro de un planeta** | **Market**: mercado de predicciones con libro de órdenes y AMM en un contrato; decide Galaxy | [compra](https://stellar.expert/explorer/testnet/tx/bb6c305eb43cd4938c8ec63aa5d0cb2c24e8e62ef06fad3096504c69ec5fa845) · [cobro](https://stellar.expert/explorer/testnet/tx/5d9f477932e49361f0fc4486ef5dbb2faa53edd37b6acba1d993ae05854131a8) |
| **Dejar que un agente apueste** | Un servicio de pago para programas: cobra con **x402** y entrega una apuesta en Market sin firmar, que el agente revisa y firma. [Cómo funciona](docs/API-PARA-AGENTES.md) | [pago](https://stellar.expert/explorer/testnet/tx/25202a0190fe2eeecced8dc2291db77fbc6c3816a31d4e3e4a8323812541eec7) · [apuesta](https://stellar.expert/explorer/testnet/tx/ae071d098a510bd415fbdd9010cdd8f55f7a6e9c1a139ceaa8bdca912e026702) |
| **Ganar monedas** | **Rewards** paga cada victoria una vez, y solo si Galaxy la confirma | [premio](https://stellar.expert/explorer/testnet/tx/6ac522e799b1d7de401fc2311f31736194a0c45f54a1f63ff00f71c9c3510642) |
| **Hacer producir tus planetas** | **Mine** emite cuatro recursos y los quema para hacer robots y satélites | [extraer](https://stellar.expert/explorer/testnet/tx/dd682b4478c6f259db5b499c811c47c1052458fb681aea345fb882536f67ed25) · [construir](https://stellar.expert/explorer/testnet/tx/9fcd4de2b5e713f34ad3f29b50865e8cf8d6cd6c2ae3ef18b3e4747d7261d85e) |
| **Tener las monedas del juego** | STAR, LMN, MTL, NRG y cuatro recursos son activos de Stellar. De STAR hay 100 millones fijos; las dos cuentas emisoras están bloqueadas | [bloqueo](https://stellar.expert/explorer/testnet/tx/9a4ff0dca96922dcfefb3851b55bb9421cf93208248090f6ca84abe736764ff7) |
| **Cambiar monedas** | Cinco pools de Soroswap abiertos por nosotros; **Anchor** devuelve cuatro a su precio | [cambio](https://stellar.expert/explorer/testnet/tx/7dba41bb2758840bd0cc2b93b5525e53b5d9abc834f355bb17ac06ddd107170e) · [ajuste](https://stellar.expert/explorer/testnet/tx/d6f17eb61454405585d1e5e44fc7f82a8bcc4ea73568d7c42dd206b44b07462c) |
| **Usar DeFi dentro de un mundo** | Movimientos reales en Blend, Soroswap, Aquarius y DeFindex, y precios en vivo de Reflector | [préstamo en Blend](https://stellar.expert/explorer/testnet/tx/af0cb15d806e0daedfa72634688e5275c6b949c1395c6b324e8453972bb8ccd0) · [premios en AQUA](https://stellar.expert/explorer/testnet/tx/f8e40217b78db7e9a694cb96befc5c9fb5e3fe10d1c0f79c02e7d39ce84e8dd8) · [depósito en DeFindex](https://stellar.expert/explorer/testnet/tx/4421ba48a041bad9c69a2a140821e08a70b97896474cfca6578bb16619056217) |
| **Traer USDC de otra red** | CCTP de Circle. Transferencias reales desde Arc, Base, Arbitrum, Polygon y OP; Ethereum y Avalanche, solo simuladas | [20 USDC desde Arc](https://stellar.expert/explorer/testnet/tx/214f2a6790f7296042148ec600927681715aabe5d7c852bdda7045bcbaa86ac4) |
| **Jugar sin frase semilla** | Una cuenta inteligente que se abre con passkey, y una sesión de 24 horas que solo puede llamar a Galaxy | [conquista con ella](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc) |

Siete de los diez contratos mueven el juego hoy. Los otros tres (Conquest, Armory y Vault) están desplegados y probados, pero el juego aún no los llama.
Todas las direcciones: [Todo lo que hay en Stellar](docs/EN-LA-RED.md). Qué contrato usa cada actividad: [Mapa de contratos](docs/MAPA-DE-CONTRATOS.md).

### Compruébalo tú

Sin variables de entorno, llaves ni cuentas. Hace falta Node 22.12 o posterior y pnpm; empieza con `cd game && pnpm install`.

| Pregunta | Comando | Tiempo |
|---|---|---|
| Todo lo que no pide llaves, de una vez | `cd game && pnpm verify` | menos de un minuto; la primera vez, unos más |
| ¿Compila y pasa sus pruebas? | `cd game && pnpm test && pnpm build` (260 pruebas) | menos de un minuto |
| ¿Los contratos pasan las suyas? | `cd contracts && cargo test` (104 pruebas, pide Rust) | unos minutos la primera vez |
| ¿Existen las direcciones y se apuntan entre sí? | `cd game && pnpm check:testnet` | segundos |
| ¿El código publicado es el de este repositorio? | `cd game && pnpm check:testnet --build` (pide Rust 1.93.1 y la CLI 30 de Stellar) | cerca de un minuto |
| ¿Las apuestas pagan de verdad? | `cd game && pnpm e2e:duel`: dos cuentas nuevas de testnet apuestan una contra otra y quien acierta cobra | 40 segundos |
| ¿El contrato rechaza una victoria falsa? | `cd game && pnpm e2e:battle`: una cuenta nueva pide la victoria sin jugar, se la niegan, juega la batalla y conquista el planeta | 3 a 5 minutos |

Las dos últimas crean cuentas desechables con Friendbot y envían transacciones reales a testnet; no piden wallet. Más detalle para quien evalúa y para asistentes de código, en inglés: [AGENTS.md](AGENTS.md).

## Qué es

Un solo camino, de menos a más:

1. **Explora.** Vuela entre 878 proyectos de Stellar repartidos en galaxias.
2. **Conquista un planeta.** Una batalla rápida. Si ganas, el contrato **Galaxy** (testnet) repite la partida
   entera con tus órdenes y solo entonces el planeta cambia de dueño para todos los jugadores.
3. **Guerra total en la Frontera.** La partida larga: base, flota, colosos y el Núcleo rival.

### Aterriza y aprende

Ocho de los proyectos grandes tienen un mundo que se recorre a pie: **Blend, Soroswap, Aquarius, DeFindex, Reflector, Freighter
(ahora Varial), MoneyGram y Etherfuse**. La nave atraviesa la atmósfera, se abre la rampa y bajan los robots.
Después exploras a tu aire. Cuatro torres cuentan los pasos de cómo funciona de verdad ese proyecto y solo se encienden en el
orden correcto. Los cristales dorados que flotan guardan datos del proyecto, tomados del directorio de Raven. Un letrero junto a la
pista enseña el logo oficial del proyecto, sin alterar, solo para decir de quién es el mundo.

![Seis de los ocho mundos: Blend, Aquarius, Varial (antes Freighter), Soroswap, Etherfuse y Reflector](docs/img/worlds.jpg)

| Mundo | Real en testnet, desde dentro del mundo | Simulaciones y juegos |
|---|---|---|
| **Blend** | Depositar, pedir prestado, devolver y cambiar con USDC de prueba de Circle, XLM, CETES o TESOURO | Pools aislados, subastas, máquina del tiempo |
| **Soroswap** | Cambiar entre cuatro monedas; reservas y rutas leídas en vivo | Pool que se inclina, tren de todo o nada |
| **Aquarius** | Cambiar, aportar liquidez, cobrar premios en AQUA y retirar | Votos de premios, bloqueo de ICE |
| **DeFindex** | Depositar en la bóveda de XLM y retirar | Estrategias, participaciones, puestos |
| **Reflector** | Precios y última hora del oráculo, leídos en vivo | Votación de nodos, espejos |
| **Varial** (antes Freighter) | Crear un par de llaves real y su cuenta | Comprobar firmas, engaños, frase de recuperación |
| **MoneyGram** | Un pago real de XLM entre dos cuentas desechables; no pasa por MoneyGram | Ventanilla de efectivo, memos, casetas de cambio |
| **Etherfuse** | Cambiar XLM por CETES o TESOURO de prueba | Jardín de bonos, balanza del respaldo, galería |

Cada simulación lo dice en pantalla. Cada movimiento real que envía una transacción enseña su enlace. Qué se puede hacer en cada mundo, uno por uno: **[Los ocho mundos](docs/MUNDOS.md)**.

Se entra con **Explorar** y luego **Aterrizar**, que deja elegir entre los ocho, o directo a uno: [Blend](https://stellar-conquer.vercel.app/?mundo=blend).

### Qué es real y qué es simulado

| Parte | Estado |
|---|---|
| Conquista de planetas y mapa compartido | **Real en testnet**, contrato [Galaxy](https://stellar.expert/explorer/testnet/contract/CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y) |
| Clasificación | **Real en testnet**: victorias y planetas leídos de Galaxy. Salen quienes tienen algún planeta ahora, y tú |
| Nombre y bio del perfil | Se guardan en tu navegador. **Reales en testnet** si decides publicarlos: [`CDFRCGCZ…YLVP`](https://stellar.expert/explorer/testnet/contract/CDFRCGCZMWF3DD7BEPIAE6UXVDXLEHTRAB54RFEP2CC24Q2RTYJRYLVP) |
| Datos de los proyectos | **Reales**, instantánea de Stellar Scout |
| Mundos que se recorren a pie | **Funcionan en el navegador**. Los pasos se escribieron con la documentación pública de cada proyecto; los paisajes son inventados. El STAR que pagan lo cuenta el navegador |
| Wallet del jugador | **Real en testnet**: cuenta-contrato de OpenZeppelin controlada con una passkey. Friendbot le da XLM de prueba |
| Duelos en vivo | **Reales en testnet**, contrato Duel [`CAUKL27D…75MH`](https://stellar.expert/explorer/testnet/contract/CAUKL27DXQJZE2A5Y33TQTEDNBGDTKGLT27QFJGJOCCPU5HC77DO75MH). Se apuesta XLM o USDC de prueba, sin valor. La versión en USDC es [`CATWSW7R…7B5Z`](https://stellar.expert/explorer/testnet/contract/CATWSW7RFMATBKDFTQNTZB2EEJU7YIDUVO7SK2WETNLIXNRNRY7F7B5Z) |
| Mercado de planetas | **Real en testnet**, con XLM de prueba sin valor: [`CDNDPDCG…JJQZ`](https://stellar.expert/explorer/testnet/contract/CDNDPDCG5D33CINCNE6ALTR6BJKUAGA6UQMKAZMXOGTE6PT6OVR6JJQZ) |
| Servicio para agentes | **Real en testnet**: los pagos x402 y las apuestas se liquidan en Stellar. El agente incluido es una demostración y la estimación de cada planeta es una fórmula sencilla. Corre en nuestro servidor, que no guarda llaves |
| Recursos espaciales, robots y satélites | **Tokens reales en testnet**, emitidos por [`CB2JFFBU…TJE7`](https://stellar.expert/explorer/testnet/contract/CB2JFFBUZKTFZQGLWC3NSA46D3MVAGAUKF2TH3FBJM65CDFX3QHRTJE7). Son del juego: no representan litio, satélites ni robots de verdad y nada los respalda |
| USDC desde otras redes | **Real en redes de prueba** con CCTP de Circle. Transferencia completa probada desde Arc; ver [qué se probó](#usdc-desde-otras-redes) |
| Comisiones de red | En testnet las paga una cuenta de gas desechable que crea el navegador. En mainnet haría falta un relayer con servidor; todavía no existe |
| DEX | **Real en testnet**: cambios en Soroswap firmados con la passkey. Ver [los mercados](#un-dex-real) |
| Cambio, depósito y préstamo en el mundo de Blend | **Reales en testnet**: en el pool de Blend que acepta el USDC de Circle, firmados con la passkey. Las bajadas de precio y subastas de su mundo son simuladas |
| Premios por conquistar | **Reales en testnet**: 10 STAR, 20 LMN, 20 MTL y 10 NRG por cada victoria comprobada por Galaxy. Los paga [`CAZFCGUV…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7) |
| Lo demás que ganas (estaciones, encargos, Guerra total) | **Se queda en el juego.** Lo cuenta el navegador, así que no se puede comprobar: sirve para comprar y fabricar ítems, pero nunca llega a tu wallet. La Guerra total no paga STAR; da rango, insignias y recursos para fabricar, y todo se guarda en tu navegador |
| Tienda, Astillero, encargos, fabricación y Guerra total | **Funcionan en el navegador**, ítems y naves incluidos. Si no te alcanza con lo ganado en el juego, el resto se paga desde tu wallet con una transacción real. Los contratos Conquest, Armory y Vault están en testnet, pero el juego todavía no los llama |
| Sin wallet o sin conexión | Se juega igual, como práctica: la conquista solo se guarda en el navegador |

| Vista | |
|---|---|
| ![Batalla rápida](docs/img/conquista.jpg) **Batalla por un planeta.** Cada mundo del tablero es un proyecto real. | ![Combate en la guerra total](docs/img/combate.jpg) **Guerra total.** Colosos, fragatas de anillos y fortalezas. |
| ![Base completa](docs/img/base.jpg) **Tu estación**, módulo a módulo. | ![Pantalla de carga](docs/img/carga.jpg) **Abrir una batalla** es una transacción: la red sortea el mapa. |
| ![Clasificación](docs/img/leaderboard.jpg) **Clasificación.** Victorias comprobadas por Galaxy y planetas de cada jugador. Varias wallets son pruebas nuestras. | ![Perfil](docs/img/profile.jpg) **Perfil (P).** Nombre, bio corta, rango, planetas, recursos y objetos. Si lo publicas con tu huella, todos ven tu nombre en la clasificación. |

Límite conocido: el contrato comprueba que las órdenes ganan la batalla, no que las haya dado una persona.
Un bot podría buscar una partida ganadora.

El universo y la Frontera comparten una misma economía:

| | Universo Stellar | La Frontera |
|---|---|---|
| **Género** | Mundo abierto y exploración | Estrategia en tiempo real (RTS) |
| **Qué haces** | Pilotas una nave entre 11 galaxias, descubres proyectos reales del ecosistema, cambias en el DEX y compras en el mercado | Recolectas, acoplas módulos a tu estación, armas tu flota, comercias en el Mercado Central y derribas el Núcleo rival |
| **On-chain** | Ítems y mercado (**Armory**), recursos que se negocian en el DEX nativo | Resultados verificables y recompensas en STAR (**Conquest**), liquidación de recursos (**Vault**) |

Lo que lo hace distinto:

- **Ecosistema real.** 897 proyectos de Stellar, con su financiación del SCF, su TVL y sus
  auditorías, vienen de Stellar Scout, la misma fuente que usa Raven. `pnpm snapshot` los refresca
  (última vez, el 28 de diciembre de 2026).
- **La red hace el trabajo pesado.** STAR y los recursos son activos clásicos de Stellar: se negocian en el
  DEX y los pools AMM nativos y se ven en cualquier wallet. Hay nueve contratos Soroban propios.
- **Resultados verificables.** En la conquista de planetas no hay árbitro: el contrato simula la batalla
  completa. En la guerra total, demasiado larga para un contrato, el diseño prevé un verificador que firme el
  resultado y una ventana de disputa; el contrato está listo y el servicio verificador aún no existe.
- **Se aprende jugando.** Ledgers, quórum, anclas, Soroban u Horizon no son palabras sueltas: son
  mecánicas del juego, y cada una se comporta como su versión real.

## Qué hay de nuevo

- **El contrato arbitra una batalla en tiempo real.** Galaxy repite de 3 a 5 minutos de órdenes, rival incluido, en una transacción. Sin pruebas de conocimiento cero, sin servidor y sin un marcador en el que haya que confiar.
- **Puedes jugar por el resultado que compraste.** El mercado se decide por quién tiene el planeta, y cualquiera puede ir a tomarlo.
- **Un directorio que se juega.** Para conquistar un planeta conoces el proyecto que hay detrás, y en ocho mundos usas el protocolo de verdad.

**Lo que ya existe.** Buscamos con Raven proyectos de hackathons anteriores de Stellar el 28 de diciembre de 2026. Los más cercanos: juegos de estrategia que prueban las jugadas con conocimiento cero, como [HeistDuel](https://dorahacks.io/buidl/39901);
mercados de predicciones sobre hechos del mundo real, como [KALE-ndar](https://dorahacks.io/buidl/32678); un mapa visual del ecosistema, [Stellar Map](https://dorahacks.io/buidl/38216); y un juego espacial que enseña a escribir contratos, [Stellar Odyssey](https://dorahacks.io/buidl/25331).
En este mismo hackathon, [Run It Back](https://dorahacks.io/buidl/56492) y [Orbit Merge](https://dorahacks.io/buidl/54643) también repiten la partida del jugador en un contrato, con niveles de plataformas y un rompecabezas tipo 2048, y
[Stellar Conquest](https://dorahacks.io/buidl/56170), que no tiene relación con nosotros, y [Crownward](https://dorahacks.io/buidl/57015) son juegos de territorio con el combate en la red.
Fuera de los hackathons, Stellar ya financió [Warmancer](https://lumenloop.com/projects/warmancer), un juego de estrategia gratuito, y [Dogstar](https://lumenloop.com/projects/dogstar), que enseña DeFi jugando.
Así que repetir una partida en un contrato no es solo nuestro. Lo que no encontramos en otro es la combinación: una batalla en tiempo real contra un rival que el contrato repite, un mercado que se decide con ella y un mapa de proyectos reales cuyos protocolos puedes usar. Una búsqueda puede dejarse algo fuera.

## Modelo de negocio

**Quién paga:** los proyectos del mapa. Necesitan que desarrolladores y usuarios los encuentren, y aquí visitarlos es parte del juego.
**Quién juega gratis:** todos. Jugar nunca exige dinero.

| Ingreso | Quién paga | Estado |
|---|---|---|
| **Planetas patrocinados.** Un proyecto pone un premio sobre su propio planeta y los jugadores compiten por él | Proyectos del ecosistema | **El contrato funciona en testnet**: cualquiera puede abrir un mercado sobre su planeta con `open` en Market, poniendo la liquidez. Vender campañas, con precio e informe de visitas, es el siguiente paso |
| **2 % del lado que pierde** en duelos y **1 % de cada operación** en los mercados de planetas | Jugadores que apuestan | **Funciona en testnet**: los contratos lo envían a la tesorería |
| **Respuestas de pago para agentes**: 0.01 USDC por análisis o apuesta preparada, con x402 | Quien maneja el agente | **Funciona en testnet**. Nadie fuera del equipo lo ha usado todavía |
| **0,30 % por cambio** en los mercados de STAR, LMN, MTL y NRG | Jugadores que cambian monedas | **Funciona en testnet**: la tesorería puso casi toda esa liquidez, así que recibe casi toda la comisión. El mercado de USDC no es nuestro |
| **Cosméticos y pase de temporada**, con precio en USDC | Jugadores | **Plan.** Hoy la tienda cobra STAR: la mitad se quema, el resto vuelve al fondo de premios y nosotros no nos quedamos nada |

**Para qué sirve el USDC.** Es la puerta de entrada del dinero: el jugador lo trae desde otra red, compra STAR en la tienda o lo apuesta.
Los cosméticos nunca cambian quién gana una conquista.

Nada de esto ha generado dinero real: todo corre con monedas de prueba. Las apuestas reales necesitarían licencia en cada país y
vender STAR, una revisión legal; por eso van primero los planetas patrocinados y los cosméticos.

## Tokenomics

Saldos leídos de Stellar testnet el 23 de diciembre de 2026. El juego los enseña en vivo: abre el DEX (tecla X) y elige **Oferta y reparto**.

| Quién lo tiene | STAR | LMN | MTL | NRG |
|---|---|---|---|---|
| Tesorería (una sola llave del equipo) | 59.846.084 | 684.900 | 689.900 | 694.000 |
| Fondo de temporadas (contrato Conquest; el juego aún no lo usa) | 40.000.040 | 0 | 0 | 0 |
| Premios (contrato Rewards) | 99.949 | 199.950 | 199.980 | 199.990 |
| Reserva del precio (contrato Anchor) | 48.821 | 99.184 | 100.000 | 100.000 |
| Mercados en Soroswap | 2.002 | 15.001 | 9.929 | 6.000 |
| Jugadores y wallets de prueba | unos 3.010 | unos 950 | unos 210 | unos 20 |
| **Existen hoy** | **99.999.909** | **999.980** | **1.000.020** | **1.000.010** |

**Lo que guarda cada mercado:** 2.002 STAR y 2.006 XLM · 15.001 LMN y 1.500 XLM · 9.929 MTL y 1.511 XLM · 6.000 NRG y 1.500 XLM.
El mercado USDC / XLM ya existía en Soroswap y no es nuestro.

- **La oferta de STAR es fija.** Se crearon 100 millones al principio: 60 para la tesorería y 40 para el fondo de temporadas. La cuenta
  emisora está bloqueada y nadie puede crear más. Solo puede bajar: se quema la mitad de cada compra pagada desde una wallet.
- **LMN, MTL y NRG no tienen un máximo fijo.** Solo el contrato Vault puede crear más, hasta 50.000 de cada una al día. El juego aún no lo llama.
- **Cómo llegan a los jugadores:** ganando (Rewards, con un tope de 5.000 STAR y 20.000 de cada otra moneda al día entre todos) o comprándolas en el DEX.
- **Cómo salen:** tienda, Astillero (cinco naves que se compran con lo ganado), fabricación y encargos. La mitad del STAR se quema y el resto vuelve al fondo de premios.
- **Precio estable.** El [contrato Anchor](docs/CONTRATOS.md#anchor) devuelve cada mercado a su precio cuando se aleja más de un 2 %:
  STAR 1, LMN 0,10, MTL 0,15 y NRG 0,25 XLM. El precio es en XLM, no en dólares, y aguanta mientras dure la reserva.

**Lo que falta.** El proyecto controla casi todo: no hubo venta ni reparto a personas. La tesorería tiene una sola llave y ningún
calendario de entrega. Antes de usar dinero real harían falta varias firmas y reglas públicas para el equipo, la comunidad y la liquidez.

## El universo

![El universo desde detrás de la nave](docs/img/universo.jpg)

Pilotas la nave o pulsas **Siguiente objetivo** y va sola: primero a los ocho mundos gigantes y, ya explorados, al planeta más fácil de conquistar. Al llegar entra en órbita sin detenerse. Hay tres vistas (tecla **V**): detrás de la nave, dentro de la cabina y el
mapa entero. La mira dice qué planeta tienes delante; con **Ir** vuelas hasta él. Los
planetas giran en órbitas alrededor del centro de su galaxia, cada una con su inclinación, y la nave viaja con el que visitas. El piloto automático rodea lo que haya en medio por el lado más corto, sea arriba, abajo o de costado. El primer vuelo enseña un movimiento cada vez.

![La cabina](docs/img/cabina.jpg)

En el **Astillero** (tecla N) hay cinco naves más, que se compran con lo ganado jugando:

![El Astillero, con la nave en 3D y sus precios](docs/img/astillero.jpg)

![Entrada del comandante](docs/img/comandante.jpg)

Al elegir bando, tu comandante hace su entrada: Zenit, Magnar o Aurum. Dura unos segundos y se puede saltar.

![Salida del hangar](docs/img/salida.jpg)

Un robot mira los mundos desde el Observatorio, baja al hangar y arranca tu nave desde la cabina; la cámara sigue detrás de la
nave hasta que tomas el mando (se puede saltar). Visitar un proyecto no paga: el premio está en conquistarlo. Con **Enviar exploradores** (tecla E) salen cuatro naves que escanean planetas ajenos cercanos y te
dicen quién los controla, su defensa y su recompensa. Al conquistar, sus escuadrones atacan mientras Stellar abre la batalla.

![Ataque a un planeta](docs/img/ataque.jpg)

El Núcleo de Consenso está en el centro, y una ruta comercial con una puerta de salto lo une con cada
galaxia. Por las rutas circulan cargueros, y entre los nodos de cada galaxia viajan lanzaderas.

**Cómo leer el mapa:**

- **Planetas.** Cada uno es un proyecto. Cada galaxia tiene su propio tipo de mundo (gigantes gaseosos en
  el Núcleo, mundos helados en Wallets, gigantes violeta en DeFi, mundos volcánicos en Soroban…), así que
  sabes dónde estás sin leer nada. El tamaño crece con su financiación del SCF y su TVL.
- **Halo.** El color dice qué bando lo controla (Nova, Pulsar, Quásar o libre), según el mapa del contrato. Un
  anillo blanco marca que tiene auditoría.
- **Constelaciones.** Las líneas unen cada planeta con sus vecinos más cercanos de la misma galaxia, sin
  cruzarse con otras: cada galaxia dibuja una figura propia y no se mezcla con las de al lado.
- **Territorio.** El anillo de color marca el borde de cada galaxia, y el de la galaxia en la que estás se
  ilumina.
- **Estaciones en punta.** Son los socios del ecosistema: anclas, rampas, infraestructura y auditores.
- **Construcciones.** Cada nodo es una estructura que dice qué hace: el DEX es una estación de anillo
  giratorio; el mercado, un bazar orbital con contenedores; el comercio, un puerto de carga; el Observatorio,
  un radiotelescopio; cada sector de la Frontera, una ciudadela con escudo.

### Las 11 galaxias

Datos del 28 de diciembre de 2026. El mapa conserva los 897 proyectos con los que se grabó el contrato: 110 ya no están en el directorio y guardan
sus últimos datos. El Observatorio enseña los totales de hoy (917 proyectos).

| | Galaxia | Qué hay | Datos |
|---|---|---|---|
| <img src="docs/img/galaxia-nucleo.jpg" width="360"> | **Núcleo de Consenso**<br>_gigantes gaseosos_ | Validadores, ledgers, RPC, exploradores y el Observatorio Raven | 102 proyectos · SCF $6,1M · TVL $243,6M |
| <img src="docs/img/galaxia-wallets.jpg" width="360"> | **Nebulosa de Wallets**<br>_mundos helados_ | Varial (antes Freighter), xBull, LOBSTR y cuentas con passkeys | 62 proyectos · SCF $5M |
| <img src="docs/img/galaxia-defi.jpg" width="360"> | **Galaxia DeFi**<br>_gigantes violeta_ | El DEX nativo, Aquarius, DeFindex, Soroswap, Blend y Reflector | 104 proyectos · SCF $8,4M · TVL $153,8M · 15 auditados |
| <img src="docs/img/galaxia-pagos.jpg" width="360"> | **Cúmulo de Pagos**<br>_mundos oceánicos_ | USDC, MoneyGram, anclas y el Puerto Comercial | 239 proyectos · SCF $18,5M · TVL $2,7M · 5 auditados |
| <img src="docs/img/galaxia-soroban.jpg" width="360"> | **Forja Soroban**<br>_mundos volcánicos_ | SDKs, seguridad, OpenZeppelin, el Stellar Community Fund y el Mercado de la Armería | 167 proyectos · SCF $11M · 8 auditados |
| <img src="docs/img/galaxia-rwa.jpg" width="360"> | **Bóveda de Activos**<br>_desiertos rojos_ | Activos del mundo real tokenizados y stablecoins | 116 proyectos · SCF $6,9M · TVL $225,9M · 8 auditados |
| <img src="docs/img/galaxia-ia.jpg" width="360"> | **Nebulosa IA**<br>_tormentas magenta_ | Agentes, pagos entre máquinas y herramientas de IA | 29 proyectos · SCF $1,8M |
| <img src="docs/img/galaxia-juegos.jpg" width="360"> | **Arcade Estelar**<br>_selvas_ | Juegos, coleccionables y herramientas para crear juegos | 33 proyectos · SCF $2,2M |
| <img src="docs/img/galaxia-comunidad.jpg" width="360"> | **Cúmulo Comunidad**<br>_lunas perladas_ | Educación, impacto social y comunidades | 45 proyectos · SCF $2,6M · 1 auditado |
| <img src="docs/img/galaxia-socios.jpg" width="360"> | **Puerto de Socios** | Proveedores que un equipo contrata o integra | 43 socios |
| <img src="docs/img/galaxia-frontera.jpg" width="360"> | **La Frontera** | Cinco sectores en disputa; cada uno es una partida RTS | 5 sectores |

### Dentro del universo

![Seis estaciones: el DEX nativo, el Observatorio Raven, el puerto comercial, el mercado de la Armería, un bastión de la Frontera y Blend](docs/img/stations.jpg)

Cada estación tiene su propia estructura. Son diseños nuestros, no los logos de los proyectos.

| | |
|---|---|
| ![Estación del DEX](docs/img/estacion-dex.jpg) **Estación del DEX nativo.** Llegas volando y cambias monedas ahí mismo, en Soroswap (testnet). | ![Panel del DEX](docs/img/panel-dex.jpg) **DEX (tecla X, el botón del mapa o la estación).** Los mercados de Soroswap en testnet, con lo que guarda cada uno, su precio y la gráfica de los últimos 7 días. Ves el camino, la comisión y el mínimo antes de firmar. |
| ![Mercado de la Armería](docs/img/panel-mercado.jpg) **Mercado de la Armería.** La tienda quema la mitad de cada pago; el mercado P2P cobra un 5 % de regalía. | ![Ficha de proyecto](docs/img/ficha-proyecto.jpg) **Ficha de proyecto.** Estado, tipos, SCF, TVL, auditorías y proyectos parecidos. |
| ![Observatorio Raven](docs/img/observatorio.jpg) **Observatorio Raven (tecla O).** Indicadores y gráficos del ecosistema: SCF, TVL, stablecoins, RWA, auditorías, actividad y hackathons. | **Preguntas de descubrimiento.** Cada nodo tiene una pregunta sobre el proyecto real (por ejemplo, qué comisión cobran los pools del DEX). Acertar da STAR. |

### Misiones: explora, conquista, gana la guerra

Doce misiones en tres capítulos (tecla **J** o menú Explorar):

1. **Explora los mundos.** Los ocho mundos que se recorren a pie son planetas gigantes, con sus colores y su logo en una estructura colosal que se ve desde el mapa. Dos misiones los visitan todos, sin batallas.
2. **Conquista las galaxias.** Nueve misiones y 36 proyectos reales: cada una te lleva a cuatro planetas, pregunta qué hace ese proyecto y termina con una batalla en la misma galaxia.
3. **Gana la Guerra total.** Los cinco sectores de la Frontera, del más fácil al más duro.

Es el orden recomendado, no un candado: puedes empezar por donde quieras. Haces de luz señalan las paradas y una tarjeta dice siempre cuál sigue.
Cada misión da una insignia y recursos para fabricar, nunca STAR: la cuenta la lleva tu navegador y Stellar no puede comprobarla.

![La lista de misiones, con sus tres capítulos](docs/img/misiones.jpg)

![Llegada a un mundo gigante, con su logo en una estructura colosal](docs/img/gigantes.jpg)

### Si no sueles jugar videojuegos

![¿Qué quieres hacer?](docs/img/start-es.jpg)

- **Un recorrido rápido.** [Cinco paradas](https://stellar-conquer.vercel.app/?tour), sin wallet: vuela a un proyecto real, pasea por el mundo de Blend, abre en
  Stellar una victoria comprobada y mira el DEX y los mercados de planetas. En el orden que quieras.
- **Un punto de partida.** La primera pantalla pregunta qué quieres hacer: hacer el recorrido, aprender a jugar, pasear por un mundo, conocer
  proyectos o abrir una wallet. Toca el logo para volver a ella.
- **La wallet, en un clic.** Se crea, recibe XLM de prueba y abre la sesión del día, todo seguido.
- **Tu comandante puede jugar por ti.** En la batalla por un planeta, el botón **Ayuda de Zenit** (o de Magnar, o de Aurum) da
  las órdenes. Puedes seguir dando las tuyas o quitarla. El contrato comprueba esas jugadas como cualquier otra. No está
  disponible si hay una apuesta en la batalla.
- **El dinero, explicado.** Cada paso dice qué está pasando; comisiones, rutas y mercados quedan a un toque.

## Conquistar un planeta

![Batalla por un planeta](docs/img/conquista.jpg)

**Seis campos de batalla.** Cada batalla saca el suyo de la semilla. Los planetas de cristal dan más energía, las
fortalezas tienen muros y dos portales unidos dejan cruzar el mapa en un segundo. El contrato Galaxy repite esos mismos
mapas en Stellar desde el 24 de diciembre de 2026, tras un aviso público de 24 horas ([actualización](https://stellar.expert/explorer/testnet/tx/af6b9b2e0aa0cf48fc6133fad70d2df90e671c4f822724bf03989aa51dd677a1)).

![Los seis mapas](docs/img/mapas.jpg)

**Atacar juntos y saber si ganas.** Arrastra pasando por varios de tus planetas y sus flotas salen a la vez. Antes de soltar,
un letrero dice si ganas y cuántas naves te quedan: adelanta la pelea en una copia de la batalla
([`outlook.ts`](game/src/conquest/outlook.ts)). Tus planetas avisan cuando una flota va a tomarlos. Cada batalla empieza con un
vuelo corto de tu Núcleo al del rival y el golpe final se ve en cámara lenta; el vuelo se puede saltar, y ninguno sale con «reducir
movimiento».

Arrastra de planeta a planeta para mandar naves, levanta un edificio en cada uno (mina, astillero o
escudo), lanza bombarderos o tu nave insignia y toma el Núcleo rival antes de que se acabe el tiempo. Ganar te da el proyecto, y también STAR de
juego según su defensa.

Qué pasa en la red:

1. **Abrir.** `start` comprueba que el planeta está en el catálogo y devuelve una semilla sorteada por la red.
   El jugador no puede elegir el mapa.
2. **Jugar.** La batalla corre en el navegador con esa semilla. Solo se guardan las órdenes del jugador.
3. **Cerrar.** `conquer` recibe las órdenes, repite la partida completa dentro del contrato moviendo él mismo
   al rival, y cambia el dueño solo si el resultado es una victoria y pasó el tiempo que dura la batalla.

| | |
|---|---|
| ![Victoria](docs/img/victory.jpg) **Ganes o pierdas, se ve.** Cae el Núcleo, habla tu comandante y la cámara gira alrededor del planeta. | ![Repetición](docs/img/replay.jpg) **Sin esperar en blanco.** Mientras Stellar comprueba la victoria, ves la misma batalla a cámara rápida. |

Ejemplo real: [conquista de 5x-crypto](https://stellar.expert/explorer/testnet/tx/d9f8eda49e95a0aabfb4541e733db80ba44e4aac562f01f19bd8f2dbe36480e0).
Medimos 80 millones de instrucciones en esa transacción y 190 millones en la más larga de las partidas de
prueba con los seis mapas; el límite de la red es de 400 millones.

## La Frontera: estrategia en tiempo real

![Partida en la Frontera](docs/img/partida-rts.jpg)

La partida se guarda sola en el navegador cada pocos segundos. Si vuelves atrás sin querer, el juego se detiene y pregunta
antes de salir; al regresar, el menú ofrece **Continuar**. La batalla rápida también se guarda.

Empiezas con un Núcleo Estelar y cuatro drones. Recolectas, acoplas módulos alrededor del Núcleo, avanzas
de era, armas tu flota y ganas de una de dos formas: **derribando el Núcleo rival** o **levantando tu
Maravilla y defendiéndola 30 ledgers** (2,5 minutos).

- **Producción a la vista.** Arriba a la izquierda está todo lo que se fabrica, con su barra de tiempo. Un clic lo cancela y
  devuelve su costo. Doble clic en un edificio elige todos los de su tipo: cada orden fabrica una unidad en cada uno. Clic
  derecho en el mapa pone una estrella: ahí irán las unidades nuevas.
- **El tiempo son ledgers.** Como en la red, un ledger se cierra cada 5 segundos. Los planetas dan recursos, los
  precios del mercado se recuperan y los cometas llegan al ritmo de los ledgers.
- **Tres recursos.** STAR (cristales dorados), metal (rocas cobrizas) y energía (cristales violeta). Se
  empieza con 250 STAR, 200 de metal y 50 de energía.
- **Estación modular.** Los módulos se acoplan en los puertos hexagonales alrededor del Núcleo, unidos por
  conectores. El Núcleo es una ciudadela grande y dorada que siempre se distingue, y cada módulo lleva una
  base del color de su función, así que la estación se lee por zonas aunque crezca mucho.
- **Mapa en espejo.** Cada elemento del mapa tiene su gemelo al otro lado, así que ningún bando sale con
  ventaja. La simulación es determinista a 20 pasos por segundo.
- **Colas de hasta 15 unidades** por edificio. Los drones que terminan una obra siguen con la siguiente
  pendiente cercana antes de volver a minar.
- **Rival con IA** en tres niveles (fácil, normal y difícil) y una guía de 10 objetivos para la primera
  partida.

### Las cuatro eras

Cada era se investiga en el Núcleo (hace falta un Laboratorio de Eras) y desbloquea edificios y unidades.
Sus nombres siguen la historia de la red.

| Era | Lema | Coste para llegar | Qué desbloquea |
|---|---|---|---|
| **Génesis** | El primer ledger | — | Lo básico: vivienda, energía, hangar, forja, laboratorio, antena |
| **Consenso** | El protocolo SCP une a la flota | 300 STAR + 200 metal · 30 s | Torreta Láser, Fábrica de Drones, Proyector de Escudo, Fragata |
| **Soroban** | Contratos inteligentes en órbita | 600 STAR + 450 metal + 120 energía · 45 s | Planta Dyson, Titán |
| **Galáctica** | Pagos sin fronteras entre estrellas | 1.000 STAR + 800 metal + 300 energía · 60 s | Centro de Cómputo, Maravilla, Acorazado |

Al avanzar, toda la base se reforma a la vista: cobre y andamios en Génesis, blanco y balizas en Consenso, cristales violeta en
Soroban, marfil y oro en Galáctica.

![La misma base en las eras Génesis, Consenso, Soroban y Galáctica](docs/img/eras.jpg)

**Una Maravilla por bando.** Se levanta por etapas: el Astrolabio de Zenit, la Lanza de Magnar o el Templo de Aurum. Su cuenta
atrás aparece arriba para los dos bandos; tócala y la cámara va hasta allí.

![Las tres Maravillas: Astrolabio de Zenit, Lanza de Magnar y Templo de Aurum](docs/img/wonders.jpg)

### Tarjeta de construcción

![Tarjeta de construcción](docs/img/tarjeta-construccion.jpg)

Cada botón muestra la imagen 3D del edificio, tal como se verá en tu base, con una franja del color de su
función. Al pasar el cursor aparece su tarjeta: vista previa grande, función, beneficios, explicación,
coste y qué te falta si todavía no puedes construirlo.

### Edificios de la estación

Todos los modelos se generan en código ([`base.ts`](game/src/render/base.ts) y [`army.ts`](game/src/render/army.ts)) y cada
uno tiene una silueta propia para que no se confundan entre sí. El color indica su función:
🟡 Mando · 🟢 Población · 🟠 Economía · 🔴 Militar · 🔵 Defensa · 🟣 Tecnología.

| | Edificio | Qué hace | Coste · era | Guiño a Stellar |
|---|---|---|---|---|
| <img src="docs/img/edificios/core.jpg" width="150"> | 🟡 **Núcleo Estelar** | Corazón de la estación: fabrica drones, recibe los recursos y da +6 de población. Si cae, pierdes. | Inicial | Ciudadela con el logo de Stellar en la cima y un haz de luz que la ubica desde cualquier punto del mapa. |
| <img src="docs/img/edificios/habitat.jpg" width="150"> | 🟢 **Hábitat** | +8 de población. | 50 metal · Génesis | Torre de viviendas: la comunidad que sostiene la red. |
| <img src="docs/img/edificios/solar.jpg" width="150"> | 🟠 **Panel Solar** | +0,9 de energía por segundo, sin drones. | 45 metal · Génesis | La energía que mueve las operaciones de la estación. |
| <img src="docs/img/edificios/anchor.jpg" width="150"> | 🟠 **Puesto de Descarga** | Se coloca donde quieras, junto a los recursos: los drones viajan menos y ganas un nuevo punto de acople. | 100 metal · Génesis | Funciona como un **ancla** de Stellar: el punto de entrada y salida de valor, cerca de donde está la actividad. |
| <img src="docs/img/edificios/hangar.jpg" width="150"> | 🔴 **Hangar de Naves** | Fabrica Interceptores, Fragatas y el Acorazado. | 40 STAR + 120 metal · Génesis | Hangar con torre de control y pista. |
| <img src="docs/img/edificios/factory.jpg" width="150"> | 🔴 **Forja de Robots** | Fabrica Mechas y Titanes: conquistan planetas y hacen doble daño a edificios. | 40 STAR + 130 metal · Génesis | Forja con brazos de ensamblaje y chimeneas. |
| <img src="docs/img/edificios/lab.jpg" width="150"> | 🟣 **Laboratorio de Eras** | Permite investigar eras en el Núcleo y da +20 % de minería. | 80 STAR + 100 metal · Génesis | Matraz burbujeante junto a un **soroban**, el ábaco japonés que da nombre a la plataforma de contratos de Stellar. |
| <img src="docs/img/edificios/seti.jpg" width="150"> | 🟠 **Antena de Señales** | Cada ledger capta una señal: +10 STAR y +6 de energía. | 60 STAR + 80 metal · Génesis | Radiotelescopio que escucha la red cada ledger, como un nodo RPC o Horizon. |
| <img src="docs/img/edificios/turret.jpg" width="150"> | 🔵 **Torreta Láser** | Defensa automática con alcance 40. | 30 STAR + 70 metal + 20 energía · Consenso | Cúpula giratoria con doble cañón. |
| <img src="docs/img/edificios/replicator.jpg" width="150"> | 🟣 **Fábrica de Drones** | Fabrica un dron gratis cada 30 segundos. | 150 STAR + 150 metal + 40 energía · Consenso | Máquina de Von Neumann que se copia a sí misma. |
| <img src="docs/img/edificios/shield.jpg" width="150"> | 🔵 **Proyector de Escudo** | Tus módulos y unidades en un radio de 42 reciben un 35 % menos de daño. | 60 STAR + 120 metal + 60 energía · Consenso | Cúpula de fuerza: la seguridad que dan las auditorías. |
| <img src="docs/img/edificios/dyson.jpg" width="150"> | 🟠 **Planta Dyson** | +3 de energía por segundo. | 200 STAR + 260 metal · Soroban | Colectores en órbita de una estrella artificial. |
| <img src="docs/img/edificios/matrioshka.jpg" width="150"> | 🟣 **Centro de Cómputo** | +30 % de minería y fabricación un 30 % más rápida. | 400 STAR + 400 metal + 200 energía · Galáctica | Torre escalonada de servidores con franjas de datos (un cerebro Matrioshka). |
| <img src="docs/img/edificios/beacon.jpg" width="150"> | 🟣 **Maravilla** | Distinta en cada bando: si resiste 30 ledgers, ganas la partida. | 1.200 STAR + 1.000 metal + 400 energía · Galáctica | Alcanzar el **quórum**: como en el protocolo de consenso de Stellar, la victoria llega cuando el acuerdo se sostiene ledger tras ledger. |

### Unidades

| | Unidad | Papel | Coste · era | Vida · daño · alcance · velocidad |
|---|---|---|---|---|
| <img src="docs/img/unidades/drone.jpg" width="130"> | **Dron Ancla** | Recolecta STAR, metal y energía, y ensambla y repara módulos | 50 STAR · Génesis | 45 · 2 · 5 · 16 |
| <img src="docs/img/unidades/interceptor.jpg" width="130"> | **Interceptor Estelar** | Caza rápido y barato; bueno contra drones y robots | 60 STAR + 30 metal · Génesis | 90 · 7 · 22 · 24 |
| <img src="docs/img/unidades/mecha.jpg" width="130"> | **Mecha Centinela** | Robot de abordaje: derriba módulos y conquista planetas | 40 STAR + 70 metal · Génesis | 170 · 14 · 5 · 11 |
| <img src="docs/img/unidades/frigate.jpg" width="130"> | **Fragata Horizon** | Artillería de plasma de largo alcance; castiga naves | 120 STAR + 80 metal + 20 energía · Consenso | 280 · 20 · 36 · 13 |
| <img src="docs/img/unidades/titan.jpg" width="130"> | **Titán Soroban** | Robot pesado "ejecutor de contratos"; demuele estaciones | 200 STAR + 220 metal + 60 energía · Soroban | 760 · 42 · 7 · 7,5 |
| <img src="docs/img/unidades/dreadnought.jpg" width="130"> | **Acorazado Consenso** | Nave insignia; su batería de plasma lo arrasa todo | 450 STAR + 380 metal + 160 energía · Galáctica | 1.800 · 55 · 42 · 6 |

### El mapa

El mapa mide 800 × 800 y todo está en espejo. Además de los campos de recursos, hay elementos que cambian
cómo se juega:

| | Elemento | Qué hace |
|---|---|---|
| <img src="docs/img/mapa/mercado.jpg" width="320"> | **Mercado Central** | Estación comercial neutral en el centro. Con una nave o un robot dentro de su zona dorada, cambias lotes de 100 de un recurso por otro, con una comisión del 12 %. Cada venta abarata lo vendido y encarece lo comprado; con cada ledger los precios vuelven poco a poco a su base. Es un pequeño libro de órdenes, como el DEX nativo de Stellar. |
| <img src="docs/img/mapa/planeta.jpg" width="320"> | **Planetas** | Un Mecha que se queda junto a un planeta lo conquista, y el planeta da 15 STAR por ledger. Los planetas ajenos también se pueden bombardear: se agrietan con magma a medida que pierden vida. |
| <img src="docs/img/mapa/planeta-destruido.jpg" width="320"> | **Planeta destruido** | Al estallar, el planeta reparte botín a quien lo destruyó, daña lo que hay cerca y deja un campo de escombros ricos en recursos. |
| <img src="docs/img/mapa/agujero-negro.jpg" width="320"> | **Agujeros negros** | Frenan a las unidades que entran en su disco, hasta un 30 % de su velocidad. No se puede construir cerca. |
| <img src="docs/img/mapa/agujero-gusano.jpg" width="320"> | **Agujeros de gusano** | Dos pares de bocas enlazadas entre los extremos del mapa. Manda una unidad a una boca y sale por la otra; hay una recarga de 3 segundos por unidad. |
| <img src="docs/img/mapa/nebulosa.jpg" width="320"> | **Nebulosas iónicas** | Nubes de gas con rayos. Lo que está dentro no se ve ni se puede apuntar desde más de 20 de distancia: sirven para emboscadas. |
| <img src="docs/img/mapa/cometa.jpg" width="320"> | **Cometas** | Cada 20 ledgers uno cruza el mapa. Una franja avisa su trayectoria antes de que llegue; daña lo que toca y deja cristales de energía helada a los dos lados del mapa. |

El minimapa marca todos estos elementos, y la ayuda de **Controles** los explica dentro de la partida.

## Arquitectura

```mermaid
flowchart LR
  subgraph N["Navegador · TypeScript + Three.js"]
    UI["Menú, HUD y avisos<br/><code>src/ui</code>"]
    U["Universo<br/><code>src/world</code>"]
    C["Batalla rápida<br/><code>src/conquest</code>"]
    G["Guerra total<br/><code>src/sim</code>"]
    R["Render 3D procedural<br/><code>src/render</code>"]
    W["Wallet con passkey<br/>y sesión de 24 h"]
    K["Cliente de Stellar<br/><code>src/chain</code>"]
  end
  subgraph T["Stellar testnet · Soroban"]
    S["Cuenta-contrato del jugador<br/>OpenZeppelin Smart Account"]
    X["<b>Galaxy</b><br/>mapa compartido y repetición de batallas"]
    Y["<b>Duel</b><br/>pronósticos entre jugadores"]
    O["Conquest · Armory · Vault<br/>desplegados, aún sin conectar al juego"]
  end
  A["Instantánea de Stellar Scout<br/><code>raven.json</code>"] --> U
  UI --> U
  U -->|planeta| C
  U -->|sector| G
  U --> R
  C --> R
  G --> R
  C -->|órdenes| K
  K --> W
  W -->|firma de la sesión| S
  K -->|start · conquer| X
  X -->|require_auth| S
  K -->|open · bet · claim| Y
  Y -->|outcome| X
  X -->|dueños de los planetas| K
  K --> U
  G -.->|pendiente| O
```

**Una conquista, paso a paso**

```mermaid
sequenceDiagram
  actor J as Jugador
  participant N as Navegador
  participant W as Wallet del jugador
  participant F as Friendbot
  participant G as Contrato Galaxy
  J->>N: Conquistar este planeta
  opt Primera vez
    J->>N: Huella, cara o PIN
    N->>W: Desplegar la cuenta-contrato con esa passkey
    N->>F: Reclamar XLM de prueba para la wallet
    J->>N: Huella, cara o PIN
    N->>W: Regla: esta llave puede llamar a Galaxy durante 24 h
  end
  N->>G: start(planeta, bando, prueba de Merkle)
  G->>W: ¿Autoriza? Comprueba la firma y la regla de la sesión
  G-->>N: semilla sorteada por la red
  J->>N: Juega de 3 a 5 minutos
  N->>G: conquer(órdenes)
  G->>G: Repite la batalla entera y mueve al rival
  alt Ganó
    G-->>N: Nuevo dueño y evento Conquered
  else No ganó
    G-->>N: Error, el mapa no cambia
  end
```

**Decisiones que sostienen el diseño**

| Decisión | Por qué |
|---|---|
| La misma simulación en TypeScript y en Rust, solo con enteros | El navegador y el contrato llegan al mismo resultado. Las pruebas de los dos lados comparan las mismas 120 partidas de muestra |
| Se envían órdenes, no resultados | Falsificar una victoria no sirve: el contrato la vuelve a jugar |
| La semilla sale de la red | Nadie elige un mapa fácil |
| Catálogo de 878 planetas como raíz de Merkle | El contrato guarda 32 bytes y cada batalla trae la prueba de su planeta |
| Wallet con passkey, sin extensión ni frase secreta | La llave dueña no sale del dispositivo ni de su llavero, y se recupera la misma wallet desde otro equipo que comparta la passkey |
| Sesión de juego limitada en el contrato | Una firma por día en vez de una por batalla. La llave de la sesión solo sirve para Galaxy: si alguien la copia, no puede mover los fondos |
| El cliente de Stellar se carga aparte | El menú no espera a la librería de la red, y sin conexión se juega como práctica |
| Modelos, texturas e íconos generados en código | Sin descargas de modelos 3D; el color del bando se aplica a todo |

### La wallet con passkey

El juego usa [Smart Account Kit](https://github.com/stellar/smart-account-kit) y los contratos de cuenta de
OpenZeppelin que ya están en testnet. Son tres pasos:

![Wallet con passkey y sus fondos de prueba](docs/img/wallet.jpg)

1. **Crear la wallet.** La passkey se registra en el dispositivo y se despliega una cuenta-contrato (`C…`).
2. **Reclamar XLM de prueba.** Friendbot los envía directo a esa cuenta.
3. **Abrir la sesión de juego.** La passkey firma una regla de contexto `CallContract(Galaxy)` que caduca en
   unas 24 horas. Al terminar se renueva con otra firma.

Qué conviene saber:

- La llave de la sesión se guarda en `localStorage`. Puede jugar batallas en tu nombre hasta que caduque, y nada más.
- Prueba de principio a fin: [una conquista firmada con la sesión](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc)
  de una wallet con passkey. Con esa misma llave, una transferencia de XLM fue rechazada por la cuenta.
- El kit es software de integración sin auditoría propia. Antes de mainnet hay que revisarlo.
- Las passkeys van ligadas al dominio. En local abre `http://localhost:5174`, no `127.0.0.1`.
- Al recuperar una wallet, la transacción que la creó se busca en Horizon cuando el indexador público no la
  tiene. El kit la verifica igual.

### Duelos: pronósticos sin oráculo

![Duelos en vivo](docs/img/duels.jpg)

**Es opcional.** Para jugar no hace falta wallet ni dinero: toda pantalla que lo pide se puede saltar.

Un piloto puede apostar XLM o USDC de prueba a que conquista un planeta. Los demás tienen 90 segundos para decir si gana o
pierde. El contrato **Duel** le pregunta el resultado a **Galaxy**, que repite la batalla entera: no hay oráculo, ni
árbitro, ni administrador que pueda mover el dinero. Cómo funciona cada contrato y qué encontró nuestra revisión:
**[Contratos: arquitectura y revisión de seguridad](docs/CONTRATOS.md)**.

| Regla | Detalle |
|---|---|
| Una sola firma | La passkey autoriza la apuesta y la apertura de la batalla en la misma transacción |
| La sesión no apuesta | La llave de 24 horas solo llama a Galaxy. Mover dinero pide siempre la passkey |
| Reparto | Quien acierta recupera lo suyo y se reparte el lado perdedor, menos un 2 % para la tesorería |
| Sin rivales | Se devuelve todo, sin comisión |
| Cobrar | No pide firma: cualquiera puede llamar a `claim`, y solo paga a quien le toca |

Límites conocidos: un piloto puede perder a propósito con un cómplice en contra, y un bot puede jugar por él. El
contrato no lo impide; lo acota, porque cada lado acepta como máximo lo que puso el piloto. Con dinero real haría
falta resolver esto y revisar la regulación de apuestas de cada país. Hoy es solo testnet.

### Mercado de planetas

![Mercado de planetas](docs/img/market.jpg)

¿Qué bando tendrá este planeta cuando se acabe el tiempo? Cada bando tiene acciones, y cada acción del que acierte paga
**1 XLM**. Por eso un precio de 0,40 XLM significa que el mercado le da un 40 % de probabilidad. Compras barato, vendes cuando
quieras o esperas al final.

No hay una batalla con horario: cualquiera puede conquistar el planeta hasta que acabe el reloj, y solo cuenta quién lo tiene en
ese momento. La pantalla dice de quién es ahora, qué pasa si nadie ataca y tiene un botón para ir a pelear por él.

- **Libro de órdenes y AMM a la vez.** Cada orden toma lo más barato, paso a paso, de las órdenes de otros jugadores o del
  mercado automático. Con precio límite, lo que no se cruce espera en el libro.
- **Siempre hay precio.** Quien abre el mercado pone la liquidez, desde 10 XLM. Cualquiera puede aportar más y gana el 1 % de lo
  que pase por el AMM. Otro 1 % va a la tesorería del juego; dejar una orden esperando es gratis.
- **Nunca debe más de lo que tiene.** Cada juego de tres acciones se crea depositando 1 XLM exacto, y siempre se puede
  devolver por 1 XLM.
- **Primero ves lo que cuesta.** La pantalla le pide al contrato el resultado exacto antes de firmar, y la operación se cancela
  si el precio se mueve más de lo que aceptaste.

Dura de 10 minutos a 23 horas, y se deja de operar cuando queda la quinta parte del tiempo. A la hora exacta, el contrato
**Market** lee el dueño en Galaxy. Si no puede demostrar quién lo tenía, o no era de nadie, cada acción paga un tercio de XLM en
vez de adivinar. No hay oráculo ni administrador, y nadie puede cambiarlo.

**¿Quieres comprobarlo tú?** [`/?ruta`](https://stellar-conquer.vercel.app/?ruta) es un recorrido guiado: crear la wallet, hacer un
pronóstico, conquistar el planeta y cobrar. Toma unos 15 minutos, porque el mercado más corto dura 10.

Recorrido real con dos cuentas nuestras de prueba, 26 de diciembre de 2026: [abrir con 100 XLM](https://stellar.expert/explorer/testnet/tx/e04a4d40a87fa206a2c1dafc40e87d09b535aee83768c2360a87c44863c9cdf5), [comprar al AMM](https://stellar.expert/explorer/testnet/tx/bb6c305eb43cd4938c8ec63aa5d0cb2c24e8e62ef06fad3096504c69ec5fa845),
[dejar una orden límite](https://stellar.expert/explorer/testnet/tx/094c063ac09f21d6b93006b9c1754c2618ea5be11e860d75a3e4fbeba9e762b0), [vender contra esa orden](https://stellar.expert/explorer/testnet/tx/30ee4fb3d554b6a0235461f6675130c142126e3614bb1469fd1986ee5c3bbce8), [quitar otra](https://stellar.expert/explorer/testnet/tx/0429a62bd918723850e22cb07550fa85c785419ec519695c18c9535e014b52dc), [aportar](https://stellar.expert/explorer/testnet/tx/f08045eadca8fec97da8f027f2a79967c16d51929a9576f5f2f3642cc9863b22) y [retirar](https://stellar.expert/explorer/testnet/tx/239a67cb0c651f3e3b5379cfe851972201ce0bd74aef94f0e00004f5c12ca72a) liquidez,
y cobrar al final ([13,05 XLM](https://stellar.expert/explorer/testnet/tx/2b122d5a8af5330551516567d0276f97085f7a9922db47d4f2d1a9b288860911) y [103,58 XLM](https://stellar.expert/explorer/testnet/tx/5d9f477932e49361f0fc4486ef5dbb2faa53edd37b6acba1d993ae05854131a8)). Todo cuadra: entre las dos cuentas solo falta la comisión de 0,22 XLM. Se repite con `node scripts/e2e-market.mjs`.

### De dónde sale el dinero

Siempre de los jugadores: la casa nunca paga y no se emite nada para cubrir una apuesta. Todo es dinero de prueba.

| Situación | Duelo: el piloto apuesta por sí mismo | Mercado de planetas |
|---|---|---|
| Nadie apuesta al otro lado | Se devuelve todo, gane o pierda, sin comisión | Operas igual contra el AMM, a su precio |
| Aciertas | Recuperas lo tuyo y una parte de lo que puso el lado perdedor | 1 XLM por acción |
| Fallas | Lo tuyo se reparte entre quienes fueron en tu contra | Tus acciones no pagan. Puedes venderlas antes del cierre |
| No se puede demostrar el resultado | No puede pasar: el piloto gana o no gana | Cada acción paga un tercio de XLM |
| Comisión | 2 % del lado perdedor, para la tesorería del juego | 1 % para la tesorería, más 1 % para la liquidez en lo que pase por el AMM |

Quien aporta liquidez puede perder una parte: al cerrar, el AMM se queda con más acciones de los bandos que pierden.

### Planetas que producen

Cada planeta da uno de cuatro recursos: litio, helio-3, titanio o hielo. Conquistarlo entrega 25 unidades y después 10
por hora, con almacén para 24 horas. El contrato **Mine** los emite.

| Regla | Detalle |
|---|---|
| Robot minero | Quema 20 del recurso del planeta y duplica la producción |
| Satélite | Quema 40 más 20 de otro recurso y triplica el almacén |
| Si te quitan el planeta | El nuevo dueño se queda con lo construido, y lo que no extrajiste se pierde |
| Extraer | No pide firma: los recursos solo pueden ir al dueño del planeta |
| Emisión | Solo Mine, que no tiene administrador ni se puede actualizar. La cuenta emisora está bloqueada |

Son activos del juego. No representan materiales reales: eso exigiría un emisor legal, custodia y permisos.

### Un DEX real

Pulsa **X** o el botón **DEX** del mapa. El juego cambia en [Soroswap](https://soroswap.finance), un exchange de
terceros que ya funciona en Stellar testnet, desde la wallet con passkey del jugador. Los precios se ven sin wallet.

1. El juego lee de la red cuánto hay en cada mercado y enseña la ruta, la comisión y el mínimo que vas a recibir.
2. Firmas una vez con tu huella. Esa firma vale solo para ese cambio; la sesión de juego de 24 horas no puede cambiar.
3. El contrato de Soroswap mueve las dos monedas en una transacción. Si el resultado baja del mínimo, se cancela todo y
   no se mueve nada.

| Mercado | Contrato | Quién puso la liquidez |
|---|---|---|
| USDC / XLM | [`CCBX3NZT…7RQS`](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS) | Ya existía, con el USDC de prueba de Circle |
| STAR / XLM | [`CALAQ5WT…M45S`](https://stellar.expert/explorer/testnet/contract/CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S) | La tesorería del juego: 2.000 STAR y 2.000 XLM |
| STAR / USDC | [`CBXAM5NR…L77W`](https://stellar.expert/explorer/testnet/contract/CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W) | La tesorería del juego: 4.078 STAR y 1.560 USDC de prueba de Circle, el 27 de diciembre |
| LMN / XLM | [`CAYGIJS6…O2B6`](https://stellar.expert/explorer/testnet/contract/CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6) | La tesorería del juego: 15.000 LMN y 1.500 XLM |
| MTL / XLM | [`CDA44KJM…GKLY`](https://stellar.expert/explorer/testnet/contract/CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY) | La tesorería del juego: 10.000 MTL y 1.500 XLM |
| NRG / XLM | [`CDJUBKLH…6VH5`](https://stellar.expert/explorer/testnet/contract/CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5) | La tesorería del juego: 6.000 NRG y 1.500 XLM |

**La gráfica también es real.** Enseña el precio de cada mercado, o los XLM que guarda, a partir de los eventos `sync` y `swap` que Soroswap
deja en la red, con enlace a las últimas transacciones. El nodo público guarda unos 7 días: no hay más historia. En STAR, LMN, MTL y NRG una
línea punteada marca el valor que cuida el contrato Anchor.

**De dónde salen los precios.** Cada pool guarda dos monedas y el precio es una reserva dividida entre la otra. Las
cantidades de la tabla fijaron el primer precio de nuestros cinco mercados (por ejemplo, 1 STAR = 1 XLM). Desde entonces
lo mueven los cambios, con la regla x·y=k y una comisión del 0,30 %, y el [contrato Anchor](docs/CONTRATOS.md#anchor) lo devuelve a su sitio cuando se aleja más de un 2 %. Son monedas de prueba: no dicen nada de un valor real.

Solo el DEX necesita estos fondos. Las apuestas no: quien acierta cobra de lo que puso el lado perdedor.

Dos monedas sin mercado directo pasan por XLM en la misma transacción. Probado con una wallet con passkey:
[50 XLM por STAR](https://stellar.expert/explorer/testnet/tx/7dba41bb2758840bd0cc2b93b5525e53b5d9abc834f355bb17ac06ddd107170e) y [20 STAR por LMN, pasando por XLM](https://stellar.expert/explorer/testnet/tx/2369bca02541b2a3bea3d24ab8a806fffa0c82cf07423cecc1ec99f8212eff08). Los mercados se abren con `infra/seed-dex.sh`.

**Qué puedes hacer con ellas.** La tienda vende STAR por USDC en paquetes de 5, 10 y 25, a precio de mercado. La tienda, los encargos y la fabricación aceptan las monedas de tu wallet: confirmas con tu
huella, la mitad del STAR se quema y el resto vuelve al fondo de premios. La Guerra total usa sus propios recursos.

### De dónde salen los premios

El contrato **Rewards** ([`CAZFCGUV…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7)) guarda un fondo de 100,000 STAR y 200,000 de LMN, MTL y NRG cada uno, enviado desde la
tesorería del juego. No tiene administrador ni se puede actualizar: nadie, tampoco nosotros, puede sacar el fondo ni cambiar
las reglas.

| Camino | ¿Está comprobado? | Límites |
|---|---|---|
| `win` paga una conquista | **Sí.** Le pregunta a Galaxy, que repitió la batalla. Cada victoria se paga una vez y solo a quien la ganó | 5,000 STAR y 20,000 de cada otra moneda al día, entre todos |
| `cash` paga lo que contó el navegador. **El juego ya no la usa** | **No.** El contrato no puede saber si de verdad ganaste la Guerra total | Hace falta una victoria en Galaxy. 50 STAR y 300 de cada otra moneda por jugador y día, dentro del límite anterior |
| `spend` cobra una compra | Mueve tus monedas, con tu firma | Ninguno |

Desde el 24 de diciembre de 2026 el juego solo paga victorias comprobadas: conquistar da monedas y la Guerra total da progreso. Pero
el contrato no se puede cambiar y `cash` sigue ahí: quien ya ganó una batalla podría llamarla a mano y llevarse el tope del día. En la
red de pruebas lo aceptamos. Antes de usar dinero real hay que desplegar otra vez Rewards, sin `cash` y con un tope diario de victorias por
jugador.

Quién emite cada moneda está en [Activos on-chain](#activos-on-chain).

### USDC desde otras redes

**El problema.** Quien tiene USDC en Polygon o Base no puede usarlo en Stellar. Lo habitual es un puente que guarda el
dinero en un lado y entrega un vale en el otro; si hackean el puente, el vale no vale nada.

**Lo que usamos.** [CCTP](https://developers.circle.com/cctp), de Circle, la empresa que emite el USDC. No se guarda nada:
el USDC se **destruye** en la red de origen y se **crea** la misma cantidad en Stellar, menos la comisión de Circle si la
hay. Lo que llega es USDC de Circle, no una copia.

**Lo que hace el jugador**

1. Abre su wallet y elige **Agregar USDC**. Si no tiene USDC en otra red, un botón cambia sus XLM de prueba por USDC.
2. Elige la red (Polygon Amoy; Base, Ethereum, Arbitrum u OP Sepolia; Avalanche Fuji o Arc).
3. Decide cómo mandarlo:
   - **Conectando una wallet.** Escribe el monto y confirma dos veces en MetaMask, Rabby u otra wallet EIP-6963.
   - **A una dirección, sin conectar nada.** La huella del jugador abre una dirección de depósito, con su código QR. Cuando
     llega el USDC, el juego lo quema solo y descuenta la comisión de ese mismo USDC. Funciona en Polygon Amoy, Base, Arbitrum y
     OP Sepolia, y en Arc.
4. Espera a que Circle lo confirme. El USDC aparece en su wallet de Stellar, sin firmar nada ahí, listo para apostar en un
   duelo o cambiarlo en el DEX.

**Pruébalo con USDC gratis (unos 3 minutos)**

1. En el juego: **Crear wallet**, luego **Agregar USDC** y **Mandarlo a una dirección**. Arc ya viene elegida. Pulsa **Crear mi dirección**.
2. Pulsa **Copiar mi dirección y abrir Circle**. En el [faucet oficial de Circle](https://faucet.circle.com) elige **Arc Testnet**, pega la
   dirección y pulsa **Send 20 USDC** (una vez cada 2 horas por red).
3. Vuelve al juego. Cuando llega, el USDC se destruye en Arc y se crea en Stellar, con enlace a la transacción.

¿Prefieres conectar una wallet? El mismo faucet sirve para las siete redes. En todas menos Arc necesitas además la moneda de la red para la comisión:

| Red | Moneda para la comisión |
|---|---|
| Arc Testnet | Ninguna: se paga en USDC |
| Polygon Amoy | POL, [faucet de Polygon](https://faucet.polygon.technology) |
| Base Sepolia | ETH, [faucet de Coinbase](https://portal.cdp.coinbase.com/products/faucet) (pide cuenta) |
| Ethereum Sepolia | ETH, [faucet de Google Cloud](https://cloud.google.com/application/web3/faucet/ethereum/sepolia) |
| Arbitrum Sepolia | ETH, [faucet de Alchemy](https://www.alchemy.com/faucets/arbitrum-sepolia) |
| OP Sepolia | ETH, [faucet de Optimism](https://console.optimism.io/faucet) |
| Avalanche Fuji | AVAX, [faucet de Avalanche](https://build.avax.network/console/primary-network/faucet) |

**Lo que pasa por debajo**

```mermaid
sequenceDiagram
  actor J as Jugador
  participant E as Red de origen
  participant I as Circle
  participant F as CctpForwarder en Stellar
  participant W as Wallet con passkey
  J->>E: 1. Autoriza y quema USDC
  E-->>I: 2. Circle ve la quema
  I-->>J: 3. Comprobante firmado
  J->>F: 4. mint_and_forward (sin firma)
  F->>W: 5. USDC nativo
```

- **Por qué hay un reenviador.** Un mensaje de CCTP reserva 32 bytes para el destinatario, y ahí no se distingue una cuenta
  de Stellar de un contrato. Por eso el USDC se crea en el `CctpForwarder` de Circle y el destinatario real viaja al lado
  como texto. El reenviador crea y entrega en la misma transacción.
- **Quién puede tocar el dinero.** Solo el destinatario escrito en la quema. Nuestro código solo lleva el mensaje firmado
  por Circle; cualquiera podría llevarlo y el USDC llegaría a la misma wallet.
- **Se puede cerrar la página.** La quema queda guardada en el navegador y se termina al volver.
- **Cuidado con los fondos.** Un destinatario mal codificado no se puede corregir después, así que las pruebas comparan
  cada llamada con la de `cast` (Foundry) y la dirección del reenviador con la de Circle.
- **La llave de la dirección de depósito no se guarda en ningún sitio.** Sale de la passkey del jugador (PRF de WebAuthn) y
  está en memoria solo mientras la ventana está abierta. El navegador recuerda la dirección, que es pública. La misma passkey la
  vuelve a abrir, también en otro dispositivo. Una passkey sin PRF no puede crearla, y el juego lo avisa.
- **La comisión se paga en USDC.** En Arc es la moneda de la red. En las demás, permiso y quema van en una operación ERC-4337
  (cuenta EIP-7702) y [Circle Paymaster](https://developers.circle.com/paymaster) cobra el USDC. La lleva el bundler
  público de Pimlico, limitado a unas 20 peticiones por minuto: basta para una red de prueba, no para producción.
- **Qué se probó.** Con transferencias reales en redes de prueba y una passkey simulada, mandando 1 USDC: llegaron 0,98 desde
  Base, 0,94 desde Arbitrum, 0,90 desde Polygon y 0,99 o más desde OP. Desde Arc, 0,03 de 0,05. No se ofrece en Avalanche Fuji,
  que aún no tiene EIP-7702, ni en Ethereum Sepolia, donde el bundler descartó nuestras operaciones. Ahí se conecta una wallet.
- **Solo USDC.** CCTP no mueve USDT.

| Contrato de Circle en Stellar testnet | Dirección |
|---|---|
| `CctpForwarder` | [`CA66Q2WF…4VSZ`](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ) |
| `MessageTransmitter` | [`CBJ6MTCK…VVJY`](https://stellar.expert/explorer/testnet/contract/CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY) |
| USDC | [`CBIELTK6…DAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) |

**Qué se probó.** Una transferencia completa de 20 USDC desde Arc Testnet, cerrando la página a la mitad:
[quema](https://explorer.testnet.arc.io/tx/0xcff96309098d2c0e86e1a36138cb57996daeed804bc5478716d94528e7a24d19) y [emisión en Stellar](https://stellar.expert/explorer/testnet/tx/214f2a6790f7296042148ec600927681715aabe5d7c852bdda7045bcbaa86ac4). Conectando una wallet, las
otras seis redes solo se comprobaron en una simulación contra los contratos reales de Circle. Por dirección de depósito también llegaron
transferencias reales desde Base, Arbitrum, Polygon y OP.

**Mainnet.** Circle [publica los mismos contratos en Stellar mainnet](https://developers.circle.com/cctp/references/stellar-contracts).
El juego sigue en testnet: mover dinero real exige antes una auditoría independiente y un relayer que pague las comisiones.

## Qué aporta a la comunidad de Stellar

- **Un mapa vivo del ecosistema.** Los 897 proyectos y 43 socios aparecen con sus datos reales (SCF, TVL,
  auditorías, estado), agrupados por galaxia. Es una forma de descubrir proyectos que no conocías,
  y cada pregunta acertada da una pequeña recompensa.
- **Visibilidad para los equipos.** El tamaño de cada planeta crece con su financiación y su TVL, el
  anillo blanco premia las auditorías y la ficha enlaza a su web, su código y sus datos.
- **Se aprende jugando.** El juego usa el vocabulario de la red y lo convierte en mecánicas: el tiempo pasa
  en ledgers de 5 segundos, la Maravilla gana al sostener el quórum, el Puesto de Descarga funciona como un
  ancla, el Mercado Central es un libro de órdenes y las eras siguen la historia de Stellar.
- **Las primitivas nativas, a la vista.** STAR y los recursos son activos clásicos con su SAC, se negocian
  en el DEX y los pools AMM nativos y circulan con path payments. El juego enseña que mucho se resuelve
  sin escribir un contrato.
- **Una referencia para quien construye juegos en Soroban.** El código es abierto y muestra cómo hacer
  resultados verificables (simulación determinista, firma ed25519 y ventana de disputa), una tienda que
  quema tokens y una bóveda que liquida recursos con topes.
- **Datos abiertos.** La instantánea viene de la API pública de Stellar Scout (licencia MIT) y se refresca
  con un comando.

## Contratos desplegados en testnet

**10 contratos propios (y uno ya retirado), 8 monedas, 5 mercados, USDC desde 7 redes y una wallet con huella.** La lista completa, con la transacción que
creó cada pieza y los pasos para volver a desplegarla: **[Todo lo que pusimos en Stellar](docs/EN-LA-RED.md)**.

Qué contrato usa cada parte del juego, con transacciones de ejemplo y lo que es simulado: **[Mapa de contratos por actividad](docs/MAPA-DE-CONTRATOS.md)**.

Los contratos son de Soroban y están escritos en Rust. Las direcciones están en
[`game/src/chain/deployment.testnet.json`](game/src/chain/deployment.testnet.json).

| Contrato | Para qué sirve | Dirección |
|---|---|---|
| **Galaxy** | Mapa compartido: abre batallas, las repite y cambia el dueño de los planetas | [`CBSMPIM3…SK4Y`](https://stellar.expert/explorer/testnet/contract/CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y) |
| **Duel** | Pronósticos sobre batallas en curso; Galaxy decide el resultado. Uno por moneda | XLM [`CAUKL27D…75MH`](https://stellar.expert/explorer/testnet/contract/CAUKL27DXQJZE2A5Y33TQTEDNBGDTKGLT27QFJGJOCCPU5HC77DO75MH)<br>USDC [`CATWSW7R…7B5Z`](https://stellar.expert/explorer/testnet/contract/CATWSW7RFMATBKDFTQNTZB2EEJU7YIDUVO7SK2WETNLIXNRNRY7F7B5Z) |
| **Market** | Acciones sobre qué bando tendrá un planeta, con libro de órdenes y AMM; Galaxy decide el resultado | [`CDNDPDCG…JJQZ`](https://stellar.expert/explorer/testnet/contract/CDNDPDCG5D33CINCNE6ALTR6BJKUAGA6UQMKAZMXOGTE6PT6OVR6JJQZ) |
| **Mine** | Recursos que producen los planetas, robots y satélites | [`CB2JFFBU…TJE7`](https://stellar.expert/explorer/testnet/contract/CB2JFFBUZKTFZQGLWC3NSA46D3MVAGAUKF2TH3FBJM65CDFX3QHRTJE7) |
| **Rewards** | Paga los premios a la wallet del jugador y cobra las compras. Sin administrador | [`CAZFCGUV…WNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7) |
| **Profile** | Nombre y bio corta que cada jugador decide publicar | [`CDFRCGCZ…YLVP`](https://stellar.expert/explorer/testnet/contract/CDFRCGCZMWF3DD7BEPIAE6UXVDXLEHTRAB54RFEP2CC24Q2RTYJRYLVP) |
| **Anchor** | Devuelve las cuatro monedas del juego a su precio con una reserva propia. Sin administrador | [`CCPHHNU3…TP36`](https://stellar.expert/explorer/testnet/contract/CCPHHNU3GZGMZYWGORTFD65EYLKSHRANBBJS6YW7PMMP4DFCOJ4OTP36) |
| **Armory** | Ítems, tienda oficial y mercado P2P con regalía | [`CBTEP7D3…3SVD`](https://stellar.expert/explorer/testnet/contract/CBTEP7D3PBXYIU5NR5MVWZ5QYYMWWJVN2CY4JPZNTS5Q4YIKNAOD3SVD) |
| **Conquest** | Resultados verificables, disputas y recompensas en STAR | [`CDLYRDS5…MH4F`](https://stellar.expert/explorer/testnet/contract/CDLYRDS54S4JORCXDG2WEI4WQM2UHJNTWNPAWRWRM7OOYKNOH3UOMH4F) |
| **Vault** | Sesiones de partida y liquidación de recursos | [`CDXT746J…WOR`](https://stellar.expert/explorer/testnet/contract/CDXT746JJMMTC2ILHGC7WB2QZLXPW7FUABWCUQOF665KW7BRRMWHPWOR) |

### Pools de liquidez

El [DEX real](#un-dex-real) usa estos pools de Soroswap en testnet. La tesorería del juego abrió cinco:

| Pool | Dirección | ¿Lo abrimos nosotros? |
|---|---|---|
| USDC / XLM | [`CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS`](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS) | No, ya existía |
| STAR / XLM | [`CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S`](https://stellar.expert/explorer/testnet/contract/CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S) | Sí, 23 de diciembre de 2026 |
| STAR / USDC | [`CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W`](https://stellar.expert/explorer/testnet/contract/CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W) | Sí, el 27 de diciembre de 2026 |
| LMN / XLM | [`CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6`](https://stellar.expert/explorer/testnet/contract/CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6) | Sí, 23 de diciembre de 2026 |
| MTL / XLM | [`CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY`](https://stellar.expert/explorer/testnet/contract/CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY) | Sí, 23 de diciembre de 2026 |
| NRG / XLM | [`CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5`](https://stellar.expert/explorer/testnet/contract/CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5) | Sí, 23 de diciembre de 2026 |

### Contratos de otros proyectos

El juego llama directamente a contratos de **ocho proyectos** de Stellar. Ninguno de estos es nuestro: ya funcionaban en testnet, y `pnpm check:testnet` confirma que siguen ahí.

| Proyecto | Contratos en testnet | Para qué lo usamos | Funciones | Comprobante |
|---|---|---|---|---|
| **Soroswap** | Router [`CCJUD55A…7BRD`](https://stellar.expert/explorer/testnet/contract/CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD)<br>USDC / XLM [`CCBX3NZT…7RQS`](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS) | Todos los cambios del DEX y de los mundos de Soroswap, Blend y Etherfuse | `swap_exact_tokens_for_tokens` · `get_reserves` | [cambio](https://stellar.expert/explorer/testnet/tx/7dba41bb2758840bd0cc2b93b5525e53b5d9abc834f355bb17ac06ddd107170e) |
| **Blend** | Pool [`CAPBMXIQ…5PRW`](https://stellar.expert/explorer/testnet/contract/CAPBMXIQTICKWFPWFDJWMAKBXBPJZUKLNONQH3MLPLLBKQ643CYN5PRW)<br>Oráculo de precios [`CCBTMXJW…4QLE`](https://stellar.expert/explorer/testnet/contract/CCBTMXJW4BCEX2YCCOHQ5RX2C5CS6U4FZAYXFAL7LCB7GSAIHYVW4QLE) | Prestar, pedir y devolver XLM, USDC, CETES y TESOURO | `submit` · `get_reserve` · `get_positions` · `lastprice` | [depósito](https://stellar.expert/explorer/testnet/tx/f30bcbdc4343d36a830bdc5756f37b3f2157ed901373646bca6efc10b6fdf48d) · [préstamo](https://stellar.expert/explorer/testnet/tx/af0cb15d806e0daedfa72634688e5275c6b949c1395c6b324e8453972bb8ccd0) · [devolución](https://stellar.expert/explorer/testnet/tx/d88ead68a70711f6b1aae87d380caac6967372bbcd8df7bc7d788ec79fb9a21c) |
| **Etherfuse** | CETES [`CC72F57Y…YHIC`](https://stellar.expert/explorer/testnet/contract/CC72F57YTPX76HAA64JQOEGHQAPSADQWSY5DWVBR66JINPFDLNCQYHIC)<br>TESOURO [`CCKA3OUW…WBEE`](https://stellar.expert/explorer/testnet/contract/CCKA3OUWLZPX3YT335UNHIFMKSYA37M66VKGD5XZOX4BA4IKTYP4WBEE)<br>CETES / USDC [`CD2TAYCQ…76H2`](https://stellar.expert/explorer/testnet/contract/CD2TAYCQZEY7U5CTUOV5QSGWHJNN4ZRPRUSMN2KRM2ZE6ZGX5TNU76H2)<br>TESOURO / USDC [`CCUYVUS4…7WUH`](https://stellar.expert/explorer/testnet/contract/CCUYVUS4S3HTQ55GRA2NWXQTXWDXWSNVG2LEXQN5EIYJ3WIZAJTF7WUH) | Versiones de prueba de los bonos tokenizados de México y Brasil: se compran en su mundo y se prestan en Blend. Los dos pools están en Soroswap | Con el router de Soroswap | [XLM a CETES](https://stellar.expert/explorer/testnet/tx/5572eb710b488a9026de0d480259492c87b42915b130fc91121cce41477d5aa0) |
| **Aquarius** | XLM / AQUA [`CCSXYUVL…VCRC`](https://stellar.expert/explorer/testnet/contract/CCSXYUVLYALKJGIIYMGYLZI447VS6TDWFTVDL43B4IKK2WERHLWUVCRC)<br>AQUA [`CDNVQW44…RRUE`](https://stellar.expert/explorer/testnet/contract/CDNVQW44C3HALYNVQ4SOBXY5EWYTGVYXX6JPESOLQDABJI5FC5LTRRUE) | Poner liquidez en su mundo y cobrar premios en AQUA | `swap` · `deposit` · `claim` · `withdraw` | [depósito](https://stellar.expert/explorer/testnet/tx/d7b71122446e2d22bb48841fac797848091de62b81ae7ba9904f0fa85afeab8a) · [premios](https://stellar.expert/explorer/testnet/tx/f8e40217b78db7e9a694cb96befc5c9fb5e3fe10d1c0f79c02e7d39ce84e8dd8) |
| **DeFindex** | Bóveda de XLM [`CCLV4H7W…FSF6`](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6) | Ahorrar en la bóveda de su mundo | `deposit` · `withdraw` | [depósito](https://stellar.expert/explorer/testnet/tx/4421ba48a041bad9c69a2a140821e08a70b97896474cfca6578bb16619056217) · [retiro](https://stellar.expert/explorer/testnet/tx/8a229bcabf142610f60c8840409d3fb1a5aadbca28f617d1ddd9212f371710b0) |
| **Reflector** | Oráculo de precios [`CCYOZJCO…RN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) | Precios en vivo y la última hora en su mundo | `lastprice` · `prices` | Solo se lee: no envía transacciones |
| **Circle** | USDC [`CBIELTK6…DAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA)<br>CCTP, reenvío [`CA66Q2WF…4VSZ`](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ)<br>CCTP, mensajes [`CBJ6MTCK…VVJY`](https://stellar.expert/explorer/testnet/contract/CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY) | Traer USDC desde otras redes; apuestas, cambios y préstamos en USDC | `mint_and_forward` · `is_nonce_used` | [20 USDC desde Arc](https://stellar.expert/explorer/testnet/tx/214f2a6790f7296042148ec600927681715aabe5d7c852bdda7045bcbaa86ac4) |
| **OpenZeppelin** | Verificador de passkey [`CC7EKIHQ…OM3F`](https://stellar.expert/explorer/testnet/contract/CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F)<br>Verificador de sesión [`CAAVTMCB…HKN4`](https://stellar.expert/explorer/testnet/contract/CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4)<br>Código de la cuenta `c514d35e…` | La cuenta inteligente de cada jugador, abierta con Smart Account Kit | Comprueban la firma de cada movimiento | [conquista con passkey](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc) |

De los ocho mundos a pie, seis usan los contratos de su proyecto: Soroswap, Blend, Etherfuse, Aquarius, DeFindex y Reflector. Los otros dos no: en el de **Varial** se crea una cuenta de prueba real y se firma en el navegador, y en el de **MoneyGram** se envía un pago real de XLM entre dos cuentas de prueba, sin pasar por MoneyGram. [Qué es real en cada mundo](docs/MUNDOS.md).

**Fuera de los contratos** también usamos el directorio de Stellar Scout, que sirve Raven (los 878 planetas), el cobro con [x402](https://stellar.expert/explorer/testnet/tx/25202a0190fe2eeecced8dc2291db77fbc6c3816a31d4e3e4a8323812541eec7) por x402.org, la API de Circle que confirma cada envío de USDC, su Paymaster para pagar la comisión en USDC, y Friendbot para el XLM de prueba.

### Economía de la Guerra total

**Diseño de la economía** (desplegada en testnet; el servicio verificador aún no existe):

```
                       activos clásicos de Stellar (emisor bloqueado)
          ┌──────────┐   ┌──────────┬──────────┬──────────┐
          │   STAR   │   │   LMN    │   MTL    │   NRG    │◀──── DEX y pools AMM nativos
          │  (SAC)   │   │  (SAC)   │  (SAC)   │  (SAC)   │      path payments a XLM / USDC
          └──▲───▲───┘   └────▲─────┴────▲─────┴────▲─────┘
  transfer   │   │ burn+      │ mint / burn (admin = Vault)
  recompensa │   │ transfer   │
┌────────────┴┐ ┌┴──────────┐ ┌┴──────────────┐
│  Conquest   │ │  Armory   │◀┤     Vault     │
│ resultados  │ │ ítems,    │ │ sesiones y    │
│ + fondo     │ │ tienda,   │ │ liquidación   │
│ de STAR     │ │ mercado   │ │ de recursos   │
└──────▲──────┘ └───────────┘ └──────▲────────┘
       │      firma ed25519           │
       └─────────── Verificador ──────┘
               (re-simula seed + comandos)
```

Configuración del despliegue en testnet:
- **Conquest:** 50 STAR por victoria PvP y 10 contra la IA; presupuesto de 54.794 STAR al día, que se
  reduce a la mitad cada año; tope de 200 STAR por jugador y día; 5.000 STAR al día para partidas contra la
  IA; fianza de disputa de 100 STAR; ventana de disputa de **120 s**, reducida para probar más rápido (el
  script usa 600 s por defecto).
- **Vault:** hasta 500 recursos de sobrante por partida, 50.000 acuñados al día por recurso y 5
  liquidaciones diarias por jugador.
- **Armory:** regalía del 5 % en el mercado.

## Funciones y comprobantes

### Galaxy

| Función | Argumentos | Qué hace |
|---|---|---|
| `start` | `player, faction, planet, level, initial, proof` | Comprueba el catálogo y abre la batalla con una semilla de la red |
| `conquer` | `player, orders` | Repite la batalla y, si es victoria, cambia el dueño |
| `outcome` | `player, seed` | Resultado de una batalla (abierta, ganada o perdida) para que lo usen otros contratos |
| `resign` | `player` | Abandona la batalla abierta |
| `announce` · `apply` · `cancel` · `notice` | `change` | Cambia el código, el catálogo o el administrador con 24 h de aviso. |

Despliegue: [26910ae0](https://stellar.expert/explorer/testnet/tx/26910ae02ed1ec2bb24acb16118f759c9b4a6f199702c976115d0210b7e434c9), 22 de diciembre de 2026.
Actualización con el aviso de 24 h: [d0571017](https://stellar.expert/explorer/testnet/tx/d057101765405198f7853e1350973cbe8336fe1b05a34a5efb25ebbbd41bd805), 23 de diciembre de 2026.

### Duel

| Función | Argumentos | Qué hace |
|---|---|---|
| `open` | `pilot, stake, faction, planet, level, initial, proof` | Abre la batalla en Galaxy y apuesta por uno mismo (de 1 a 500) |
| `bet` | `bettor, pilot, id, win, amount` | Apuesta a favor o en contra durante los primeros 90 segundos |
| `claim` | `who, pilot, id` | Paga lo que toque cuando Galaxy ya tiene resultado |
| `duel` · `bet_of` · `recent` | — | Lecturas |

### Market

| Función | Quién firma | Qué hace |
|---|---|---|
| `open` | Passkey de quien lo abre | Abre un mercado sobre un planeta con 10 a 50.000 XLM de liquidez, por 10 minutos a 23 horas |
| `trade` | Passkey de quien opera | Compra o vende acciones contra el libro y el AMM, con precio límite y un mínimo a recibir |
| `cancel` | Passkey del dueño | Quita una orden y devuelve lo que guardaba |
| `split` · `merge` | Passkey de quien opera | Cambia 1 XLM por una acción de cada bando, y al revés |
| `provide` · `withdraw` | Passkey de quien aporta | Pone o retira liquidez del AMM |
| `collect` | — | Entrega lo de las órdenes que alguien tomó. El dinero solo puede ir a su dueño |
| `observe` | — | Anota quién tiene el planeta ahora, como prueba para el cierre |
| `settle` · `claim` | — | Pasada la hora, decide según Galaxy y paga a cada quien lo suyo |
| `quote` · `market` · `book` · `position` · `recent` | — | Lecturas |

### Profile

| Función | Argumentos | Qué hace |
|---|---|---|
| `set` | `player, name, bio` | Publica o cambia el perfil propio: nombre de hasta 96 bytes y bio de hasta 640 |
| `clear` | `player` | Quita el perfil propio |
| `get` | `player` | Lectura |

Los nombres no son únicos ni se moderan: lo que identifica a un jugador es su dirección. Quitar un perfil no borra el
historial de la red.

### Mine

| Función | Argumentos | Qué hace |
|---|---|---|
| `mine` | `planet` | Emite a su dueño lo que produjo el planeta |
| `build` | `owner, planet, craft` | Quema recursos y construye un robot (0) o un satélite (1) |
| `yields` · `kind` · `resources` | — | Lecturas: producción, recurso de un planeta y activos |

### Economía: Armory, Conquest y Vault

Probamos el ciclo completo con dos jugadores en testnet el 26 de noviembre de 2026. Cada comprobante
enlaza a la transacción en StellarExpert, y comprobamos en Horizon que todas terminaron con éxito. Las
lecturas se simulan y no crean transacción.

### Armory

| Función | Argumentos | Qué hace | Comprobante |
|---|---|---|---|
| `__constructor` | `config` | Crea el contrato: token STAR, tesoro y regalía | [bbad0ba0](https://stellar.expert/explorer/testnet/tx/bbad0ba01349acb65d72240c3d33a35eca1cc5b3ba3e9c28e941263901fb02d9) |
| `set_vault` | `vault` | Enlaza la bóveda, única que puede consumir ítems (admin) | [d8782837](https://stellar.expert/explorer/testnet/tx/d87828373f78000f8aa6a370c61ef72d881ee072bf663a9a382f3ef06ac3c92d) |
| `define_item` | `id, name, category, rarity, max_supply, price` | Añade un ítem al catálogo (admin) | [1](https://stellar.expert/explorer/testnet/tx/8e29efbf4b14e47afe7064ea368e9d6c0d82bddd5a0d73ddb62589b26e7989dc) · [2](https://stellar.expert/explorer/testnet/tx/0806ed104d48e4ecb6c9603a957869f14e625f536ea0498e7b30dea2c950cbb1) · [3](https://stellar.expert/explorer/testnet/tx/19932c36d58a37fb7c06d831f285d53f995de36ca7340f2ec534b6fbf38cc268) · [4](https://stellar.expert/explorer/testnet/tx/c822f1a0528a2182c424215de6db7a73f135cf0dcd17f9c8cc274d57de212430) · [101](https://stellar.expert/explorer/testnet/tx/818d18fe221123e8443211c8077b064b8cb7f9c5c1c61cb0e31c3c559945053a) · [102](https://stellar.expert/explorer/testnet/tx/cef2665feee717aacb38195ec58b86c6c8aa2b02b08da91ce3ead19679071cde) · [103](https://stellar.expert/explorer/testnet/tx/feb2f578fcc72aad099ec44a5e315372d021a3edaa736aa0ed21d5fc780642e2) · [111](https://stellar.expert/explorer/testnet/tx/a41df384c3cd432b75c271f645510358b8012f813584133b1ff486237659981e) · [112](https://stellar.expert/explorer/testnet/tx/623092deeb8b428fc90ea5850d7d8b09b3541c9f955143dd71fea703064b3e80) · [201](https://stellar.expert/explorer/testnet/tx/ffd7376277f28e87eb055b832c3ffacab1440fa1901d7218a334d9c6a8890369) · [202](https://stellar.expert/explorer/testnet/tx/d794d9b891cdcd4862c9792dbb9e556735ad3457ecd16bf8fb28270b46482688) |
| `mint` | `to, id, amount` | Acuña ítems para premios o eventos (admin) | [480460c7](https://stellar.expert/explorer/testnet/tx/480460c732d17bf0ad7141700093dab3a9aca32763567b85c72f9280c62c170d) |
| `buy` | `buyer, id, amount` | Compra en la tienda: quema la mitad y el resto va al tesoro | [2 escuadras](https://stellar.expert/explorer/testnet/tx/fc3a4444dcd5805269b47c1a1a97396973c8bcef5985c44adc0b5a5d51f2d9c8) · [casco](https://stellar.expert/explorer/testnet/tx/3cf98f3a30b2266e92cd87178c056aab8c9eb7124ea88b0f2bb8ffaa78d831df) · [mechas](https://stellar.expert/explorer/testnet/tx/5f1e26658f2123b6f5141ada2dac7a47c9c93df2c3cb8a7641d9536a4d0e9679) |
| `transfer` | `from, to, id, amount` | Envía un ítem a otro jugador | [e98131aa](https://stellar.expert/explorer/testnet/tx/e98131aae1b10e8b95a80d31c56aceca154b369bf177e11eae51b8daa30b29e2) |
| `consume` | `owner, id, amount` | Quema ítems equipados; solo la llama Vault al abrir una partida | [dentro de Vault.open](https://stellar.expert/explorer/testnet/tx/09ebf890403253d46412b1e93a384d6d1f4a2513cfff2fb28544eb9a3823ad48) |
| `list` | `seller, id, amount, price` | Publica un anuncio en el mercado P2P | [casco a 30 STAR](https://stellar.expert/explorer/testnet/tx/c1336cb9d809d192eb3c5de68d76cf73e49e77edb281e6063f9c07048b5e74c4) · [mechas a 70 STAR](https://stellar.expert/explorer/testnet/tx/0c815b117a81336f0e5e250765d1ea4dfaee7d2137f865b910caca6d82c7678a) |
| `buy_listing` | `buyer, listing, amount` | Compra un anuncio; 5 % de regalía al tesoro | [78722ddc](https://stellar.expert/explorer/testnet/tx/78722ddc0d9093aab05953529b07480438cbb36bc2fbf71756ea63109010d3ac) |
| `cancel` | `seller, listing` | Retira un anuncio y devuelve el ítem | [346f2f81](https://stellar.expert/explorer/testnet/tx/346f2f817e3ebf2f55f1148432c4458f4fdb8710bfe01b1b57465b6347a74c63) |
| `balance` | `owner, id` | Unidades de un ítem que tiene un jugador | _lectura_ |
| `item` | `id` | Ficha de un ítem del catálogo | _lectura_ |
| `listing` | `listing` | Datos de un anuncio | _lectura_ |
| `upgrade` | `wasm_hash` | Actualiza el código sin cambiar la dirección (admin) | _no probada en la red_ |

### Conquest

| Función | Argumentos | Qué hace | Comprobante |
|---|---|---|---|
| `__constructor` | `config` | Crea el contrato con recompensas, presupuestos, fianza y ventana | [a220d2b9](https://stellar.expert/explorer/testnet/tx/a220d2b9417cc3abcfe6da761757c6fda1fae94364812f8a0635232f94467606) |
| `report` | `result, signature` | Publica un resultado firmado por el verificador | [A: PvP](https://stellar.expert/explorer/testnet/tx/9daab232fd1ba9fbddfc441c589cb521ca799ccf2cb44468a6c77c79b77ee28a) · [B](https://stellar.expert/explorer/testnet/tx/85656625d95ae40cc6fdc14c54ffe948f5dcb76855a8e1a5e063908b8bc6db14) · [C: contra la IA](https://stellar.expert/explorer/testnet/tx/c07c81a4e1f1a5480dd3c56944df6bf5619dc07c08598c187d4608880169b3e8) |
| `dispute` | `challenger, match_id` | Impugna un resultado depositando la fianza | [B](https://stellar.expert/explorer/testnet/tx/a5a7bb439d5438344b4271f139f05621d7412455d41581a75913427ec04bf8a3) · [C](https://stellar.expert/explorer/testnet/tx/08f2515457541a970b43b1272d621a833fb81bfed9330841ff6e3e790e143ba4) |
| `resolve` | `match_id, valid` | Resuelve una disputa (admin): inválido devuelve la fianza | [B rechazada](https://stellar.expert/explorer/testnet/tx/e41b56f8a018cb8d0f7f625ad0187ce5dea64a74a92cbcf3132b09e02b1a5a9f) · [C válida](https://stellar.expert/explorer/testnet/tx/4c7ad458fb15864f4ba058276d91573666b4d5f73f4d369543fbd7cf569e188c) |
| `claim` | `match_id` | Cobra la recompensa al cerrar la ventana | [C: 10 STAR](https://stellar.expert/explorer/testnet/tx/f51eee5e95f3d9cb86ffa2c38907c11533e810025b196095f110bd8e886c1a2c) · [A: 50 STAR](https://stellar.expert/explorer/testnet/tx/e43d91ce51c60a230fad8c89f631314f31d0ec7b9d57e3e20f90283b2e676f12) |
| `quote` | `player, vs_ai` | Cuánto cobraría ahora un jugador | _lectura_ |
| `daily_budget` | — | Presupuesto de recompensas del día | _lectura_ |
| `get_match` | `match_id` | Estado de una partida registrada | _lectura_ |
| `stats` | `player` | Victorias, derrotas y STAR ganados | _lectura_ |
| `config` | — | Configuración del contrato | _lectura_ |
| `announce` | `change` | Anuncia un cambio de código, verificador o administrador; empieza la espera de 24 h (admin) | _no probada en la red_ |
| `apply` | — | Aplica el cambio anunciado, pasadas las 24 h (admin) | _no probada en la red_ |
| `cancel` | — | Retira el cambio anunciado (admin) | _no probada en la red_ |
| `notice` | — | El cambio anunciado y cuándo se podrá aplicar | _lectura_ |

Hasta el 23 de diciembre de 2026 los cambios eran inmediatos ([cambio de verificador](https://stellar.expert/explorer/testnet/tx/48638d8198d01f2c583a045871b296ec91e60b2785eb8dddeb6bd4c83b857eba)).

### Vault

| Función | Argumentos | Qué hace | Comprobante |
|---|---|---|---|
| `__constructor` | `config` | Crea el contrato con los recursos y sus topes | [9248460c](https://stellar.expert/explorer/testnet/tx/9248460c640dc91890e1e0d19bf9f450306b704bfb94ea38c897fc56cd74bcd7) |
| `session_id` | `player, seed` | Identificador de una partida | _lectura_ |
| `open` | `player, seed, ids, amounts` | Abre una partida y quema hasta 3 ítems equipados | [09ebf890](https://stellar.expert/explorer/testnet/tx/09ebf890403253d46412b1e93a384d6d1f4a2513cfff2fb28544eb9a3823ad48) |
| `deposit` | `player, session, resource, amount` | Quema recursos de la wallet y los mete en la partida | [b523a230](https://stellar.expert/explorer/testnet/tx/b523a230c59bb366271c79cbf7f78d6e33a36f757c21c388750d8e7ce838d008) |
| `sell` | `player, session, resource, amount` | Registra una venta hecha en la partida | [3cae60d0](https://stellar.expert/explorer/testnet/tx/3cae60d086d7bac31aa007347304d7475134e2d555710d1cfa884e750fa20632) |
| `settle` | `settlement, signature` | Liquida con la firma del verificador y acuña lo vendido más el sobrante | [94323d34](https://stellar.expert/explorer/testnet/tx/94323d347efe421c817f657a04287d02deae6420e88ca2b27d9ebc62216ed463) |
| `get_session` | `session` | Estado de una partida | _lectura_ |
| `config` | — | Configuración de la bóveda | _lectura_ |
| `announce` | `change` | Anuncia un cambio de código, verificador o administrador; empieza la espera de 24 h (admin) | _no probada en la red_ |
| `apply` | — | Aplica el cambio anunciado, pasadas las 24 h (admin) | _no probada en la red_ |
| `cancel` | — | Retira el cambio anunciado (admin) | _no probada en la red_ |
| `notice` | — | El cambio anunciado y cuándo se podrá aplicar | _lectura_ |

### DEX nativo

No es un contrato propio: el jugador compra los recursos con XLM en el libro de órdenes nativo de Stellar.

| Operación | Qué probamos | Comprobante |
|---|---|---|
| `manage-buy-offer` | 100 LMN por 1 XLM | [a9b5508f](https://stellar.expert/explorer/testnet/tx/a9b5508f286ac3f82e1bb984d539272a04ced55c249b3e3e934a0d27d761a65e) |
| `manage-buy-offer` | 100 MTL por 1 XLM | [8948b5e7](https://stellar.expert/explorer/testnet/tx/8948b5e794edd6028abd5de9f880ce6a9c3c7e7fbbac7954715b900a6aee766e) |

Para repetir la prueba, firma como verificador `(dirección del contrato, struct).to_xdr()` con ed25519 y
llama a cada función con la CLI de Stellar:

```bash
stellar contract invoke --id <CONQUEST> --source jugador --network testnet -- \
  report --result '{"match_id":"…","winner":"G…","loser":"G…","seed":42,"log_hash":"…","state_hash":"…","ledgers":420}' \
  --signature <firma ed25519 en hex>
```

## Assets

### Activos on-chain

Los cuatro son activos clásicos de Stellar expuestos con su Stellar Asset Contract (SAC). El emisor
[`GDEGPHV3…I2CC`](https://stellar.expert/explorer/testnet/account/GDEGPHV32I4T7AYDL4SQPNJK2XELGPMTSZ7PXBMAXGIYE3WZTWG7I2CC)
está bloqueado (`master-weight 0`), así que nadie puede emitir más STAR.

| Activo | Qué es | Suministro | Quién acuña | SAC en testnet |
|---|---|---|---|---|
| **STAR** | Moneda del juego: recompensas, tienda y mercado | 100 M fijos: 40 M al fondo de Conquest y 60 M al tesoro | Nadie (emisor bloqueado) | [`CAG6VJ3L…PY2N`](https://stellar.expert/explorer/testnet/contract/CAG6VJ3LZIPYEXYNGD5SYV3FPP4IHHU6HUWQTAYAFMVW7U7D7XWPPY2N) |
| **LMN** | Oro estelar (no es XLM) | Premio por conquistar un planeta | Solo Vault, al liquidar | [`CA6AOE5T…VDZQ`](https://stellar.expert/explorer/testnet/contract/CA6AOE5TKWSWNWCUNK2XFQHOX4QZQQVAVZAMPWNJCAJQ5H6V4OQJVDZQ) |
| **MTL** | Metal de los asteroides rocosos | Igual | Solo Vault | [`CD2I5LNY…BGUF`](https://stellar.expert/explorer/testnet/contract/CD2I5LNYRKQDJZULV3RC2QBCBUPM7MRHC4APJ4CONUTXSNCAHDHTBGUF) |
| **NRG** | Energía de los paneles solares | Igual | Solo Vault | [`CCKZMTUK…YFXZ`](https://stellar.expert/explorer/testnet/contract/CCKZMTUKMHSM5PXFJWFEGZ7SNGYRVJRBACJVMFPJNJDPDUUZ6LSKYFXZ) |

Los recursos espaciales son otros cuatro activos, con su propio emisor bloqueado
([`GATNCVKD…CTOA`](https://stellar.expert/explorer/testnet/account/GATNCVKDGZBQRSHGNKKQFPULGTF6FJSCRRPBQSP2OEEDFYEQZ5OKCTOA)) y acuñados solo por Mine: [LITHIUM](https://stellar.expert/explorer/testnet/contract/CAFNH3HPLRHON2B2LYK5OI4KR36Y7XQZRJOGJXWP32L7AWTVO5Y23RSG) · [HELIUM3](https://stellar.expert/explorer/testnet/contract/CAG6UO4BWLXPF6GGRPJS4CGYYRYOMUU6UFJXYGAIHPXGRQLX7NDOFMM3) · [TITANIUM](https://stellar.expert/explorer/testnet/contract/CBWUFF7UUVBDMRMYSM5MTETL5LVOXWMZEHX4ZISZUVBC55SJKM7635XE) · [ICE](https://stellar.expert/explorer/testnet/contract/CAI4XNFTZTBF3MGO5HT3VRRAPHEMWIDK7WVE5SX3VPN5GRDPWWJKD5XR).

**Cómo circula el valor:**
- Comprar en la tienda quema la mitad del pago, así que el suministro de STAR baja con el uso.
- Los recursos que metes en una partida se queman.
- Al liquidar se acuñan solo los recursos vendidos más un sobrante con tope, y el DEX nativo les da precio
  frente a XLM y USDC. Los mercados están en Soroswap; las ofertas iniciales a 0,01 XLM se cancelaron el 23 de diciembre de 2026.

### Catálogo de ítems (Armory)

Los ítems son semifungibles: cada uno tiene un `id` y cada jugador un saldo de unidades. Los que se equipan
para una partida se queman al despegar, a través de `Vault.open`.

| id | Ítem | Categoría | Rareza | Suministro máximo | Precio |
|---|---|---|---|---|---|
| 1 | Casco Aurora | Skin | Común | Ilimitado | 25 STAR |
| 2 | Casco Nebulosa | Skin | Rara | 5.000 | 80 STAR |
| 3 | Casco Consenso Dorado | Skin | Épica | 500 | 250 STAR |
| 4 | Casco Horizonte de Eventos | Skin | Legendaria | 50 | 900 STAR |
| 101 | Escuadra de interceptores | Escuadrón | Común | Ilimitado | 40 STAR |
| 102 | Ala de fragatas | Escuadrón | Rara | 5.000 | 120 STAR |
| 103 | Pareja de mechas | Escuadrón | Común | Ilimitado | 60 STAR |
| 111 | Plano: torreta de plasma | Plano | Común | Ilimitado | 60 STAR |
| 112 | Plano: faro de consenso | Plano | Épica | 500 | 400 STAR |
| 201 | Facción Anclas de Soroban | Facción | Rara | 1.000 | 300 STAR |
| 202 | Facción Validadores | Facción | Épica | 500 | 450 STAR |

La versión del navegador usa por ahora un catálogo reducido de 6 ítems (tres cascos, dos escuadras y un
plano), con las mismas reglas.

### Assets visuales

**Portada** ([`game/src/landing/`](game/src/landing)): las imágenes y los siete videos del viaje son arte conceptual creado con
Kling AI, igual que los tres comandantes del tutorial. Las voces de los comandantes y la
música se generaron con ElevenLabs, en español e inglés. Las capturas y los clips que aparecen después son del juego real; en los de batalla, las flotas se
colocaron a propósito para la toma.

Fuera de esos retratos, en el juego no hay modelos ni texturas externos: todo se genera en código con Three.js (geometrías, shaders y
texturas de ruido pintadas en canvas). El juego pesa unos 245 KB comprimido y los datos del ecosistema se
cargan aparte (93 KB).

**Universo** ([`game/src/world/`](game/src/world))

| Asset | Dónde aparece | Cómo es |
|---|---|---|
| Planetas de proyecto | 897 proyectos | Texturas de ruido procedural con un tipo de mundo por galaxia (gaseoso, helado, oceánico, volcánico, desértico, selva…), atmósfera del color del estado y rotación propia ([`planets.ts`](game/src/world/planets.ts)) |
| Constelaciones | Cada galaxia | Árbol de expansión mínima entre los planetas de la galaxia, para que las figuras no se crucen ([`atlas.ts`](game/src/world/atlas.ts)) |
| Territorio | Borde de cada galaxia | Anillo y banda del color de la galaxia, más brillante en la que estás |
| Estación de anillo | DEX nativo | Anillo habitable giratorio con radios, hub con franja de ventanas, alas solares y baliza |
| Bazar orbital | Mercado de la Armería | Espina con módulos y anillos de contenedores de colores |
| Puerto de carga | Puerto Comercial | Plataforma hexagonal, brazos de atraque con luces de pista y fragatas amarradas |
| Radiotelescopio | Observatorio Raven | Antena principal que barre el cielo y antenas menores |
| Ciudadela | Sectores de la Frontera | Muralla hexagonal, torres con luces y escudo del color del dueño |
| Satélites | Nodos de información | Validador, bóveda, reactor, forja y repetidor según la galaxia ([`stations.ts`](game/src/world/stations.ts)) |
| Puerta de salto y tráfico | Rutas entre galaxias | Anillo segmentado con portal; cargueros y lanzaderas instanciados con toberas |
| Estaciones de socios | 43 socios | Aguja con anillo y paneles solares, dibujadas en una sola pasada |

**Partida RTS** ([`game/src/render/`](game/src/render))

| Asset | Archivo | Cómo es |
|---|---|---|
| 14 edificios y 6 unidades | [`models.ts`](game/src/render/models.ts) | Ver las tablas de [edificios](#edificios-de-la-estación) y [unidades](#unidades) |
| Miniaturas | [`thumbs.ts`](game/src/render/thumbs.ts) | El mismo modelo 3D renderizado una vez en un lienzo aparte para los botones y tarjetas |
| Íconos | [`icons.ts`](game/src/render/icons.ts) | Íconos vectoriales propios (rejilla 24 × 24) que se ven igual en el HUD y sobre los módulos en 3D |
| Mercado Central | [`market.ts`](game/src/render/market.ts) | Plataforma octogonal dorada, lonja con cúpula, anillo de muelles que gira y tres monedas de los recursos |
| Agujeros negros | [`blackhole.ts`](game/src/render/blackhole.ts) | Horizonte negro, anillo de fotones, disco de acreción con shader y un remolino que marca hasta dónde frena |
| Agujeros de gusano | [`wormhole.ts`](game/src/render/wormhole.ts) | Portales en espiral con pilares, uno turquesa y otro rosa por par |
| Acabado de los materiales | [`matter.ts`](game/src/render/matter.ts) | Ruido procedural, relieve, rugosidad, oclusión en huecos, luz de borde y sombras suaves en todo el juego |
| Niebla volumétrica | [`mist.ts`](game/src/render/mist.ts) | Bancos que se mueven, rayos de sol cortados por las sombras y aire que se enciende con cada disparo; se quita sola en equipos lentos |
| Atardecer de los mundos | [`land.ts`](game/src/surface/land.ts) | Sol bajo con contraluz, sombras largas, bruma dorada, rayos que rodean lo que tapa el sol y su camino en el agua |
| Disparos | [`glow.ts`](game/src/render/glow.ts) | Núcleo al rojo blanco con resplandor y funda del color del bando |
| Agua de los mundos | [`water.ts`](game/src/surface/water.ts) | Reflejo plano, espuma en la orilla y cáusticas en el fondo |
| Nebulosas | [`nebula.ts`](game/src/render/nebula.ts) | Nubes de sprites aditivos con relámpagos de luz |
| Cometas | [`comet.ts`](game/src/render/comet.ts) | Franja de aviso, núcleo helado con coma y cola de partículas |
| Planetas | [`models.ts`](game/src/render/models.ts) | Shader con grietas de magma que crecen con el daño; estallido con onda de choque, rocas y polvo ([`fx.ts`](game/src/render/fx.ts)) |

**Datos** ([`game/src/world/data/raven.json`](game/src/world/data/raven.json)): instantánea de la API
pública de [Stellar Scout](https://stellarlight.xyz) (licencia MIT) con proyectos, financiación del SCF, TVL
(DefiLlama), auditorías, stablecoins, RWA, actividad de desarrollo, hackathons y socios.

## Cómo jugar en local

```bash
cd game
pnpm install
pnpm dev          # http://localhost:5174
pnpm test         # 260 pruebas: simulaciones, contrato, economía, atlas e idiomas
pnpm build        # comprobación de tipos y build de producción
pnpm snapshot     # refresca los datos del ecosistema
```

Para ver una base completa al instante, abre `http://localhost:5174/?vitrina`, despliega **Entrenar una batalla suelta** y pulsa **Guerra total**.

**En el teléfono:** deja el pulgar en la palanca y la nave avanza sola: muévelo a los lados para girar y arriba o abajo para subir o bajar. Arrastra la pantalla para mirar alrededor y pellizca para acercarte. En la Guerra total, toca una unidad
y luego su destino; con un dedo mueves el mapa, **Área** dibuja un recuadro para elegir y los edificios se pegan al hexágono libre más cercano.

**Controles del universo:** clic en un planeta y la nave va sola, o la pilotas: **W** avanza, **A** y **D** giran, con dos dedos en el trackpad (o arrastrando el ratón) miras y apuntas, **Espacio** sube, **C** baja, **Shift** turbo, **F** o el botón **Ir** para volar a lo que miras, **V** nave, cabina o mapa. El primer vuelo lo enseña paso a paso y en **Ayuda** se repite · clic en un portal para saltar a otra galaxia · pellizco o rueda para el zoom · **X** DEX · **M** Monedas (saldos y fabricar) · **O** Observatorio ·
**N** Astillero · **J** Misiones · **I** Inventario · **H** Ayuda · **/** buscar.

**Controles de la partida:**

| Acción | Cómo |
|---|---|
| Seleccionar | Clic, o arrastrar un recuadro |
| Minar, mover, atacar, reparar | Clic derecho sobre el asteroide, el punto, el enemigo o el módulo |
| Construir | Elige un dron y pulsa el botón (o su tecla) del edificio |
| Atacar en movimiento o bombardear un planeta | **Ctrl** + clic derecho |
| Cruzar un agujero de gusano | Clic derecho sobre una de sus bocas |
| Comerciar | Lleva una nave o un robot al Mercado Central y usa el panel |
| Cancelar lo último de la cola | **⌫** |
| Grupos de unidades | **Ctrl** + número para guardar, número para recuperar |
| Mover la cámara | Bordes de la pantalla, flechas o el minimapa; rueda para el zoom |

## Contratos

```bash
cd contracts
cargo test                       # 104 pruebas
stellar contract build           # WASM optimizado
DISPUTE_WINDOW=600 ../infra/deploy.sh   # despliega la economía en testnet
GALAXY=C... ISSUER=sc-recursos ../infra/deploy-mine.sh   # despliega Mine y sus recursos
```

El script crea las identidades, emite los activos y sus SAC, despliega Conquest, Armory y Vault, carga el
catálogo, reparte STAR, siembra el DEX, cede la emisión de recursos a Vault y bloquea el emisor. Más
detalles en [docs/ECOSISTEMA.md](docs/ECOSISTEMA.md).

## Estructura

```
game/
  src/landing/   portada: película que avanza con el scroll y capturas; el juego 3D solo se descarga al pulsar «Jugar»
  scripts/       landing-frames.mjs convierte los videos de la portada en cuadros
  src/ui/guide.ts  tutorial hablado: el comandante de tu bando enseña cada modo la primera vez que lo juegas
  src/world/     Universo: economía, mapa, atlas de Raven, planetas, órbitas, HUD y Observatorio
  src/conquest/  batalla rápida: simulación determinista, rival, planetas y pantalla
  src/sim/       simulación determinista de la partida (sin Three.js): mapa, combate, mercado, eventos
  src/render/    render 3D procedural con Three.js: modelos, miniaturas, íconos y elementos del mapa
  src/ui/        HUD, entrada, guía de objetivos y menús de la partida
  src/chain/     wallet con passkey, sesión de juego, clientes de los contratos, CCTP y direcciones de los despliegues
  src/i18n/      inglés y español
  server/        servicio para agentes: revisa órdenes, cobra con x402 y prepara transacciones sin firmar
  scripts/       instantánea del ecosistema (pnpm snapshot)
  test/          pruebas
contracts/       contratos Soroban en Rust: galaxy, duel, market, mine, profile, rewards, anchor, conquest, armory, vault
infra/           despliegue con la CLI de Stellar
docs/            documentación del ecosistema y capturas (docs/img)
```

## Hecho antes y durante el hackathon

- **Antes (25 al 28 de noviembre de 2026):** el universo 3D, el modo largo de estrategia y los contratos Conquest, Armory y Vault.
- **Durante Stellar Hacks: Full Orbit (desde el 14 de diciembre de 2026):** la batalla rápida de conquista, el contrato Galaxy y su repetición en la red, el mapa compartido, las wallets con passkey y sus sesiones, los contratos Duel, Mine, Market, Profile, Rewards y Anchor, el aviso de 24 horas para cambios del administrador, USDC por CCTP, los gráficos y el menú nuevos, y la versión en inglés. El historial de cambios enseña cada paso.

## Próximos pasos

La [hoja de ruta](docs/HOJA-DE-RUTA.md) dice qué iría a mainnet, qué se queda en testnet y cómo comprobar cada paso. Además, en el juego:

- Firmar con la wallet las compras y las partidas de la guerra total, y un servicio verificador que las vuelva a simular.
- Relayer con servidor para pagar las comisiones en mainnet.
- Enseñar a la IA rival a usar el Mercado Central, los agujeros de gusano y las nebulosas.

## Equipo

Hecho por [MarxMad](https://github.com/MarxMad), que también lleva [GA-Asso](https://github.com/GA-Asso), la cuenta donde vive este
repositorio.

## Licencia

[MIT](LICENSE) para el código. Los [archivos multimedia](MEDIA-LICENSE.md) (música, voces, videos e imágenes) no entran en ella. Los nombres
y logos de los proyectos son de sus dueños; aparecer en el mapa no significa que estén afiliados ni que respalden el juego.

**Herramientas de IA:** escribimos el código con ayuda de Claude. El arte de la portada es de Kling AI; las voces y la música, de ElevenLabs.
