// Los mundos donde se puede aterrizar. Cada uno enseña cómo funciona un proyecto: cuatro torres que hay que encender en
// el orden real de sus pasos. Datos contrastados el 24 dic 2026 con el directorio Raven, la documentación de Stellar y las
// auditorías publicadas. Sin Three.js: lo leen también el mapa y las pruebas.
import { tr } from '../i18n';
import type { Terrain } from './ground';

export type Prop = 'rock' | 'crystal' | 'bulb' | 'pine' | 'basalt' | 'coral' | 'tuft' | 'flask';
export interface Land extends Terrain {
  /** suelo: bajo, medio, alto y ladera */
  ground: [string, string, string, string];
  sky: {
    top: string;
    low: string;
    sun: string;
    moon: string;
    clouds: number;
    /** luz fría: el sol bajo no tira a dorado */ cold?: boolean;
  };
  /** suelo liso, como nieve: cuánto queda del grano y las piedras */ soft?: number;
  /** color de las torres y del polvo del aire */
  accent: string;
  liquid?: { color: string; glow: number };
  props: { kind: Prop; n: number; size: number; color: string; glow?: number }[];
}
/** pregunta corta que se responde antes de seguir; `why` explica la respuesta */
export interface Ask {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

export interface SurfaceWorld {
  /** nodo del mapa (ecosystem.ts): de ahí salen el nombre, la pregunta y el premio */
  node: string;
  place: string;
  goal: string;
  /** pregunta final propia; si falta, se usa la del nodo */
  quiz?: { q: string; options: string[]; answer: number };
  /** en su orden de verdad */
  steps: { name: string; text: string; ask?: Ask }[];
  land: Land;
}

export const WORLDS: SurfaceWorld[] = [
  {
    node: 'blend',
    place: tr('El Gran Laboratorio'),
    goal: tr('Sigue el camino de un préstamo, desde el fondo común hasta la devolución.'),
    steps: [
      {
        name: tr('Nace un pool'),
        text: tr(
          'Cualquiera puede crear un pool de préstamos y decidir qué activos acepta. Cada pool está aislado: si uno tiene problemas, los demás siguen igual.',
        ),
        ask: {
          q: tr('¿Quién puede crear un pool en Blend?'),
          options: [tr('Solo un banco'), tr('Solo el equipo de Blend'), tr('Cualquiera')],
          answer: 2,
          why: tr('No hay que pedir permiso. Quien lo crea elige qué monedas acepta y con qué reglas.'),
        },
      },
      {
        name: tr('Unos depositan'),
        text: tr(
          'Con el pool ya creado, quienes tienen activos los depositan. Ese dinero queda disponible para prestar y gana intereses.',
        ),
        ask: {
          q: tr('¿De dónde salen los intereses?'),
          options: [tr('De lo que pagan quienes piden prestado'), tr('Blend los regala')],
          answer: 0,
          why: tr(
            'Quien pide prestado paga intereses. Una parte va al fondo de respaldo y el resto se reparte entre quienes depositaron.',
          ),
        },
      },
      {
        name: tr('Otros piden prestado'),
        text: tr(
          'Quien necesita fondos deja primero una garantía que vale más que lo que pide. Así, lo que depositaron los demás queda respaldado.',
        ),
        ask: {
          q: tr('¿Por qué la garantía vale más que el préstamo?'),
          options: [tr('Es una multa'), tr('Para tener margen si baja de precio'), tr('Para pagar menos intereses')],
          answer: 1,
          why: tr('Los precios se mueven. Ese margen da tiempo a reaccionar antes de que falte dinero.'),
        },
      },
      {
        name: tr('Se devuelve o se liquida'),
        text: tr(
          'Al devolver el préstamo con intereses se recupera la garantía. Si la garantía pierde demasiado valor, se subasta para cubrir la deuda.',
        ),
        ask: {
          q: tr('Devuelves todo el préstamo. ¿Qué pasa con tu garantía?'),
          options: [tr('La recuperas'), tr('Se queda en el pool'), tr('Se subasta')],
          answer: 0,
          why: tr('La garantía siempre fue tuya. Solo se subasta si pierde demasiado valor mientras debes.'),
        },
      },
    ],
    quiz: {
      q: tr('Si un pool pierde dinero, ¿qué les pasa a los demás?'),
      options: [
        tr('Pagan la pérdida entre todos'),
        tr('Siguen igual: cada pool está aislado'),
        tr('Se cierran hasta que se arregle'),
      ],
      answer: 1,
    },
    land: {
      seed: 11,
      amp: 20,
      freq: 0.011,
      ridge: 6,
      step: 5,
      sea: 0.4,
      sites: [
        { x: 38, z: 58, r: 7 },
        { x: -30, z: 60, r: 9 },
        { x: -62, z: -16, r: 15 },
        { x: 66, z: -82, r: 8 },
        { x: 12, z: 32, r: 9 },
        { x: -34, z: 90, r: 8 },
      ],
      ground: ['#1d4a3a', '#2f8a55', '#7fdc93', '#2c4150'],
      sky: { top: '#0d0f33', low: '#6d62c9', sun: '#fff3cf', moon: '#a26bf0', clouds: 0.55 },
      accent: '#3fe07a',
      liquid: { color: '#12a94a', glow: 0.22 },
      props: [
        { kind: 'tuft', n: 900, size: 1.1, color: '#4fbf66' },
        { kind: 'flask', n: 34, size: 2.6, color: '#a765ea', glow: 0.35 },
        { kind: 'flask', n: 30, size: 2.2, color: '#3aa7e8', glow: 0.35 },
        { kind: 'flask', n: 24, size: 2, color: '#f0913a', glow: 0.35 },
        { kind: 'rock', n: 110, size: 1.6, color: '#3d5560' },
        { kind: 'bulb', n: 60, size: 4.2, color: '#2fae74' },
        { kind: 'bulb', n: 26, size: 3.4, color: '#8f5fe0', glow: 0.2 },
      ],
    },
  },
  {
    node: 'soroswap',
    place: tr('El Cruce de Caminos'),
    goal: tr('Acompaña un cambio de moneda, desde que se pide hasta que llega.'),
    steps: [
      {
        name: tr('Pides un cambio'),
        text: tr(
          'Eliges qué moneda entregas y cuál quieres recibir. Todavía no se mueve nada: solo preguntas cuánto te darían.',
        ),
      },
      {
        name: tr('Se comparan mercados'),
        text: tr(
          'Con tu pedido, el agregador mira varios mercados de Stellar a la vez, no solo los pools de Soroswap.',
        ),
      },
      {
        name: tr('Se elige la ruta'),
        text: tr(
          'Con los precios delante se arma el mejor camino. Puede pasar por otra moneda en medio o repartir el cambio entre varios mercados.',
        ),
      },
      {
        name: tr('Firmas y llega'),
        text: tr('Al firmar, toda la ruta va en una sola transacción: o se cumple completa o no se mueve nada.'),
      },
    ],
    land: {
      seed: 27,
      amp: 13,
      freq: 0.011,
      ridge: 4,
      step: 0,
      sea: 0.3,
      sites: [
        { x: 0, z: 49, r: 15 },
        { x: -34, z: 62, r: 14, bare: 26 },
        { x: 36, z: 64, r: 14, bare: 26 },
        { x: 44, z: -26, r: 13, bare: 26 },
        { x: -52, z: -14, r: 12, bare: 26 },
      ],
      ground: ['#20144a', '#46309a', '#a88cf2', '#2c2058'],
      sky: { top: '#12082f', low: '#8a5fd8', sun: '#ffe0bf', moon: '#c08cff', clouds: 0.6 },
      accent: '#b68cff',
      liquid: { color: '#5a2fd0', glow: 0.22 },
      props: [
        { kind: 'tuft', n: 800, size: 1.1, color: '#7c5ad6' },
        { kind: 'crystal', n: 120, size: 3.4, color: '#b48cff', glow: 0.5 },
        { kind: 'bulb', n: 110, size: 4.2, color: '#c65be0', glow: 0.12 },
        { kind: 'pine', n: 80, size: 5, color: '#5b46b8' },
        { kind: 'rock', n: 110, size: 1.6, color: '#4a3d78' },
      ],
    },
  },
  {
    node: 'aquarius',
    place: tr('Las Mareas de AQUA'),
    goal: tr('Descubre cómo decide la comunidad a dónde van los premios.'),
    steps: [
      {
        name: tr('Bloqueas AQUA'),
        text: tr('AQUA es la moneda de Aquarius. Al bloquearla un tiempo recibes ICE, que es tu poder de voto.'),
      },
      {
        name: tr('Votas por un mercado'),
        text: tr('Usas tu ICE para votar por un par de monedas. Los votos de todos se suman.'),
      },
      {
        name: tr('Los premios se reparten'),
        text: tr(
          'Con los votos contados, los mercados elegidos reciben AQUA como premio para quien ponga liquidez en ellos.',
        ),
      },
      {
        name: tr('Llega la liquidez'),
        text: tr(
          'Atraídas por esos premios, más personas aportan sus monedas al mercado. Con más liquidez, cambiar sale mejor para todos.',
        ),
      },
    ],
    land: {
      seed: 39,
      amp: 12,
      freq: 0.012,
      ridge: 4,
      step: 0,
      sea: 0.2,
      sites: [
        { x: 0, z: 49, r: 15 },
        { x: -36, z: 62, r: 14, bare: 26 },
        { x: 38, z: 62, r: 14, bare: 26 },
        { x: 0, z: -56, r: 12, bare: 24 },
      ],
      ground: ['#f6e3ff', '#b79af0', '#6a4fc4', '#5a2f9c'],
      sky: { top: '#1b0f6b', low: '#5fd6ee', sun: '#ffe3f6', moon: '#ff9be8', clouds: 0.7 },
      accent: '#5fe6f5',
      liquid: { color: '#12bcd6', glow: 0.3 },
      props: [
        { kind: 'tuft', n: 800, size: 1.1, color: '#2fc4c9' },
        { kind: 'coral', n: 150, size: 3.2, color: '#ff7fd8', glow: 0.35 },
        { kind: 'coral', n: 80, size: 2.6, color: '#38e0e6', glow: 0.4 },
        { kind: 'bulb', n: 90, size: 4.4, color: '#a63fe0', glow: 0.18 },
        { kind: 'crystal', n: 46, size: 2.8, color: '#a8ecff', glow: 0.5 },
        { kind: 'rock', n: 110, size: 1.6, color: '#5a3a86' },
      ],
    },
  },
  {
    node: 'defindex',
    place: tr('La Colina de las Bóvedas'),
    goal: tr('Mira qué pasa con un ahorro desde que entra en la app.'),
    steps: [
      {
        name: tr('La app conecta'),
        text: tr(
          'Una wallet o una app integra DeFindex. Sus usuarios ven un botón de ahorro y no necesitan saber qué hay detrás.',
        ),
      },
      {
        name: tr('Ahorras en una bóveda'),
        text: tr(
          'Desde la app, tu depósito entra en una bóveda: un contrato que te da participaciones a cambio. Nadie más guarda tus fondos.',
        ),
      },
      {
        name: tr('La bóveda invierte'),
        text: tr(
          'La bóveda reparte lo depositado entre estrategias, por ejemplo prestar en un mercado de Stellar para ganar intereses.',
        ),
      },
      {
        name: tr('Retiras con lo ganado'),
        text: tr(
          'Cuando quieres salir, devuelves tus participaciones y recibes tu parte de lo que la bóveda tenga en ese momento.',
        ),
      },
    ],
    land: {
      seed: 52,
      amp: 22,
      freq: 0.009,
      ridge: 0,
      step: 0,
      sites: [
        { x: 0, z: 49, r: 15 },
        { x: -40, z: 60, r: 13, bare: 24 },
        { x: 40, z: 60, r: 13, bare: 24 },
        { x: 6, z: -58, r: 13, bare: 25 },
        { x: -78, z: 72, r: 14, bare: 24 },
        { x: 78, z: 72, r: 20, bare: 28 },
      ],
      ground: ['#1f6a56', '#6fbf6e', '#f2e48c', '#3d5a4c'],
      sky: { top: '#0c5a66', low: '#a8ecd8', sun: '#fff0c0', moon: '#ff9f7a', clouds: 0.7 },
      accent: '#c8f56a',
      props: [
        { kind: 'tuft', n: 900, size: 1.1, color: '#a8b84a' },
        { kind: 'bulb', n: 130, size: 4.2, color: '#ff8a5a' },
        { kind: 'pine', n: 110, size: 4.4, color: '#2f8f6a' },
        { kind: 'rock', n: 90, size: 1.6, color: '#8a7f66' },
      ],
    },
  },
  {
    node: 'reflector',
    place: tr('El Valle de los Espejos'),
    goal: tr('Averigua cómo entra un precio de fuera en la red sin que mande uno solo.'),
    steps: [
      {
        name: tr('Los nodos observan'),
        text: tr(
          'Organizaciones conocidas de Stellar mantienen nodos. Cada uno recoge precios por su cuenta, dentro y fuera de la red.',
        ),
      },
      {
        name: tr('Comparan resultados'),
        text: tr('Con sus datos ya recogidos, los nodos los limpian, los combinan y calculan el precio.'),
      },
      {
        name: tr('La mayoría firma'),
        text: tr(
          'El precio calculado solo vale si lo firma más de la mitad de los nodos. Uno solo no puede inventarlo.',
        ),
      },
      {
        name: tr('Los contratos lo leen'),
        text: tr(
          'Ya firmado, el precio queda guardado en el contrato del oráculo. Un mercado de préstamos, por ejemplo, lo consulta para valorar garantías.',
        ),
      },
    ],
    land: {
      seed: 68,
      amp: 6,
      freq: 0.012,
      ridge: 7,
      step: 0,
      sea: -2,
      sites: [
        { x: 0, z: 49, r: 15 },
        { x: -38, z: 60, r: 15, bare: 26 },
        { x: 38, z: 60, r: 14, bare: 26 },
        { x: -10, z: -58, r: 13, bare: 25 },
        { x: -78, z: 72, r: 14, bare: 24 },
        { x: 78, z: 72, r: 20, bare: 28 },
      ],
      ground: ['#a9b4e8', '#dfe4ff', '#ffffff', '#6a76b8'],
      sky: { top: '#141a5c', low: '#ffc4e6', sun: '#ffffff', moon: '#8fd8ff', clouds: 0.35 },
      accent: '#7fd6ff',
      liquid: { color: '#6f8fd8', glow: 0 },
      props: [
        { kind: 'crystal', n: 150, size: 3.4, color: '#bfe6ff', glow: 0.3 },
        { kind: 'basalt', n: 70, size: 3, color: '#7e8bb5' },
      ],
    },
  },
  {
    node: 'freighter',
    place: tr('El Glaciar de las Llaves'),
    goal: tr('Recorre lo que pasa al usar una wallet donde las llaves son tuyas.'),
    steps: [
      {
        name: tr('Creas tus llaves'),
        text: tr(
          'La wallet crea una llave pública, que puedes compartir, y una secreta que solo tienes tú. Guarda bien tu frase de recuperación.',
        ),
      },
      {
        name: tr('Una app te pide permiso'),
        text: tr(
          'Con tu cuenta lista, te conectas a una app. Ella propone una transacción, pero no puede mover nada por sí misma.',
        ),
      },
      {
        name: tr('Revisas y firmas'),
        text: tr(
          'Lees lo que la app propuso y decides. Si aceptas, tu llave firma dentro de la wallet: la app nunca la ve.',
        ),
      },
      {
        name: tr('La red lo confirma'),
        text: tr('La transacción firmada va a los validadores. En unos cinco segundos queda en el ledger.'),
      },
    ],
    land: {
      seed: 74,
      soft: 0.22,
      amp: 16,
      freq: 0.01,
      ridge: 14,
      step: 0,
      sites: [
        { x: 0, z: 49, r: 15, bare: 32 },
        { x: -40, z: 62, r: 14, bare: 26 },
        { x: 40, z: 62, r: 14, bare: 26 },
        { x: 7, z: -52, r: 12, bare: 24 },
        { x: -78, z: 72, r: 14, bare: 24 },
        { x: 78, z: 72, r: 20, bare: 28 },
      ],
      ground: ['#4a7cf0', '#c8dcff', '#ffffff', '#2f55b8'],
      sky: { top: '#020a3c', low: '#4f86ff', sun: '#e4eeff', moon: '#9db8ff', clouds: 0.15, cold: true },
      accent: '#3f8bff',
      props: [
        { kind: 'pine', n: 170, size: 5.6, color: '#7fb0ff' },
        { kind: 'crystal', n: 110, size: 3, color: '#4f8fff', glow: 0.6 },
        { kind: 'rock', n: 90, size: 1.8, color: '#5a78b8' },
      ],
    },
  },
  {
    node: 'moneygram',
    place: tr('El Puerto del Efectivo'),
    goal: tr('Convierte billetes en dólares digitales, y al revés.'),
    steps: [
      {
        name: tr('Pides ingresar efectivo'),
        text: tr(
          'Desde una wallet compatible eliges cuánto quieres ingresar y completas tus datos en la pantalla de MoneyGram.',
        ),
      },
      {
        name: tr('Vas a una agencia'),
        text: tr('Con la solicitud hecha, entregas los billetes en una agencia de MoneyGram que participe.'),
      },
      {
        name: tr('Recibes USDC'),
        text: tr(
          'Una vez entregado el efectivo, llega a tu wallet la misma cantidad en USDC, menos las comisiones. Ya puedes enviarlo por Stellar.',
        ),
      },
      {
        name: tr('Otra persona lo cobra'),
        text: tr(
          'Quien recibe ese USDC puede hacer el camino contrario: pedir un retiro y recoger efectivo en una agencia de su país.',
        ),
      },
    ],
    land: {
      seed: 86,
      amp: 15,
      freq: 0.013,
      ridge: 0,
      step: 3.5,
      sea: 0,
      sites: [
        { x: 0, z: 49, r: 13, bare: 26 },
        { x: -38, z: 62, r: 14, bare: 26 },
        { x: 38, z: 62, r: 14, bare: 26 },
        { x: -6, z: -58, r: 13, bare: 25 },
        { x: -78, z: 72, r: 14, bare: 24 },
        { x: 78, z: 72, r: 20, bare: 28 },
      ],
      ground: ['#ffd98a', '#ff9a78', '#f0403c', '#d8483f'],
      sky: { top: '#0f7fe6', low: '#6fdcf2', sun: '#fff4dc', moon: '#ffe08a', clouds: 0.5 },
      accent: '#ff3b3f',
      liquid: { color: '#12b4bc', glow: 0.12 },
      props: [
        { kind: 'tuft', n: 700, size: 1, color: '#ff8f6a' },
        { kind: 'bulb', n: 110, size: 4.6, color: '#f03a3a' },
        { kind: 'pine', n: 70, size: 4.6, color: '#1f9f8f' },
        { kind: 'coral', n: 80, size: 2.2, color: '#ffc24a' },
        { kind: 'rock', n: 100, size: 1.6, color: '#c98f76' },
      ],
    },
  },
  {
    node: 'etherfuse',
    place: tr('El Cañón de los Bonos'),
    goal: tr('Mira cómo un bono del gobierno acaba en una wallet.'),
    steps: [
      {
        name: tr('Un gobierno emite deuda'),
        text: tr(
          'México vende CETES: le prestas dinero al gobierno y te lo devuelve con intereses. Hasta aquí no hay ninguna blockchain.',
        ),
      },
      {
        name: tr('Se guardan de respaldo'),
        text: tr('Etherfuse reúne esos bonos ya emitidos y los mantiene como respaldo.'),
      },
      {
        name: tr('Nace el Stablebond'),
        text: tr(
          'Sobre los bonos guardados se emite un token en Stellar. Tener el token es tener exposición a ese bono.',
        ),
      },
      {
        name: tr('Llega a cualquiera'),
        text: tr(
          'El token ya emitido se puede comprar en cantidades pequeñas, guardar en una wallet y ganar el rendimiento del bono.',
        ),
      },
    ],
    land: {
      seed: 103,
      amp: 24,
      freq: 0.009,
      ridge: 8,
      step: 6,
      soft: 0.7,
      sites: [
        { x: 0, z: 49, r: 15, bare: 26 },
        { x: -40, z: 62, r: 14, bare: 26 },
        { x: 40, z: 62, r: 14, bare: 26 },
        { x: 6, z: -62, r: 11, bare: 24 },
        { x: -78, z: 72, r: 14, bare: 24 },
        { x: 78, z: 72, r: 20, bare: 28 },
      ],
      ground: ['#4c5f0a', '#a3c912', '#e6ff4c', '#1b2208'],
      sky: { top: '#070d02', low: '#c2ea26', sun: '#f6ffd0', moon: '#e6ff66', clouds: 0.35, cold: true },
      accent: '#dcff3a',
      props: [
        { kind: 'basalt', n: 100, size: 3.4, color: '#1a210c' },
        { kind: 'rock', n: 130, size: 1.8, color: '#3d4f16' },
        { kind: 'coral', n: 90, size: 3, color: '#b6f01e' },
        { kind: 'crystal', n: 80, size: 2.8, color: '#d8ff3a', glow: 0.7 },
      ],
    },
  },
];
export const surfaceOf = (node: string) => WORLDS.find(w => w.node === node) ?? null;
