# Los ocho mundos

[English](WORLDS.md) · Volver al [README](../README.es.md#aterriza-y-aprende) · Contratos que usa cada uno: [Mapa de contratos por actividad](MAPA-DE-CONTRATOS.md)

Cada mundo es de un proyecto real de Stellar. Esta página dice qué se puede hacer en cada uno, qué es real en testnet y qué es simulación.

Blend es el más completo: un laboratorio de frascos gigantes con cuatro experimentos. Juntas depósitos en un pool común, provocas
un problema en uno de tres pools aislados y ves cómo su respaldo cubre la pérdida, y bajas el precio de una garantía hasta que
el préstamo se subasta. Los frascos son un diseño nuestro inspirado en la marca del proyecto.

Soroswap es un cruce morado donde las monedas viajan por caminos de luz, con cuatro sitios propios:

- **El portal de cambio.** Un cambio real entre XLM, USDC, CETES y TESOURO, firmado con tu passkey.
- **El pool que se inclina.** Eliges el tamaño de un cambio y ves moverse dos tanques y la curva del precio, con las reservas de ahora de Soroswap en testnet. No mueve dinero.
- **La mesa de rutas.** Compara todos los caminos entre dos monedas con los precios de ahora en testnet y enciende el que más entrega. No mueve dinero.
- **El tren de todo o nada.** Una simulación de por qué un cambio con varios pasos se cumple completo o se deshace.

Aquarius es una costa violeta de agua que brilla, donde una ánfora flotante mantiene llena una fuente. Tiene tres sitios:

- **El manantial de AQUA.** El [pool real de XLM y AQUA de Aquarius en testnet](https://stellar.expert/explorer/testnet/contract/CCSXYUVLYALKJGIIYMGYLZI447VS6TDWFTVDL43B4IKK2WERHLWUVCRC). Cambias XLM por AQUA, aportas las dos
  monedas, ves caer tus premios en AQUA segundo a segundo, los cobras y retiras. Entre lecturas, el contador se estima con el ritmo de premios del propio pool. Código: [`game/src/chain/aqua.ts`](../game/src/chain/aqua.ts).
- **La marea de los votos.** Una simulación de cómo los votos deciden a dónde van los premios, con el mínimo de 0,5 % y el tope de 10 % por mercado de Aquarius.
- **El glaciar de ICE.** Una simulación de bloquear AQUA para tener poder de voto: hasta diez veces por tres años, y se derrite con el tiempo.

El pool es de Aquarius, no nuestro, y ellos programan sus premios: si se pausan, el juego lo dice.

DeFindex es un valle verde de engranes que giran, con una puerta de bóveda gigante que se abre al encender las torres:

- **La bóveda de XLM.** La [bóveda real de DeFindex en testnet](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6). Depositas XLM, recibes participaciones y las retiras cuando quieras. El 28 de diciembre de 2026 su encargado no tenía nada invertido, así que no ganaba intereses, y el juego lo dice.
- **El tablero de estrategias.** Una simulación: repartes el dinero entre tres estrategias, detienes una y rescatas sus fondos a la bóveda.
- **Los dos ahorradores.** Una simulación con cifras inventadas: Ana entra pronto y Leo, tarde. Calculas cuánto vale cada participación y por qué nadie se lleva lo que ganó el otro.
- **Los cuatro puestos.** Quién puede mover el dinero, quién atiende emergencias, quién nombra a los demás y quién puede retirar. Los puestos salen del [contrato publicado de DeFindex](https://github.com/paltalabs/defindex/blob/main/apps/contracts/vault/src/lib.rs).
- **La alarma de las estrategias.** Seis estrategias trabajan a tu alrededor. Cuando una falla, llegas antes de que se vacíe: ocho rescates en un minuto.

Reflector es una llanura lila con un faro cuyos espejos se pasan la luz:

- **Los precios del oráculo.** BTC, ETH, SOL y XLM, leídos en vivo del [contrato de precios de Reflector en testnet](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63), con hace cuánto se guardaron. No pide wallet.
- **La votación de los nodos.** Una simulación: eliges cuántos de siete nodos mienten y ves qué precio se guarda. Más de la mitad tiene que firmar el mismo.
- **La última hora.** Trece cristales, uno por cada uno de los últimos precios que el oráculo guardó de verdad en testnet, cada cinco minutos. Eliges XLM, BTC, ETH o SOL y te mueves por la hora.
- **El tablero de espejos.** Giras los espejos para llevar un rayo de luz, un precio de fuera, hasta el oráculo. Tres tableros.
- **El precio fresco.** Sigues la luz del faro antes de que tu precio se haga viejo y evitas la roja.

La bóveda y el contrato de precios son de esos proyectos, no nuestros.

Varial es un glaciar azul bajo auroras que se mueven, con una llave gigante en el centro:

- **La forja de llaves.** Tu navegador crea un par de llaves de Stellar de verdad y abre su cuenta en testnet, sin wallet. La llave secreta no se enseña ni se guarda, y desaparece al salir.
- **El sello de la firma.** Firmas un pago y alguien cambia la cantidad: la puerta comprueba la firma y se cierra. La firma y la comprobación son reales; no se envía ningún pago.
- **El guardián de las doce palabras.** Cinco visitantes te piden algo. Decides en quién confiar y aprendes a reconocer los engaños de siempre.
- **Los cristales de la frase.** Cuatro cristales se encienden en un orden que tienes que repetir. Las mismas palabras en otro orden no abren una wallet.
- **El vuelo de la transacción.** Llevas tu transacción firmada por nueve aros, los validadores, antes de que se acabe el tiempo.

MoneyGram es un puerto rojo con banderines, boyas y agua turquesa:

- **La ventanilla de ida y vuelta.** Una simulación de cómo el efectivo se vuelve USDC y otra vez efectivo en otro país, sin comisiones ni datos personales.
- **El barco de los cinco segundos.** El juego envía un pago real de XLM entre dos cuentas desechables de testnet y el barco llega cuando Stellar lo confirma. Ves los segundos, la comisión y la transacción. No pasa por MoneyGram.
- **Los buzones de los memos.** Tres personas cobran en una misma cuenta. Lees el número pintado en cada pago, el memo, y lo mandas al buzón con ese número.
- **Las tres casetas.** ¿En cuál recibe más pesos tu familia? Las comisiones y los cambios son inventados, y con cada cantidad gana una distinta.
- **El reparto a contrarreloj.** Llevas seis envíos a la casa con el mismo número de referencia, contra el reloj. Los números se parecen a propósito.

Etherfuse es un valle verde fosforescente con arcos de píxeles y una imprenta de bonos gigante en el centro. Los retratos son los logos oficiales de sus seis bonos, tomados sin alterar de [la ficha de Stellar de Etherfuse](https://etherfuse.com/.well-known/stellar.toml):

- **El mostrador de los bonos.** Un cambio real de XLM por CETES (México) o TESOURO (Brasil) de prueba, por Soroswap en testnet y firmado con tu passkey ([ejemplo](https://stellar.expert/explorer/testnet/tx/5572eb710b488a9026de0d480259492c87b42915b130fc91121cce41477d5aa0)).
- **El jardín de los bonos.** Una simulación con un interés inventado: pasa el tiempo, sigues teniendo los mismos tokens y [cada uno vale más](https://support.etherfuse.com/articles/9435502372-how-stablebond-yield-works).
- **La balanza del respaldo.** Una simulación: lees cuatro noticias y mantienes un token en circulación por cada bono guardado.
- **La galería de los bonos.** ¿Qué gobierno debe el dinero que hay detrás de cada retrato?
- **La caza de los bonos.** Cualquiera puede crear un token llamado CETES. Atrapas los del emisor verificado y esquivas las copias.

Cada movimiento real en Blend, Soroswap, Aquarius, DeFindex o Etherfuse enseña el enlace a su transacción en Stellar mientras se confirma, al terminar y en una lista con los últimos.

![Aterrizaje en Blend, en inglés](img/landing-world-en.jpg)

**En Blend, el dinero se mueve en el protocolo real.** Los depósitos y préstamos ocurren en [el pool de Blend en testnet que acepta el USDC de Circle](https://stellar.expert/explorer/testnet/contract/CAPBMXIQTICKWFPWFDJWMAKBXBPJZUKLNONQH3MLPLLBKQ643CYN5PRW):

- **Depositar.** Desde el frasco grande depositas USDC, XLM, CETES o TESOURO de prueba (versiones de prueba de bonos de México y Brasil, de Etherfuse). Cinco frasquitos se llenan con tus intereses, segundo a segundo, y se vuelcan en el
  grande. La cantidad se lee del pool; entre lecturas se estima con la curva de intereses del propio pool.
- **Intercambiar.** En el arco de cambio pasas de unos activos a otros (XLM, USDC, CETES y TESOURO) por los mercados de Soroswap. Lo enseñan dos
  frascos: uno se vacía mientras el otro se llena. Una sola firma sirve aunque el cambio pase por otra moneda.
- **Máquina del tiempo.** Un reloj gigante junto a la pista responde «¿cuánto ganaría?». Dos controles mueven los días y la parte del pool que está prestada, y los frascos
  se llenan con la fórmula de intereses del propio pool y sus ajustes de hoy, leídos de la red. Es una simulación, lo dice, no mueve dinero y funciona sin wallet.
- **Pedir prestado.** Desde la balanza dejas XLM de garantía y recibes 10 USDC de prueba en una sola transacción. La balanza enseña entonces tu garantía y tu deuda
  reales. Bajar el precio de XLM y abrir la subasta son simulaciones, y lo dicen. Al devolver recuperas la garantía; los intereses se deben en unos USDC que el
  jugador no tiene, así que queda una deuda mínima con una pizca de XLM detrás.

No hay contrato nuestro de por medio: los fondos van de la wallet del jugador a Blend y vuelven, y cada movimiento pide su passkey. Es el mismo USDC en todo el juego:
lo que llega por el puente se puede depositar directo en Blend. El pool es de otra persona y cuelga del respaldo 2.0 de Blend; el único del 2.1 usa otro USDC. Sus
intereses son bajos (cerca de 0,003 % al año para USDC el 27 de diciembre), así que los frasquitos se ajustan a tu depósito. Son monedas de prueba, así que sus intereses no dicen nada de la red real. Código: [`game/src/chain/blend.ts`](../game/src/chain/blend.ts).

Cada torre y cada experimento acaban con una pregunta, y la cámara enseña lo que cambió.

Se entra con **Explorar** y luego **Aterrizar**, que deja elegir entre los ocho, o directo a uno: [Blend](https://stellar-conquer.vercel.app/?mundo=blend).
