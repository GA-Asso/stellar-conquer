# Hoja de ruta: de testnet a mainnet

[English](ROADMAP.md) · [Modelo de amenazas](MODELO-DE-AMENAZAS.md) · [Modelo de negocio](../README.es.md#modelo-de-negocio)

Es una propuesta, no una promesa. No hemos pedido ningún fondo y nada de esto está aprobado ni financiado. Las cifras son las metas que nos pondríamos.

## Qué va a mainnet y qué no

| Parte | Plan | Por qué |
|---|---|---|
| Galaxy (batallas y dueños) y Profile | Lo primero en mainnet | No guardan dinero y son el corazón del juego |
| Mundos que usan Blend, Soroswap, Aquarius, DeFindex y Etherfuse | Mainnet, de uno en uno | Los protocolos ya están ahí. Cada uno necesita sus límites y avisos |
| Premios en un planeta, pagados por su proyecto | Mainnet, con un contrato sencillo de premios | Hoy un proyecto pone un premio abriendo un mercado de predicciones, que además pide liquidez |
| Duel, Market y las apuestas de agentes | **Sin decidir.** Mientras tanto siguen en testnet | Con dinero real podrían pedir licencia de juego en cada país. Lo decidiremos con asesoría legal |
| Vender STAR | No está previsto | Pide revisión legal, y el juego funciona sin eso |

## Pasos

| # | Entrega | Está terminado cuando |
|---|---|---|
| 1 | **Contrato de premios.** Un proyecto deposita un premio; lo cobra quien conquista su planeta y lo conserva al cierre. Sin ganador se devuelve | Pruebas publicadas, dirección en testnet y un premio pagado entre cuentas que no sean nuestras |
| 2 | **Prueba con personas.** Al menos 20 jugadores de fuera del equipo | Un resumen público: cuántos terminaron el tutorial, conquistaron un planeta y volvieron, y qué falló |
| 3 | **Informe para proyectos.** Visitas y conquistas de su planeta | Un proyecto de fuera del equipo lo usa con su propio premio |
| 4 | **Seguridad antes de mainnet.** Varias firmas para administrar Galaxy, un rival que nadie pueda predecir, un plan de vigilancia y una auditoría independiente | Los hallazgos se publican con sus arreglos |
| 5 | **Mainnet.** Galaxy, Profile y premios, más un mundo DeFi | Direcciones, código reproducible y la primera conquista de alguien que no conozcamos |

**Cómo lo mediríamos:** conquistas en la red de cuentas que no sean nuestras y premios pagados. Las dos cosas se leen en los contratos, sin tener que creernos.

## Frente a los criterios del Stellar Community Fund

Nuestra lectura de sus [criterios](https://stellar.gitbook.io/scf-handbook/scf-awards/build-award/submission-criteria) y [reglas oficiales](https://stellar.gitbook.io/scf-handbook/scf-awards/official-rules-for-submissions) el 29 de diciembre de 2026.

| Pide | Cómo estamos |
|---|---|
| Un uso claro de Stellar en lo principal | Listo: el contrato decide cada conquista. [Arquitectura](CONTRATOS.md) |
| Contratos de código abierto | Listo: MIT |
| Detalle técnico y arquitectura completa | Listo para lo que existe; el contrato de premios aún no está diseñado |
| Usar piezas que ya existen | Listo en testnet: Blend, Soroswap, Aquarius, DeFindex, Reflector, CCTP y cuentas de OpenZeppelin |
| Modelo de amenazas y plan de vigilancia | [Modelo de amenazas](MODELO-DE-AMENAZAS.md) escrito; falta el plan de vigilancia |
| Declarar el uso de IA | Listo: [en el README](../README.es.md#licencia) |
| Ser distinto de lo que ya se financió | En parte. [Warmancer](https://lumenloop.com/projects/warmancer) es un juego de estrategia y [Dogstar](https://lumenloop.com/projects/dogstar) enseña DeFi jugando. Nosotros juntamos las dos ideas en un mapa de proyectos reales, con resultados que comprueba el contrato |
| Usuarios o una necesidad comprobada | **Falta.** Por eso el paso 2 va de los primeros |
| Nada de juegos de azar | **Por resolver:** Duel y Market son apuestas con monedas de prueba. Preguntaríamos al fondo antes de presentarnos |

Sin usuarios todavía, la entrada realista es un [Instaward](https://stellar.gitbook.io/scf-handbook/scf-awards/instawards): un premio pequeño para un trabajo de 30 días, a través de un capítulo local de embajadores. Los pasos 1 y 2 tienen ese tamaño.
