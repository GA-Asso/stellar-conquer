# Evidencia, pregunta por pregunta

[English](EVIDENCE.md) · [Cómo ejecutarlo](../AGENTS.md) · [Qué es real y qué es simulado](../README.es.md#qué-es-real-y-qué-es-simulado)

Qué afirmamos, dónde está y cómo comprobarlo, en el orden de las cuatro preguntas del jurado de Stellar Hacks: Full Orbit. Cada parte termina con lo que sigue flojo.

```bash
git clone --depth 1 https://github.com/GA-Asso/stellar-conquer
cd stellar-conquer/game && pnpm install && pnpm verify
```

`pnpm verify` hace todas las comprobaciones que no piden llaves ni wallet: pruebas, construcción, formato, enlaces de la documentación, contratos y estado de testnet. Sin Rust o sin red, esa fila dice «skipped» (no comprobado). `pnpm verify --json` entrega lo mismo a un programa.

## 1. ¿Compila, funciona y hace lo que dice el README?

| Afirmación | Cómo comprobarla |
|---|---|
| Compila y pasa sus pruebas | `pnpm verify`: 259 pruebas del juego y 104 de contratos. [GitHub](https://github.com/GA-Asso/stellar-conquer/actions/workflows/tests.yml) las repite en cada subida a `main` |
| Se puede probar sin wallet | [`/?tour`](https://stellar-conquer.vercel.app/?tour) |
| Nuestros contratos están en testnet y apuntan unos a otros | `pnpm check:testnet`. Solo lee |
| El código en la red es el de este repositorio | `pnpm check:testnet --build`. La excepción es Armory: hay una versión anterior desplegada y el juego no la llama |
| Una victoria falsa se rechaza y una real cambia el dueño | `pnpm e2e:battle` juega una batalla entera con una cuenta nueva, de 3 a 5 minutos. Un ejemplo anterior: [conquista](https://stellar.expert/explorer/testnet/tx/4b5d5a7cdfe4a9b17801f26de5c1fbe37d0b955d97db9d280a8c0596ca6df6fc) |
| Las apuestas se pagan sin oráculo | `pnpm e2e:duel` abre, apuesta, recibe un rechazo al cobrar antes de tiempo y cobra. Unos 40 segundos |
| El servicio para agentes rechaza pagos repetidos, cortos o desviados | `pnpm dev` y después `pnpm e2e:agents` |

**Lo que sigue flojo.** La tienda, la fabricación, las naves y la Guerra total corren en el navegador, no en la red. Conquest, Armory y Vault están desplegados pero sin uso. La passkey necesita a una persona con huella, rostro o PIN, así que ningún programa cubre ese paso.

## 2. ¿Es nuevo para Stellar?

| Afirmación | Dónde |
|---|---|
| Un contrato repite una batalla en tiempo real de 3 a 5 minutos, rival incluido, en una transacción | [`sim.rs`](../contracts/galaxy/src/sim.rs). Pruebas en `contracts/galaxy`: `same_result_as_the_game`, `the_longest_match_fits_in_a_transaction` |
| Un mercado de predicciones se decide con ese resultado, y quien compró puede ir a jugar por él | [`market`](../contracts/market/src/lib.rs). Prueba en `contracts/market`: `a_lone_player_buys_conquers_and_collects` |
| Ocho mundos donde el protocolo de verdad es parte del juego | [Qué hace cada mundo](MUNDOS.md), con lo real y lo simulado de cada uno |
| Un agente puede pagar un análisis, revisar una apuesta sin firmar y firmarla con su propia llave | [Mercado de predicciones para agentes](API-PARA-AGENTES.md) |

**Lo que sigue flojo.** Repetir una partida en un contrato no es solo nuestro. [Lo que ya existe](../README.es.md#qué-hay-de-nuevo) nombra los proyectos más parecidos, cuatro de ellos en este mismo hackathon.

## 3. ¿Para quién es y lo usarían?

| Afirmación | Dónde |
|---|---|
| Para jugadores: gratis, en el navegador, sin extensión ni frase de recuperación | [Qué es](../README.es.md#qué-es) |
| Para quien llega nuevo: una forma de conocer el ecosistema | 878 proyectos del directorio de Raven son planetas; para ganar uno abres la web del proyecto |
| Para los proyectos: un premio en su propio planeta | Funciona en testnet con Market. El [modelo de negocio](../README.es.md#modelo-de-negocio) dice qué está en marcha y qué está planeado |
| Hay un plan para llegar a mainnet | [Hoja de ruta](HOJA-DE-RUTA.md), con la forma de comprobar cada paso |

**Lo que sigue flojo.** Es nuestro punto más débil. Ha jugado poca gente de fuera del equipo, ningún proyecto ha pagado un premio y casi todas las conquistas del mapa son de nuestras wallets de prueba. No tenemos cifras de uso que enseñar.

## 4. ¿Confiaría otro programador en el código?

| Afirmación | Dónde |
|---|---|
| Dos versiones de las reglas que se mantienen iguales | [`contract.test.ts`](../game/test/contract.test.ts): 120 batallas de muestra que escribe TypeScript y repite Rust |
| El dinero siempre cuadra | Pruebas en `contracts/duel` y `contracts/market`: `the_pot_always_balances`, `the_money_always_balances`, `never_pays_more_than_it_holds` |
| Amenazas conocidas, qué frena cada una y qué queda | [Modelo de amenazas](MODELO-DE-AMENAZAS.md) · [nuestra revisión](CONTRATOS.md#revisión-de-seguridad) |
| Tipos estrictos, un solo formato y ninguna dependencia con fallos conocidos | [`tsconfig.json`](../game/tsconfig.json), `pnpm format:check`, `pnpm audit --prod` (comprobado el 29 de diciembre de 2026) |
| La documentación no enlaza cosas que no existen | `pnpm check:docs` revisa los enlaces locales y las pruebas de contratos citadas aquí |
| Cómo cambiarlo | [Contribuir](../CONTRIBUTING.md) · [Estructura](../README.es.md#estructura) |

**Lo que sigue flojo.** No hay auditoría independiente. Algunos archivos de pantalla son largos: `hud.ts` y `universe.ts` pasan de 2,000 líneas. Los comentarios del código están en español. Escribimos el código con ayuda de Claude, un modelo de IA, y la revisión también se hizo con él.

## Qué se construyó durante el hackathon

El juego existía antes: el universo 3D, el modo largo de estrategia y tres contratos son del 25 al 28 de noviembre de 2026. Todo lo demás empezó el 14 de diciembre. [Antes y durante](../README.es.md#hecho-antes-y-durante-el-hackathon) lo enumera, y las fechas están en el historial:

```bash
git fetch --unshallow
git log --since=2026-12-14 --reverse --format='%ad %s' --date=short
```
