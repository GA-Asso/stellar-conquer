# Modelo de amenazas

[English](THREAT-MODEL.md) · [Arquitectura y nuestra revisión](CONTRATOS.md) · [Política de seguridad](../SECURITY.md#política-de-seguridad)

Sigue las preguntas STRIDE que recomienda la [guía de seguridad de Stellar](https://developers.stellar.org/docs/build/security-docs/threat-modeling). Lo escribió el equipo con ayuda de Claude, un modelo de IA, el 29 de diciembre de 2026. No es una auditoría.

## Qué protegemos

| Qué | Dónde vive | Quién lo puede mover |
|---|---|---|
| De quién es cada planeta | Galaxy | Solo una victoria que Galaxy repite |
| Apuestas, acciones y liquidez | Duel y Market | Sus reglas. Sin administrador y sin cambios posibles |
| Fondo de premios y reserva de precio | Rewards y Anchor | Sus reglas. Sin administrador y sin cambios posibles |
| El dinero del jugador | Su cuenta inteligente | Su passkey |

El navegador, los agentes y nuestro propio servidor están del lado en el que no se confía: ninguno puede decidir un ganador.

## Amenazas

La gravedad supone dinero real. En testnet las monedas no valen nada.

| ID | Amenaza | Gravedad | Qué la frena | Prueba | Qué queda |
|---|---|---|---|---|---|
| Spoof.1 | Jugar o apostar en nombre de otro | Alta | Cada acción pide la firma de su dueño | `betting_needs_the_bettors_signature`, `moving_money_needs_its_owner`, `nobody_writes_for_someone_else` | Los nombres de la clasificación no son únicos: a cada jugador lo identifica su dirección |
| Spoof.2 | Robo de la llave de sesión de 24 horas | Media | Solo puede llamar a Galaxy y caduca sola | La regla en [`wallet.ts`](../game/src/chain/wallet.ts); la caducidad en [`session.test.ts`](../game/test/session.test.ts) | Podría perder o abandonar una batalla abierta, y con ella un duelo |
| Tamper.1 | Declarar una victoria que no ocurrió | Crítica | Galaxy repite las órdenes con su propia semilla y su catálogo | `rejects_what_did_not_happen`, `the_catalog_cannot_be_faked`, `hostile_orders_never_break_the_replay` | Prueba que las órdenes ganan, no que las diera una persona |
| Tamper.2 | El navegador y el contrato no coinciden | Alta | 120 batallas de muestra, repetidas en los dos lados | `same_result_as_the_game` | Cambiar una regla en un solo lado: la prueba falla |
| Tamper.3 | Buscar una partida ganadora con la semilla | Alta | La batalla no se puede enviar antes de lo que dura; las apuestas cierran a los 90 segundos | `rejects_what_did_not_happen`, `rules_of_the_bets` | **Abierta:** el rival es predecible. Con dinero real hace falta azar que se revele después de cerrar las apuestas |
| Tamper.4 | Mover el precio de un pool para ganarle a Anchor | Media | Mover el precio cuesta más de lo que Anchor devuelve | `pushing_the_price_to_profit_from_it_loses_money` | La reserva se puede acabar |
| Repud.1 | Negar una conquista, apuesta o pago | Baja | Cada uno es una transacción pública | [Ejemplos](EN-LA-RED.md) | Los servidores públicos guardan unos 7 días; los exploradores, el resto |
| Info.1 | Relacionar a un jugador con sus movimientos | Baja | No pedimos correo ni nombre | [Política de seguridad](../SECURITY.md#política-de-seguridad) | Lo que está en una red pública lo puede ver cualquiera |
| Deny.1 | Congelar un pago | Alta | Si falla el cobro de la comisión, los demás cobran igual | `a_broken_treasury_does_not_freeze_the_pot`, `a_broken_treasury_does_not_freeze_the_market` | Si la moneda misma deja de funcionar, el contrato no puede pagar |
| Deny.2 | Una batalla o un mercado que no cabe en una transacción | Media | Límites de órdenes, comprobados en el peor caso | `the_longest_match_fits_in_a_transaction`, `the_worst_trade_fits_in_a_transaction` | Los límites de la red pueden cambiar |
| Deny.3 | Vaciar el fondo de premios | Media | Topes diarios, y cada victoria paga una vez | `nobody_can_drain_the_pot_in_a_day`, `a_victory_pays_once_and_without_a_signature` | `cash` confía en el navegador hasta su tope. El juego no la llama, pero el contrato la conserva |
| Deny.4 | Se cae un servidor de Stellar | Baja | El juego le pregunta también a otro | [`sturdy.test.ts`](../game/test/sturdy.test.ts) | Podrían fallar los dos |
| Elev.1 | Roban la llave que administra Galaxy y deciden apuestas abiertas | Crítica | Cada cambio se anuncia en la red y espera 24 horas; una batalla dura una hora como máximo | `the_admin_cannot_change_anything_without_notice`, `the_admin_key_can_be_replaced` | **Abierta:** es una sola llave. Hacen falta varias firmas |
| Elev.2 | Emitir recursos sin conquistar | Alta | Solo Mine los emite, y le pregunta a Galaxy | `nobody_else_can_print_resources`, `only_the_owner_builds_and_only_with_enough_resources` | Una persona puede pasarse un planeta entre cuentas para repetir el botín |
| Web.1 | Código inyectado en la web, o el juego dentro de otra página | Alta | Política de seguridad con una lista cerrada de servidores | [`security.test.ts`](../game/test/security.test.ts) | Quien controle el alojamiento controla la web. La passkey todavía tiene que firmar |
| Web.2 | Un agente paga dos veces o firma una apuesta que no pidió | Alta | Cada pago sirve una vez, y el agente revisa la transacción antes de firmar | [`agents.test.ts`](../game/test/agents.test.ts), `pnpm e2e:agents` | Dos copias del servidor en el mismo instante podrían aceptar un pago dos veces: un centavo |

## Antes de usar dinero real

1. Una auditoría independiente de Galaxy y de cada contrato que guarde fondos.
2. Varias firmas para administrar Galaxy.
3. Un rival que nadie pueda predecir antes de que cierren las apuestas.
4. Un plan de vigilancia hecho con esta tabla: anuncios del administrador, pagos raros y saldos frente a lo que el contrato debe.
5. Revisión legal. Si las apuestas llegan a mainnet está [sin decidir](HOJA-DE-RUTA.md).
