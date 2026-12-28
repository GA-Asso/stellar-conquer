# Contratos: arquitectura y revisión de seguridad

[English](CONTRACTS.md) · Código: [`contracts/`](../contracts) · Direcciones: [`deployment.testnet.json`](../game/src/chain/deployment.testnet.json)

Todo corre en Stellar **testnet**, con activos de prueba sin valor.

## Vista general

```mermaid
flowchart LR
  P([Jugador · passkey]) --> W[Cuenta-contrato]
  S([Llave de sesión, 24 h]) --> W
  W -->|start · conquer · resign| G[Galaxy]
  W -->|open · bet| D[Duel XLM / USDC]
  W -->|open · trade · provide| F[Market]
  W -->|build| M[Mine]
  W -->|spend| Q[Rewards]
  B([Cualquiera]) -->|win| Q
  W -->|set · clear| N[Profile]
  B -->|settle| K[Anchor]
  K <-->|vende o compra| L[(Mercados de Soroswap)]
  D -->|start · outcome| G
  F -->|planet| G
  M -->|planet| G
  D <-->|apuestas y pagos| T[(XLM · USDC)]
  F <-->|acciones, liquidez y pagos| T
  M -->|emite · quema| R[(LITHIUM · HELIUM3 · TITANIUM · ICE)]
  Q -->|outcome · pilot| G
  Q <-->|premios y compras| V[(STAR · LMN · MTL · NRG)]
  A([Administrador]) -->|anuncia, espera 24 h, aplica| G
```

**Galaxy es la única fuente de verdad.** Decide quién ganó repitiendo la batalla. Duel, Market, Mine y Rewards le
preguntan a Galaxy y ninguno tiene administrador. Solo una función confía en el navegador: `cash`, en Rewards. Tiene un tope diario y el juego ya no la llama. Por eso Galaxy es el contrato que más hay que proteger.

Un segundo grupo, **Conquest, Armory y Vault**, es la economía del modo largo de estrategia. Está desplegado y probado, pero
el juego todavía no lo llama.

| Contrato | Guarda dinero | Administrador | Actualizable | Confía en |
|---|---|---|---|---|
| Galaxy | No | Sí, con 24 h de aviso | Sí, con 24 h de aviso | Nadie |
| Duel | Sí: los botes abiertos | No | No | Galaxy y el token |
| Market | Sí: acciones, órdenes y liquidez | No | No | Galaxy y el token |
| Mine | No, pero es el único emisor | No | No | Galaxy |
| Rewards | Sí: el fondo de premios | No | No | Galaxy y los tokens. `cash` también confía en el navegador, hasta un tope diario |
| Anchor | Sí: la reserva del precio | No | No | Soroswap y los tokens |
| Profile | No | No | No | Nadie |
| Conquest | Sí: recompensas en STAR y fianzas | Sí | Sí | La firma de un verificador externo |
| Armory | Los ítems a la venta | Sí | Sí | Su administrador |
| Vault | No, pero emite LMN, MTL y NRG | Sí | Sí | El verificador y Armory |

## Una conquista, paso a paso

```mermaid
sequenceDiagram
  participant B as Navegador
  participant D as Duel
  participant G as Galaxy
  participant M as Mine
  B->>D: open(apuesta, planeta, prueba)
  D->>G: start(planeta, prueba)
  G-->>D: semilla al azar
  Note over B: la batalla se juega aquí, de 1 a 5 minutos
  B->>G: conquer(órdenes)
  Note over G: repite cada instante y mueve él mismo al rival
  G-->>B: nuevo dueño
  B->>D: claim()
  D->>G: outcome(semilla)
  G-->>D: Won
  B->>M: mine(planeta)
  M->>G: planet()
  M-->>B: 25 unidades de su recurso
```

Sin apuesta, el navegador llama directo a `Galaxy.start` con la llave de sesión y Duel no participa.

## Galaxy

El mapa compartido. Guarda qué bando controla cada planeta.

| Función | Quién firma | Qué hace |
|---|---|---|
| `start` | Jugador | Comprueba el planeta en el catálogo, fija para siempre el bando del piloto, sortea la semilla y abre la batalla |
| `conquer` | Jugador | Repite la batalla con las órdenes. Si el jugador gana, el planeta cambia de manos |
| `resign` | Jugador | Abandona la batalla abierta |
| `outcome` | Nadie | `Open`, `Won` o `Lost`, para otros contratos |
| `announce` · `apply` · `cancel` | Administrador | Cambia el código, el catálogo o el administrador, 24 horas después de anunciarlo |
| `notice` · `planet` · `pilot` · `battle` · `catalog` | Nadie | Lecturas |

- **Órdenes, no resultados.** Cada orden ocupa 4 bytes. Una sola orden imposible anula la batalla entera.
- **Solo enteros.** La misma simulación existe en TypeScript y en Rust.
- **Catálogo en 32 bytes.** Los 878 planetas, su defensa y su primer dueño caben en una raíz de Merkle; cada batalla lleva
  su prueba. Hojas y nodos usan prefijos distintos, así que un nodo no puede pasar por planeta.
- **Almacenamiento.** Planetas, pilotos y victorias son permanentes. Las batallas abiertas son temporales y caducan en una hora.

## Duel

Pronósticos sobre una batalla en vivo. Hay una copia por moneda.

| Función | Quién firma | Qué hace |
|---|---|---|
| `open` | Passkey del piloto | Abre la batalla en Galaxy y apuesta de 1 a 500 por sí mismo |
| `bet` | Passkey de quien apuesta | Apoya al piloto o va en su contra, durante 90 segundos |
| `claim` | Nadie | Paga a `who` lo suyo. El dinero solo puede ir a `who` |
| `duel` · `bet_of` · `recent` | Nadie | Lecturas |

- El lado que acierta recupera lo suyo y se reparte el lado perdedor, menos un 2 %. Si nadie va en contra, se devuelve todo.
- Cada lado acepta como máximo lo que puso el piloto.
- El estado se guarda antes de mover dinero, y Soroban no permite volver a entrar en un contrato a medias.

## Market

Un mercado de predicciones sobre qué bando tendrá un planeta a una hora dada, con libro de órdenes y AMM. Funciona en XLM.

| Función | Quién firma | Qué hace |
|---|---|---|
| `open` | Passkey de quien lo abre | Abre un mercado sobre un planeta con 10 a 50.000 XLM de liquidez, por 10 minutos a 23 horas |
| `trade` | Passkey de quien opera | Compra o vende acciones contra el libro y el AMM, con precio límite y un mínimo a recibir |
| `cancel` | Passkey del dueño | Quita una orden y devuelve lo que guardaba |
| `split` · `merge` | Passkey de quien opera | Cambia 1 XLM por una acción de cada bando, y al revés |
| `provide` · `withdraw` | Passkey de quien aporta | Pone o retira liquidez del AMM |
| `collect` | Nadie | Entrega lo de las órdenes que alguien tomó. El dinero solo puede ir a su dueño |
| `observe` | Nadie | Anota quién tiene el planeta ahora, como prueba para el cierre |
| `settle` · `claim` | Nadie | Pasada la hora, decide según Galaxy y paga a cada quien lo suyo |
| `quote` · `market` · `book` · `position` · `recent` | Nadie | Lecturas |

- **Los precios son probabilidades.** 1 XLM crea una acción de cada bando, así que el contrato siempre guarda 1 XLM por juego y no
  puede deber más. El AMM mantiene constante el producto de sus tres saldos.
- **Primero el mejor precio.** `trade` recorre hasta 8 órdenes del libro y completa con el AMM hasta el precio de cada una. El
  libro guarda 16 órdenes por lado; si está lleno, una mejor saca a la peor, que recupera su dinero.
- **Comisiones:** 1 % para la liquidez en lo que pase por el AMM y 1 % para la tesorería, a cargo de quien toma. Dejar una orden
  esperando es gratis.
- **Se deja de operar a las cuatro quintas partes del tiempo**, para que nadie compre un resultado ya decidido. Tope: 100.000 XLM
  por mercado.
- **Si no se puede demostrar el dueño**, o el planeta está libre, cada acción paga un tercio.

Sustituye a **Forecast** (23 de diciembre de 2026), una versión más simple con un bote común que el juego ya no llama. Su código sigue en `contracts/forecast`.

## Profile

El nombre y la bio corta que un jugador decide hacer públicos.

| Función | Quién firma | Qué hace |
|---|---|---|
| `set` | Passkey del jugador | Publica o cambia su perfil: nombre de hasta 96 bytes, bio de hasta 640, sin caracteres de control |
| `clear` | Passkey del jugador | Lo quita. Las transacciones pasadas siguen en el historial de la red |
| `get` | Nadie | Lectura |

- Nadie puede escribir el perfil de otro y no hay administrador. La llave de sesión de 24 h no sirve aquí: solo vale para Galaxy.
- Cualquiera puede llamar al contrato sin pasar por el juego, así que el juego limpia cada nombre que lee.

## Mine

Los planetas conquistados producen recursos del juego, emitidos como activos de Stellar.

| Función | Quién firma | Qué hace |
|---|---|---|
| `mine` | Nadie | Emite lo que produjo el planeta. Solo puede ir al dueño que dice Galaxy |
| `build` | Dueño | Quema recursos para un robot (doble producción) o un satélite (triple almacén) |
| `yields` · `kind` · `resources` | Nadie | Lecturas |

- Cada conquista paga 25 unidades y después 10 por hora, con almacén para 24 horas.
- La cuenta emisora está bloqueada (peso 0) y Mine administra los cuatro activos.

## Rewards

Lleva a la wallet lo que gana el jugador y cobra lo que gasta. Dirección: [`CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7`](https://stellar.expert/explorer/testnet/contract/CAZFCGUVA67GAXD5Y4H5H7S6DNNAZ7ZSAEIMZ4ZEVQWFI52OY7HIWNA7).
Hash del WASM: `32de9e4dbde5d2870d4e816c068c74de86e30e36cf4b8c6963e8662e73f0b238`.

| Función | Quién firma | Qué hace |
|---|---|---|
| `win` | Nadie | Le pregunta a Galaxy si el jugador ganó esa batalla y paga 10 STAR, 20 LMN, 20 MTL y 10 NRG, una vez por batalla |
| `cash` | La passkey del jugador | **El juego no la usa desde el 24 de diciembre de 2026.** Paga lo que contó el navegador. Hace falta una victoria en Galaxy; hasta 50 STAR y 300 de cada otra moneda por jugador y día. Devuelve lo que pagó de verdad |
| `spend` | La passkey del jugador | Cobra una compra. La mitad del STAR se quema y el resto vuelve al fondo. El ítem lo entrega el juego: el contrato solo guarda el recibo |
| `left` · `paid` | Nadie | Leen |

- Del fondo salen como mucho 5,000 STAR y 20,000 de cada otra moneda al día, entre todos los jugadores.
- No puede emitir, no tiene administrador ni se puede actualizar. El fondo (100,000 STAR y 200,000 de cada otra moneda) solo sale por `win` y `cash`.
- `win` no pide firma porque el premio solo puede ir a quien ganó. Si la red falla, el juego lo intenta otra vez en la siguiente visita.
- Comprobado en testnet con `game/scripts/e2e-rewards.mjs`: [un premio](https://stellar.expert/explorer/testnet/tx/03a58e8fe74e5fc8460ce7a11d78d6f3f15be3c0e4ef4542f2fb7157d488e0c0), [80 STAR pedidos y 50 pagados](https://stellar.expert/explorer/testnet/tx/6991e9a9141f577a11ae91b93f4045e8c75647b60c5e36e9518a6f43dec5a868) por el tope
  diario y [una compra](https://stellar.expert/explorer/testnet/tx/a2b8a1beb4125082bb53924433430b5a999ab85d28bd9907934664d56def71f6). Cobrar dos veces la misma victoria, o sin haber ganado, fue rechazado.

## Anchor

Mantiene cerca de su precio los mercados de STAR, LMN, MTL y NRG. Dirección: [`CCPHHNU3GZGMZYWGORTFD65EYLKSHRANBBJS6YW7PMMP4DFCOJ4OTP36`](https://stellar.expert/explorer/testnet/contract/CCPHHNU3GZGMZYWGORTFD65EYLKSHRANBBJS6YW7PMMP4DFCOJ4OTP36).
Hash del WASM: `a85038d4a09fc779881c883558d6b1a4b8b6fd83f182ddc21706d20d61f42756`.

| Función | Quién firma | Qué hace |
|---|---|---|
| `settle` | Nadie | Si un mercado se aleja más de un 2 % de su precio, vende la moneda cuando está cara o la compra cuando está barata, lo justo para devolverlo |
| `market` | Nadie | Lee el mercado y el precio de una moneda |

- Precios, fijados al desplegarlo: STAR 1, LMN 0,10, MTL 0,15 y NRG 0,25 XLM. **Son en XLM, no en dólares.**
- Nunca opera a peor precio que el objetivo: mover el mercado a propósito para aprovecharse le cuesta a quien lo hace.
- Empezó con 50.000 STAR, 100.000 LMN, 100.000 MTL, 100.000 NRG y 1.500 XLM. El precio aguanta mientras dure esa reserva.
- No tiene administrador ni se puede actualizar: nadie, tampoco nosotros, puede sacar la reserva ni cambiar los precios.
- El juego lo llama cuando alguien abre el DEX y encuentra un precio fuera de sitio. También puede hacerlo cualquiera.
- Primer uso en testnet: vendió 1.178,88 STAR por 2.863,29 XLM y 816,49 LMN por 86,10 XLM, y los dos mercados volvieron a su precio.

## Pools de liquidez

Los cinco mercados que la tesorería del juego abrió en Soroswap (cuatro el 23 de diciembre de 2026, STAR / USDC el 27), con `infra/seed-dex.sh`. El código es de
Soroswap, no nuestro, y nuestra revisión no lo cubre. La primera liquidez la pusimos nosotros y fijó el primer precio.

| Pool | Dirección | Lo que pusimos |
|---|---|---|
| STAR / XLM | [`CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S`](https://stellar.expert/explorer/testnet/contract/CALAQ5WT46RRBS6KYRTBJJYLUGSCEZDIBV6KVGYLM6BABYUSUTQZM45S) | 2,000 STAR + 2,000 XLM |
| STAR / USDC | [`CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W`](https://stellar.expert/explorer/testnet/contract/CBXAM5NRVT7GROQPVZC73UIDNOOHWDMMTD2CCVVRSZROVUIBNFXXL77W) | 4.078 STAR + 1.560 USDC |
| LMN / XLM | [`CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6`](https://stellar.expert/explorer/testnet/contract/CAYGIJS6XZ6YOGFC3B3Z3E2HNSALU4SIJ737O4KSDCHSWYLWPYVTO2B6) | 15,000 LMN + 1,500 XLM |
| MTL / XLM | [`CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY`](https://stellar.expert/explorer/testnet/contract/CDA44KJMQNIWDWNMZZROKYD4POYXDYOE4ZYJXKC4CNAK4KZI2C2VGKLY) | 10,000 MTL + 1,500 XLM |
| NRG / XLM | [`CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5`](https://stellar.expert/explorer/testnet/contract/CDJUBKLHATUROWEIWS3PCO5NSAS7QDRM2ZALLZ3NUQIUEMC5HEXW6VH5) | 6,000 NRG + 1,500 XLM |

El juego usa además el [pool USDC / XLM](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS), que ya existía.

## Conquest, Armory y Vault

- **Conquest** paga STAR por partidas de Guerra total. Un verificador firma el resultado (`report`), cualquiera puede
  impugnarlo con una fianza durante la ventana (`dispute`), el administrador resuelve (`resolve`) y el ganador cobra
  (`claim`). Hay topes por jugador, por día y por pareja de rivales.
- **Armory** guarda los ítems: tienda oficial (se quema la mitad de cada pago) y mercado entre jugadores con un 5 % de
  regalía. Lo que está a la venta queda en el contrato. `consume` pide la autorización de la bóveda y la del dueño.
- **Vault** une la partida con la economía. `deposit` quema recursos, `sell` anota ventas y `settle` emite el resultado
  firmado por el verificador, con topes diarios.

---

# Revisión de seguridad

**22 de diciembre de 2026.** Es una revisión propia, hecha con Claude, un modelo de IA. **No es una auditoría
independiente.** Antes de manejar dinero real, los contratos necesitan una.

**Método:** leímos los seis contratos línea por línea, escribimos una prueba que fallaba para los hallazgos principales
antes de corregirlos, enviamos 20,000 batallas hostiles a la repetición, liquidamos 3,000 duelos al azar y comparamos 4,000
partidas nuevas entre TypeScript y Rust. También comprobamos que el código en testnet coincidía con el repositorio y que las
dos cuentas emisoras estaban bloqueadas.

> **Estado:** todos los hallazgos de abajo están corregidos en este repositorio. Galaxy y Duel ya usan la versión
> corregida en testnet desde el 23 de diciembre de 2026 ([actualización](https://stellar.expert/explorer/testnet/tx/d057101765405198f7853e1350973cbe8336fe1b05a34a5efb25ebbbd41bd805)). Vault y
> Conquest se actualizaron el mismo día. Armory sigue allí con la anterior, pero el juego no lo llama.

Galaxy cambió otra vez el 24 de diciembre de 2026 para repetir los seis mapas de batalla ([actualización](https://stellar.expert/explorer/testnet/tx/af6b9b2e0aa0cf48fc6133fad70d2df90e671c4f822724bf03989aa51dd677a1)). Ese cambio es posterior a esta revisión.

## Hallazgos

| # | Gravedad | Contrato | Problema | Arreglo |
|---|---|---|---|---|
| 1 | Alta | Galaxy | La llave del administrador podía cambiar el código o el catálogo al instante. Quien la robara podía decidir duelos abiertos y emitir recursos, porque Duel y Mine confían en Galaxy | Todo cambio se anuncia en la red y espera 24 horas. Una batalla dura como mucho una hora, así que ningún cambio alcanza a un duelo abierto |
| 2 | Media | Galaxy | Dos aliados que atacaban a la vez el mismo planeta podían conquistarlo los dos: el segundo se lo quitaba al primero y Mine pagaba el botín dos veces | Si un aliado ya lo tiene, se lo queda. La victoria sigue contando para quien apostó |
| 3 | Media | Duel | Si la tesorería no podía recibir la comisión (por ejemplo, sin trustline de USDC), nadie podía cobrar y el bote quedaba congelado | Un fallo al pagar la comisión ya no detiene los cobros |
| 4 | Media | Conquest | Cualquiera podía llamar a `claim` por el ganador con el presupuesto del día agotado y dejarlo con 0 STAR | Solo cobra el ganador |
| 5 | Baja | Conquest | Las recompensas podían gastar las fianzas en custodia, y una fianza podía no devolverse | Las fianzas se cuentan aparte |
| 6 | Baja | Armory | El administrador podía ampliar una edición limitada ya vendida | Una edición limitada solo puede reducirse |
| 7 | Baja | Juego | La pantalla permitía más de las 600 órdenes que acepta Galaxy, y una victoria muy larga podía rechazarse | El juego aplica el mismo límite |
| 8 | Baja | Armory, Vault | Se aceptaba una configuración equivocada al desplegar (regalía mayor al 100 %, activos de menos) | El constructor la rechaza |
| 9 | Informativa | Galaxy | Una llave de administrador perdida o filtrada no se podía reemplazar | Ya se puede cambiar, con las mismas 24 horas de aviso |

## Riesgos conocidos que aceptamos en testnet

- **Rewards y Anchor son posteriores a esta revisión.** Se escribieron el 23 de diciembre de 2026 y tienen 5 pruebas cada uno.
- **La reserva de Anchor se puede acabar.** Si mucha gente vende la misma moneda, se queda sin XLM y el precio vuelve a moverse libre.
  Tampoco puede nadie recuperar lo que quede dentro.
- **De `cash` se puede abusar.** El juego ya no la llama, pero el contrato no se puede cambiar. Quien ya ganó una batalla puede cobrar el tope diario sin haberlo ganado, y repetirlo con varias
  cuentas hasta el tope común del día. Las monedas no valen nada, y a ese ritmo el fondo duraría al menos 20 días en STAR y 10 en las demás. Cuando se acabe, no habrá
  premios hasta que alguien envíe más monedas.
- **Profile también es posterior a esta revisión.** Tiene 3 pruebas y no guarda dinero. Los nombres no son únicos ni se
  moderan: por eso el juego siempre muestra la dirección al lado.
- **Market es posterior a esta revisión.** Se escribió el 26 de diciembre de 2026 y tiene 27 pruebas, entre ellas operaciones al
  azar que comprueban que siempre guarda lo suficiente para pagar, pero no entró en la revisión línea por línea de arriba.
- **Un ataque tardío puede enturbiar un resultado en Market.** Si un planeta cambia de manos justo después de la hora y nadie llamó
  a `observe`, el dueño no se puede demostrar y cada acción paga un tercio. El juego llama a `observe` tras cada conquista para evitarlo.
- **La liquidez puede perder dinero en Market.** Es la contraparte de quien acierta, y la comisión solo lo compensa si se opera bastante.
- **Alguien puede comprar y después conquistar.** Así es el juego, pero los precios reflejan quién está dispuesto a pelear, no solo opiniones.
- **Un piloto puede perder a propósito** con un cómplice en contra. El tope por lado limita el daño, pero no lo evita.
- **El rival es predecible.** Con la semilla, un programa puede buscar una partida ganadora antes de que terminen los 90
  segundos. Un piloto también puede descartar una batalla y pedir otra semilla. Con dinero real haría falta un azar que se
  revele al cerrar las apuestas.
- **Una persona puede tener varias cuentas** y pasarse un planeta entre bandos para repetir el botín. Cada vuelta cuesta una
  batalla completa, y los recursos no valen nada.
- **El administrador de Vault tiene que esperar.** Hasta el 23 de diciembre de 2026, una llave robada podía emitir LMN, MTL y NRG sin
  límite y vendérselos a la reserva de Anchor. Ahora todo cambio se anuncia y espera 24 horas, como en Galaxy
  ([actualización](https://stellar.expert/explorer/testnet/tx/7356f9e312bcd320e42d5ae1f853e7c71bb7b1f4af9d807aa3fd6e7565b75d36)). Da tiempo a reaccionar, pero hay que cambiar la llave robada dentro de ese día.
- **El administrador de Conquest también tiene que esperar** ([actualización](https://stellar.expert/explorer/testnet/tx/756868b3f51efe1761299df4b66938bcff52671a213278534bf50a5ce618174d)). Guarda el fondo de temporada, 40 millones de
  STAR, y una llave robada se lo habría podido llevar al momento.
- **Armory conserva un administrador sin aviso previo**, y Conquest y Vault dependen de una sola llave de verificador. Necesitan
  una firma múltiple antes de usarse. El juego no los llama.
- **La tesorería y la administración dependen de una sola llave cada una.** Necesitan varias firmas antes de manejar dinero real.
- **Una llave de sesión robada** puede jugar, rendirse o sustituir batallas hasta 24 horas, y eso podría perder un duelo
  abierto. No puede mover fondos.
- **Todo en la red tiene un plazo de vida.** En testnet una entrada nueva dura 7 días y se puede alargar hasta 180; los datos temporales duran al menos 1 hora. Al vencer, los contratos y saldos se archivan, no se pierden: la siguiente llamada que los necesite los restaura y paga la renta. El juego guarda los planetas 90 días y una batalla abierta 2 horas. `node infra/keep-alive.mjs status` muestra cuánto le queda a cada contrato, activo y saldo; `renew` los alarga. (Valores de la red leídos el 23 dic 2026.)
- **Testnet se borra** de dos a cuatro veces al año, con aviso de al menos dos semanas. La documentación de Stellar no lista más reinicios en 2026 ni fechas para 2027. Después de un reinicio hay que desplegar otra vez los contratos. Los servidores RPC públicos guardan unos 7 días de transacciones; los exploradores, las anteriores.
- **Smart Account Kit**, el cliente de passkeys, no ha completado una auditoría pública.

## La web

Revisada el 23 de diciembre de 2026 con la guía de seguridad de Stellar que ofrece Raven.

- **Solo se ejecuta código propio.** Una política de seguridad bloquea el código inyectado y cualquier conexión a un servidor que el
  juego no use. Lo comprobamos con la compilación de producción: un código inyectado no se ejecutó y una petición a otro sitio fue rechazada.
- **Nadie puede meter el juego dentro de otra página** para engañar a un jugador y que firme.
- **El texto que viene de fuera nunca se trata como código:** nombres de pilotos, planetas y mensajes de error. No encontramos forma
  de aprovecharlo antes, pero algunos mensajes de error no se filtraban.
- **Lo que guarda el navegador:** una llave de sesión de 24 horas que solo puede llamar a Galaxy y una cuenta desechable de testnet
  que paga comisiones. La llave de la wallet es la passkey y nunca sale del dispositivo.

## Revisado sin encontrar problemas

- Firmas ausentes o sustituibles, cobros dobles, reentrada y pagos por encima del bote.
- Desbordes de enteros: la compilación mantiene la comprobación, así que se revierte en vez de dar un número equivocado.
- Planetas, defensas o pruebas falsas, y batallas enviadas antes de lo que duran.
- Firmas reutilizadas en otro contrato u otra red: incluyen la dirección del contrato.
- Que alguien inicialice un contrato antes que nosotros: la configuración se fija en el constructor.
- Costo: la batalla de muestra más cara usa 167 de los 400 millones de instrucciones que admite una transacción.

## Cómo repetirlo

```bash
cd contracts
cargo test                                      # 104 pruebas
stellar contract build
cargo test -p galaxy -- --ignored --nocapture   # costo real de las batallas más largas
```

¿Encontraste algo? Abre un issue en el repositorio.
