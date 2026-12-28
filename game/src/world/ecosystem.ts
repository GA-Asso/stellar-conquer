// Mapa del Universo Stellar: galaxias (áreas del ecosistema) y nodos (proyectos, piezas del protocolo y
// servicios del juego). Las descripciones se redactaron a partir del directorio del ecosistema y de la web de cada proyecto
// (consultado el 2026-11-26) y enlazan a su web oficial. Ningún nodo del mapa usa logos de terceros:
// son puntos de descubrimiento con texto propio. Los oficiales solo salen en los mundos a pie (`surface/sign.ts`).
import { tr } from '../i18n';
import type { Asset } from './economy';
import { ATLAS_GALAXIES } from './atlas';
import { surfaceOf } from '../surface/worlds';

export type NodeKind = 'info' | 'dex' | 'market' | 'trade' | 'frontier' | 'atlas';

export interface Quiz {
  q: string;
  options: string[];
  answer: number;
}

export interface WorldNode {
  id: string;
  galaxy: string;
  name: string;
  kind: NodeKind;
  /** posición relativa al centro de su galaxia */
  at: [number, number];
  /** cuánto sube o baja respecto al centro de su galaxia */
  up?: number;
  desc: string;
  url?: string;
  quiz?: Quiz;
  reward?: { asset: Asset; amount: number };
  /** id del sector de la Frontera (solo nodos `frontier`) */
  sector?: string;
}

export interface Galaxy {
  id: string;
  name: string;
  color: string;
  /** centro en el plano y altura: las galaxias rodean al Núcleo por todos lados */ center: [number, number];
  y: number;
  radius: number;
  blurb: string;
}

export const GALAXIES: Galaxy[] = [
  {
    id: 'nucleo',
    name: tr('Núcleo de Consenso'),
    color: '#fdda24',
    center: [0, 0],
    y: 0,
    radius: 150,
    blurb: tr('El corazón de la red: validadores, ledgers y las herramientas para verlo todo.'),
  },
  {
    id: 'wallets',
    name: tr('Nebulosa de Wallets'),
    color: '#2ee6ff',
    center: [-1350, -680],
    y: 1150,
    radius: 150,
    blurb: tr('Donde vive tu identidad en Stellar: wallets con y sin extensión, y cuentas con passkeys.'),
  },
  {
    id: 'defi',
    name: tr('Galaxia DeFi'),
    color: '#8b5cff',
    center: [880, -1370],
    y: -980,
    radius: 170,
    blurb: tr('El DEX nativo, los pools AMM y los protocolos Soroban que mueven liquidez.'),
  },
  {
    id: 'pagos',
    name: tr('Cúmulo de Pagos'),
    color: '#4ade80',
    center: [-740, 920],
    y: -1490,
    radius: 160,
    blurb: tr('Dólares digitales, anclas y activos del mundo real: la red al servicio de los pagos.'),
  },
  {
    id: 'soroban',
    name: tr('Forja Soroban'),
    color: '#ff9f43',
    center: [1200, 1090],
    y: 990,
    radius: 150,
    blurb: tr('Contratos inteligentes, quien los construye y quien los financia. Aquí está el mercado de ítems.'),
  },
  {
    id: 'frontera',
    name: tr('La Frontera'),
    color: '#ff3d8b',
    center: [0, 1570],
    y: -300,
    radius: 200,
    blurb: tr('Sectores en disputa. Cada uno es una partida de estrategia: gánala y el sector es tuyo.'),
  },
  // galaxias que solo pueblan los proyectos del atlas de Raven; el radio se ajusta al cargar los datos
  ...ATLAS_GALAXIES.map(g => ({ ...g, radius: 150 })),
];

/** radio libre en el centro de cada galaxia curada, reservado a sus nodos */
export const CURATED_INNER: Record<string, number> = { nucleo: 165, wallets: 165, defi: 175, pagos: 170, soroban: 165 };
/** donde hay mundos gigantes, las órbitas empiezan más lejos. Aparte de lo anterior, del que sale el dueño inicial de cada planeta */
export const CLEARING: Record<string, number> = { defi: 350, pagos: 330 };

export const NODES: WorldNode[] = [
  // ---------- Núcleo de Consenso ----------
  {
    id: 'observatorio',
    galaxy: 'nucleo',
    name: tr('Observatorio Raven'),
    kind: 'atlas',
    at: [0, 0],
    desc: tr(
      'Raven une a las IA y a quienes construyen con todo Stellar. Aquí está lo que sabe, en gráficos: proyectos por categoría, financiación del SCF, TVL, stablecoins, activos reales, auditorías, actividad de desarrolladores y hackathons. Cada estrella del universo es uno de estos proyectos.',
    ),
  },
  {
    id: 'scp',
    galaxy: 'nucleo',
    name: tr('Stellar Consensus Protocol'),
    kind: 'info',
    at: [-125, -15],
    desc: tr(
      'Stellar no se mina. Cada validador elige en qué otros validadores confía (su quórum) y la red llega a acuerdo cuando esos quórums se solapan. Así cierra un ledger cada pocos segundos con un coste mínimo.',
    ),
    url: 'https://developers.stellar.org/docs/learn/fundamentals/stellar-consensus-protocol',
    quiz: {
      q: tr('¿Cómo llega Stellar a consenso?'),
      options: [
        tr('Con minería de prueba de trabajo'),
        tr('Cada validador elige en quién confía y los quórums se solapan'),
        tr('Un servidor central aprueba cada transacción'),
      ],
      answer: 1,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'ledger',
    galaxy: 'nucleo',
    name: tr('El Ledger'),
    kind: 'info',
    at: [-80, 55],
    desc: tr(
      'Cada ledger es una página del libro mayor con todas las cuentas, ofertas y contratos. En la partida también cuentas ledgers: cada ~5 s tus planetas pagan.',
    ),
    url: 'https://developers.stellar.org/docs/learn/fundamentals/stellar-data-structures/ledgers',
    quiz: {
      q: tr('¿Cada cuánto cierra un ledger en Stellar, aproximadamente?'),
      options: [tr('Cada 5 segundos'), tr('Cada 10 minutos'), tr('Cada hora')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'rpc',
    galaxy: 'nucleo',
    name: tr('Stellar RPC'),
    kind: 'info',
    at: [128, -10],
    desc: tr(
      'La puerta de entrada a los contratos Soroban: simula transacciones para calcular tarifas y recursos, las envía y lee eventos y estado de contratos.',
    ),
    url: 'https://developers.stellar.org/docs/build/guides/rpc',
    quiz: {
      q: tr('¿Qué servicio usas para simular e invocar contratos Soroban?'),
      options: [tr('Stellar RPC'), tr('Un nodo de Bitcoin'), tr('El correo del validador')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'stellar-expert',
    galaxy: 'nucleo',
    name: tr('StellarExpert'),
    kind: 'info',
    at: [-60, -85],
    desc: tr(
      'Explorador de bloques y plataforma de analítica de la red: cuentas, activos, historial de precios y contratos.',
    ),
    url: 'https://stellar.expert',
    quiz: {
      q: tr('¿Para qué usarías StellarExpert?'),
      options: [
        tr('Para minar XLM'),
        tr('Para explorar cuentas, activos y transacciones de la red'),
        tr('Para compilar contratos'),
      ],
      answer: 1,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'stellar-lab',
    galaxy: 'nucleo',
    name: tr('Stellar Laboratory'),
    kind: 'info',
    at: [70, -80],
    desc: tr(
      'Caja de herramientas web para desarrolladores: crear, firmar y enviar transacciones y explorar la red desde el navegador.',
    ),
    url: 'https://lab.stellar.org',
    quiz: {
      q: tr('¿Qué puedes hacer en Stellar Laboratory?'),
      options: [
        tr('Crear, firmar y enviar transacciones desde el navegador'),
        tr('Comprar hardware de minería'),
        tr('Nada sin instalar un nodo'),
      ],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },

  // ---------- Nebulosa de Wallets ----------
  {
    id: 'freighter',
    galaxy: 'wallets',
    name: tr('Varial (antes Freighter)'),
    kind: 'info',
    at: [0, 0],
    desc: tr(
      'Wallet no custodial desarrollada por la Stellar Development Foundation, para firmar transacciones desde aplicaciones web.',
    ),
    url: 'https://freighter.app',
    quiz: {
      q: tr('¿Qué significa que Varial sea "no custodial"?'),
      options: [
        tr('Que la SDF guarda tus claves'),
        tr('Que tú controlas tus claves y firmas tus transacciones'),
        tr('Que no puede firmar transacciones'),
      ],
      answer: 1,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'lobstr',
    galaxy: 'wallets',
    name: 'LOBSTR',
    kind: 'info',
    at: [-110, 60],
    desc: tr(
      'Wallet web y móvil para interactuar con la red Stellar y su exchange descentralizado, con libros de órdenes y gestión de activos.',
    ),
    url: 'https://lobstr.co',
    quiz: {
      q: tr('¿Qué ofrece LOBSTR además de guardar activos?'),
      options: [tr('Acceso al DEX de Stellar'), tr('Minería en la nube'), tr('Correo electrónico')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'xbull',
    galaxy: 'wallets',
    name: 'xBull',
    kind: 'info',
    at: [105, 68],
    desc: tr('Wallet de código abierto y no custodial para gestionar activos de Stellar.'),
    url: 'https://xbull.app',
    quiz: {
      q: tr('xBull es una wallet…'),
      options: [tr('Custodial y cerrada'), tr('De código abierto y no custodial'), tr('Solo para Bitcoin')],
      answer: 1,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'beans',
    galaxy: 'wallets',
    name: tr('Beans'),
    kind: 'info',
    at: [-50, -112],
    desc: tr(
      'App no custodial de pagos y ahorro sobre Stellar, pensada para que cualquiera tenga una experiencia tipo banco.',
    ),
    url: 'https://beansapp.com',
    quiz: {
      q: tr('¿En qué se centra Beans?'),
      options: [tr('Pagos y ahorro para el público general'), tr('Validar ledgers'), tr('Emitir bonos del gobierno')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'passkeys',
    galaxy: 'wallets',
    name: tr('Cuentas con passkeys'),
    kind: 'info',
    at: [90, -90],
    desc: tr(
      'Las smart wallets son cuentas de contrato: guardan activos y deciden quién autoriza en su propio código. Lo más común es usar passkeys (WebAuthn), así que se entra con la huella o FaceID, sin frase semilla. Es el camino para que un jugador empiece sin instalar nada.',
    ),
    url: 'https://developers.stellar.org/docs/build/guides/contract-accounts/smart-wallets',
    quiz: {
      q: tr('¿Qué permite entrar con huella o FaceID en Stellar?'),
      options: [
        tr('Smart wallets: cuentas de contrato que aceptan passkeys (WebAuthn)'),
        tr('Una contraseña guardada en el validador'),
        tr('Nada, siempre hace falta la frase semilla'),
      ],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },

  // ---------- Galaxia DeFi ----------
  {
    id: 'sdex',
    galaxy: 'defi',
    name: tr('DEX nativo de Stellar'),
    kind: 'dex',
    at: [0, 0],
    desc: tr(
      'Stellar trae un exchange en el propio protocolo: libros de órdenes y pools de liquidez sin desplegar contratos. Encima, contratos como Soroswap abren sus propios mercados. Los cambios de esta estación se hacen en Soroswap, en testnet.',
    ),
    url: 'https://developers.stellar.org/docs/learn/fundamentals/liquidity-on-stellar-sdex-liquidity-pools',
    quiz: {
      q: tr('¿Qué comisión cobran los pools de liquidez nativos de Stellar?'),
      options: [tr('0,30 %'), '3 %', tr('No cobran nada')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 5 },
  },
  {
    id: 'soroswap',
    galaxy: 'defi',
    name: tr('Soroswap'),
    kind: 'info',
    at: [-226, 65],
    up: 40,
    desc: tr(
      'Protocolo AMM de código abierto y agregador de rutas sobre Soroban para aportar liquidez y cambiar activos de Stellar.',
    ),
    url: 'https://soroswap.finance',
    quiz: {
      q: tr('¿Qué hace un agregador como el de Soroswap?'),
      options: [tr('Busca la mejor ruta entre varios mercados'), tr('Mina bloques'), tr('Guarda tus claves')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'aquarius',
    galaxy: 'defi',
    name: tr('Aquarius'),
    kind: 'info',
    at: [221, 80],
    up: -45,
    desc: tr(
      'Capa de liquidez que incentiva a quien provee liquidez y hace mercado en el DEX nativo y en los AMM de Stellar.',
    ),
    url: 'https://aqua.network',
    quiz: {
      q: tr('¿Qué incentiva Aquarius?'),
      options: [tr('La provisión de liquidez'), tr('La minería'), tr('El spam de transacciones')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'phoenix',
    galaxy: 'defi',
    name: tr('Phoenix'),
    kind: 'info',
    at: [-120, -50],
    desc: tr('AMM para intercambios descentralizados, primero de una serie de protocolos DeFi sobre Soroban.'),
    url: 'https://phoenix-hub.io',
    quiz: {
      q: tr('Phoenix empezó como…'),
      options: [tr('Un AMM'), tr('Una wallet de hardware'), tr('Un ancla de efectivo')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'blend',
    galaxy: 'defi',
    name: tr('Blend'),
    kind: 'info',
    at: [-131, -195],
    up: -30,
    desc: tr('Protocolo de préstamos sobre Soroban con el que usuarios, DAOs e instituciones crean pools de préstamo.'),
    url: 'https://blend.capital',
    quiz: {
      q: tr('¿Qué tipo de protocolo es Blend?'),
      options: [tr('Préstamos'), tr('Juegos'), tr('Mensajería')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'defindex',
    galaxy: 'defi',
    name: tr('DeFindex'),
    kind: 'info',
    at: [145, -185],
    up: 55,
    desc: tr('Ayuda a las wallets a ofrecer cuentas de ahorro con una cartera DeFi diversificada.'),
    url: 'https://defindex.io',
    quiz: {
      q: tr('¿A quién ayuda DeFindex a ofrecer ahorro?'),
      options: [tr('A las wallets'), tr('A los validadores'), tr('A los mineros')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'reflector',
    galaxy: 'defi',
    name: tr('Reflector'),
    kind: 'info',
    at: [-8, 235],
    up: 15,
    desc: tr(
      'Oráculo descentralizado de precios para contratos DeFi de Stellar: derivados, préstamos y gestión de activos.',
    ),
    url: 'https://reflector.network',
    quiz: {
      q: tr('¿Qué le da un oráculo como Reflector a un contrato?'),
      options: [tr('Precios del mundo exterior'), tr('Más espacio en disco'), tr('Claves privadas')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },

  // ---------- Cúmulo de Pagos ----------
  {
    id: 'puerto',
    galaxy: 'pagos',
    name: tr('Puerto Comercial'),
    kind: 'trade',
    at: [0, 0],
    desc: tr(
      'Estaciones de toda la galaxia piden recursos y pagan en STAR. Entrega los tuyos o compra lo que falte aquí mismo.',
    ),
  },
  {
    id: 'usdc',
    galaxy: 'pagos',
    name: tr('USDC de Circle'),
    kind: 'info',
    at: [-95, 55],
    desc: tr(
      'Circle emite USDC y EURC. En Stellar, USDC es un activo nativo de la red: se mueve en segundos por fracciones de céntimo y se cambia en el DEX.',
    ),
    url: 'https://www.circle.com/usdc',
    quiz: {
      q: tr('¿Quién emite USDC?'),
      options: [tr('Circle'), tr('Los validadores de Stellar'), tr('Cualquier wallet')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'moneygram',
    galaxy: 'pagos',
    name: tr('MoneyGram'),
    kind: 'info',
    at: [176, 123],
    up: -35,
    desc: tr(
      'Red global de envíos de dinero en más de 200 países. Gracias a su integración con Stellar se puede convertir efectivo en USDC y viceversa desde una wallet.',
    ),
    url: 'https://www.moneygram.com',
    quiz: {
      q: tr('¿Qué permite la integración de MoneyGram con Stellar?'),
      options: [
        tr('Convertir efectivo a USDC y viceversa'),
        tr('Minar XLM en sus oficinas'),
        tr('Votar en el consenso'),
      ],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'anclas',
    galaxy: 'pagos',
    name: tr('Anclas y SEPs'),
    kind: 'info',
    at: [-60, -95],
    desc: tr(
      'Un ancla conecta la red con el dinero de siempre. Los estándares SEP lo hacen interoperable: SEP-1 publica stellar.toml, SEP-10 autentica cuentas y SEP-24 define depósitos y retiros interactivos.',
    ),
    url: 'https://developers.stellar.org/docs/learn/fundamentals/anchors',
    quiz: {
      q: tr('¿Qué estándar define depósitos y retiros interactivos con un ancla?'),
      options: [tr('SEP-24'), tr('SEP-1'), tr('ERC-20')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'etherfuse',
    galaxy: 'pagos',
    name: tr('Etherfuse'),
    kind: 'info',
    at: [138, -165],
    up: 45,
    desc: tr(
      'Stablebonds: bonos del gobierno tokenizados con rendimiento, transparentes y accesibles para inversores minoristas.',
    ),
    url: 'https://etherfuse.com',
    quiz: {
      q: tr('¿Qué son los Stablebonds de Etherfuse?'),
      options: [tr('Bonos del gobierno tokenizados'), tr('Cascos para naves'), tr('Tarifas de red')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'benji',
    galaxy: 'pagos',
    name: tr('Benji · Franklin Templeton'),
    kind: 'info',
    at: [-125, -10],
    desc: tr(
      'Plataforma de Franklin Templeton para acceder a valores tokenizados, como su fondo del mercado monetario registrado en Stellar.',
    ),
    url: 'https://www.benjiinvestments.com',
    quiz: {
      q: tr('¿Qué gestora creó Benji?'),
      options: [tr('Franklin Templeton'), tr('Una DAO anónima'), tr('Un validador')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },

  // ---------- Forja Soroban ----------
  {
    id: 'armory',
    galaxy: 'soroban',
    name: tr('Mercado de la Armería'),
    kind: 'market',
    at: [0, 0],
    desc: tr(
      'La tienda oficial y el mercado entre pilotos. En la tienda la mitad del pago se quema; en el mercado cada venta paga un 5 % de regalía al tesoro. Es el contrato Armory del juego.',
    ),
  },
  {
    id: 'soroban-core',
    galaxy: 'soroban',
    name: tr('Soroban'),
    kind: 'info',
    at: [-95, 55],
    desc: tr(
      'La plataforma de contratos inteligentes de Stellar. Los contratos se escriben en Rust y se compilan a WebAssembly. Los contratos de este juego son contratos Soroban.',
    ),
    url: 'https://developers.stellar.org/docs/build/smart-contracts/overview',
    quiz: {
      q: tr('¿En qué lenguaje se escriben normalmente los contratos Soroban?'),
      options: [tr('Rust, compilado a WebAssembly'), tr('Solidity'), 'COBOL'],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 3 },
  },
  {
    id: 'openzeppelin',
    galaxy: 'soroban',
    name: tr('OpenZeppelin'),
    kind: 'info',
    at: [95, 55],
    desc: tr(
      'Referente en seguridad de contratos, conocido por sus librerías y herramientas. Colabora con Stellar en librerías para Soroban.',
    ),
    url: 'https://www.openzeppelin.com',
    quiz: {
      q: tr('¿Por qué es conocido OpenZeppelin?'),
      options: [tr('Librerías y seguridad de contratos'), tr('Juegos de carreras'), tr('Minería')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'stellar-quest',
    galaxy: 'soroban',
    name: tr('Stellar Quest'),
    kind: 'info',
    at: [-60, -95],
    desc: tr('Plataforma que convierte en juego el aprendizaje de Stellar, tanto la red clásica como Soroban.'),
    url: 'https://quest.stellar.org',
    quiz: {
      q: tr('¿Qué es Stellar Quest?'),
      options: [tr('Aprendizaje de Stellar en forma de juego'), tr('Un validador'), tr('Un exchange centralizado')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },
  {
    id: 'scf',
    galaxy: 'soroban',
    name: tr('Stellar Community Fund'),
    kind: 'info',
    at: [70, -90],
    desc: tr(
      'El programa con el que la comunidad financia proyectos sobre Stellar. El Build Award da hasta 150.000 USD en XLM, repartidos en tramos ligados a hitos hasta llegar a mainnet.',
    ),
    url: 'https://communityfund.stellar.org',
    quiz: {
      q: tr('¿Cómo se entrega un Build Award del SCF?'),
      options: [tr('En tramos ligados a hitos'), tr('Todo por adelantado'), tr('En acciones de la SDF')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 3 },
  },
  {
    id: 'sdf',
    galaxy: 'soroban',
    name: tr('Stellar Development Foundation'),
    kind: 'info',
    at: [-125, -15],
    desc: tr('Organización sin ánimo de lucro que apoya el desarrollo y el crecimiento de la red Stellar.'),
    url: 'https://stellar.org/foundation',
    quiz: {
      q: tr('¿Qué tipo de organización es la SDF?'),
      options: [tr('Sin ánimo de lucro'), tr('Un banco'), tr('Un exchange')],
      answer: 0,
    },
    reward: { asset: 'STAR', amount: 1 },
  },

  // ---------- La Frontera ----------
  {
    id: 'f-umbral',
    galaxy: 'frontera',
    name: tr('Sector Umbral'),
    kind: 'frontier',
    sector: 'umbral',
    at: [-140, -40],
    desc: tr('Un rival novato controla los asteroides del borde. Buen lugar para tu primera partida.'),
  },
  {
    id: 'f-cinturon',
    galaxy: 'frontera',
    name: tr('Cinturón de Cristal'),
    kind: 'frontier',
    sector: 'cinturon',
    at: [140, -40],
    desc: tr('Asteroides de cristal cargados de STAR. El rival es tranquilo, pero no regala nada.'),
  },
  {
    id: 'f-voragine',
    galaxy: 'frontera',
    name: tr('Vorágine Roja'),
    kind: 'frontier',
    sector: 'voragine',
    at: [-80, 80],
    desc: tr('Un rival que ataca pronto. Paga el doble de STAR.'),
  },
  {
    id: 'f-bastion',
    galaxy: 'frontera',
    name: tr('Bastión Quórum'),
    kind: 'frontier',
    sector: 'bastion',
    at: [80, 80],
    desc: tr('Estación fortificada con torretas. Paga el doble de STAR.'),
  },
  {
    id: 'f-abismo',
    galaxy: 'frontera',
    name: tr('Abismo Galáctico'),
    kind: 'frontier',
    sector: 'abismo',
    at: [0, 160],
    desc: tr('El rival más duro de la galaxia. Paga el triple de STAR.'),
  },
];

/**
 * nodos curados que también son proyectos del atlas de Raven (id del nodo → slug del directorio): el
 * proyecto no se duplica como estrella y el panel del nodo muestra sus datos
 */
const SLUG_OVERRIDES: Record<string, string> = {
  'stellar-lab': 'stellar-laboratory',
  usdc: 'circle',
  sdf: 'stellar-development-foundation',
  observatorio: 'raven',
};
const PROJECT_NODES = [
  'freighter',
  'lobstr',
  'xbull',
  'beans',
  'soroswap',
  'aquarius',
  'phoenix',
  'blend',
  'defindex',
  'reflector',
  'stellar-expert',
  'stellar-lab',
  'moneygram',
  'etherfuse',
  'benji',
  'openzeppelin',
  'stellar-quest',
  'sdf',
  'usdc',
  'observatorio',
];
export const nodeSlug = (id: string): string | undefined =>
  PROJECT_NODES.includes(id) ? (SLUG_OVERRIDES[id] ?? id) : undefined;
export const CURATED_SLUGS = new Set(PROJECT_NODES.map(id => nodeSlug(id)!));

export const galaxyOf = (id: string) => GALAXIES.find(g => g.id === id)!;
export const nodeWorldPos = (n: WorldNode): [number, number] => {
  const g = galaxyOf(n.galaxy);
  return [g.center[0] + n.at[0], g.center[1] + n.at[1]];
};
/** altura de una estación */
export const nodeY = (n: WorldNode): number => galaxyOf(n.galaxy).y + (n.up ?? 0);
/** los mundos que se recorren a pie son planetas gigantes: este es su radio (el mayor de los demás no llega a 14) */
export const COLOSSUS = 42;
export const colossal = (n: WorldNode) => !!surfaceOf(n.id);
/** nodos que cuentan para el progreso de descubrimiento */
export const DISCOVERABLE = NODES.filter(n => n.quiz);
