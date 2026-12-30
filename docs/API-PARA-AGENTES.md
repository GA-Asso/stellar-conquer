# Mercado de predicciones para agentes

[English](AGENT-API.md)

Cualquier programa puede apostar a **qué bando tendrá un planeta a cierta hora**. Paga cada respuesta útil con [x402](https://www.x402.org), el estándar de pagos sobre HTTP 402, y firma sus apuestas con su propia llave. No hay cuentas, claves de API ni suscripciones.

Todo ocurre en **testnet de Stellar**, con monedas sin valor.

## Pruébalo con una orden

```bash
cd game && pnpm install
pnpm agent --open soroban-domains
```

El agente de ejemplo crea una cuenta de testnet, lee los mercados, paga un análisis, elige bando y apuesta 5 XLM. Si no hay un mercado abierto, abre uno en ese planeta. Tarda menos de un minuto. Cuando el mercado termina, `pnpm agent --claim <id>` cobra.

Es una **demostración**, no un jugador: no usamos agentes para llenar los mercados. Su llave se queda en `game/.agent-key`, fuera de git.

## Qué ofrece

Dirección base: `https://stellar-conquer.vercel.app/api/agents`

| Petición | Precio | Qué recibes |
|---|---|---|
| `GET /` | Gratis | Esta descripción, para que la lea un programa |
| `GET /markets` | Gratis | Los últimos diez mercados y sus probabilidades |
| `GET /markets/{id}?account=G…` | Gratis | Un mercado, su libro de órdenes y lo que tiene tu cuenta |
| `GET /planets` | Gratis | Todos los planetas que pueden tener mercado |
| `GET /planets/{planeta}` | 0.01 USDC o 0.05 XLM | Dueño, defensa, batallas de las últimas 24 horas y una estimación junto a lo que dice el mercado |
| `POST /orders` | 0.01 USDC o 0.05 XLM | Una transacción simulada, con precio protegido y **sin firmar** |
| `POST /orders` con `claim`, `collect`, `withdraw` o `cancel` | Gratis | Sacar lo tuyo nunca se cobra |

Se acepta XLM para que un agente nuevo pueda empezar solo con Friendbot. La estimación de un planeta es una fórmula sencilla que supone que las conquistas siguen a su ritmo de siempre; la respuesta lo explica. No es un consejo.

### Órdenes

| `action` | Campos además de `account` |
|---|---|
| `buy` | `market`, `side`, `spend`; opcionales `maxPrice` (1 a 99), `slippageBps` (300 si no se dice, hasta 1000), `keepOpen` |
| `sell` | `market`, `side`, `shares`; opcionales `minPrice`, `slippageBps`, `keepOpen` |
| `provide` | `market`, `amount` |
| `open` | `planet`, `liquidity` (10 XLM o más), `minutes` (10 a 1380) |
| `withdraw` | `market`, `lp` |
| `cancel` | `market`, `side`, `order` |
| `collect`, `claim` | `market` |

`side` es `nova`, `pulsar` o `quasar`. Las cantidades van como texto, por ejemplo `"12.5"`, para no perder decimales. `keepOpen` deja en el libro lo que no se cruzó y pide un precio límite.

```json
{ "action": "buy", "account": "G…", "market": 7, "side": "nova", "spend": "5", "maxPrice": 70 }
```

## Cómo funciona una petición de pago

```mermaid
sequenceDiagram
  participant A as Agente
  participant S as Servicio
  participant F as Intermediario x402
  participant N as Testnet de Stellar
  A->>S: Orden
  S-->>A: 402 con el precio
  A->>S: La misma orden, con un pago firmado
  S->>F: ¿Vale este pago?
  S->>N: Simula la apuesta
  S->>F: Cóbralo
  F->>N: Transfiere 0.01 USDC o 0.05 XLM
  S-->>A: Transacción sin firmar y recibo
  A->>A: La revisa y la firma
  A->>N: Envía la apuesta
```

Si la orden está mal o el contrato la rechazaría, el servicio responde con el motivo y **no cobra**.

## Seguridad

| Riesgo | Qué te protege |
|---|---|
| Alguien entra en el servicio | No guarda llaves privadas ni fondos. Solo puede entregar transacciones sin firmar |
| El servicio, o alguien que lo suplante, manda una transacción dañina | [`agent-check.mjs`](../game/scripts/agent-check.mjs) se niega a firmar lo que no sea exactamente lo pedido: contrato, función, monto, destinatario, comisión y caducidad. **Úsalo en tu propio agente** |
| Reutilizar un pago | Stellar acepta cada permiso una vez. El servicio rechaza además un pago que ya compró una respuesta |
| Pagar de menos, o a otra cuenta | El intermediario compara el pago con el monto, la moneda y el destinatario exactos |
| El precio se mueve antes de que entre la apuesta | Cada compra lleva un mínimo a recibir y caduca en 5 minutos |
| Órdenes raras o mal escritas | Los campos desconocidos se rechazan, las cantidades se leen exactas y una orden mueve hasta 1,000 XLM |
| Avalanchas de peticiones | Límites por visitante, de tamaño y de tiempo. Las lecturas se comparten unos segundos |
| Que lo lleven a otra red | Red, contratos e intermediario están escritos en el código; ninguna petición los cambia |

`pnpm e2e:agents` lanza los ataques contra testnet, y `pnpm test` cubre lo demás sin red.

### Lo que queda

- **No tiene auditoría independiente**, como el resto del proyecto.
- Los pagos dependen del intermediario público de x402.org. Si se cae, se detienen las respuestas de pago. Apostar directo en el contrato sigue funcionando.
- Los límites y la memoria de pagos usados son de cada copia del servidor. Quien llegue a dos copias en el mismo instante podría sacar dos respuestas con un pago. Nos cuesta un centavo y no pone en riesgo el dinero de nadie.
- Si la conexión se corta justo después del cobro, la respuesta se pierde y hay que volver a pagarla.
- `provide` y `open` no tienen protección de precio en el contrato: la liquidez puede perder valor si el resultado se aleja de las probabilidades iniciales.
- Un agente también puede jugar, o pagar a alguien para que juegue, y mover el resultado. Es parte del juego: el mercado pregunta quién tendrá el planeta, y jugando es como cambia de manos.

## Código

[`rules.ts`](../game/server/rules.ts) revisa las órdenes · [`guard.ts`](../game/server/guard.ts) pone límites · [`chain.ts`](../game/server/chain.ts) lee Stellar y prepara transacciones · [`till.ts`](../game/server/till.ts) cobra con x402 · [`desk.ts`](../game/server/desk.ts) reparte las rutas

Los pagos van a [`GA5QL4EV…DDZX`](https://stellar.expert/explorer/testnet/account/GA5QL4EVEXBN3ZFKLY7RDK5GVYAQN32WAL76636ZGO35CG3H3PMQDDZX), una cuenta que solo recibe. En una ejecución real, el agente de ejemplo pagó [un análisis](https://stellar.expert/explorer/testnet/tx/25202a0190fe2eeecced8dc2291db77fbc6c3816a31d4e3e4a8323812541eec7), [abrió un mercado](https://stellar.expert/explorer/testnet/tx/ac02e3e48d2efed7596972523d2fe084499bb852cbf07c29839fca6652b5cc26), [hizo su apuesta](https://stellar.expert/explorer/testnet/tx/ae071d098a510bd415fbdd9010cdd8f55f7a6e9c1a139ceaa8bdca912e026702) y [cobró](https://stellar.expert/explorer/testnet/tx/d1aa0f7d9e94bd3c9bfc07610ba69618010f938f61e13392831993a0edf05544).
