// Misiones, en tres capítulos: explorar a pie los ocho mundos gigantes, conquistar en cada galaxia (cuatro planetas por visitar,
// una pregunta en cada uno y una batalla allí) y ganar los sectores de la Guerra total. Es el orden recomendado, no un candado:
// se puede hacer cualquiera. Pagan recursos para fabricar y una insignia, nunca STAR: lo que cuenta el navegador no se puede
// comprobar. Lo que se dice de cada proyecto sale de su descripción en el directorio de Raven.
import { tr } from '../i18n';
import type { WorldState } from './economy';

export interface Stop {
  /** slug del proyecto */ slug: string;
  /** qué hace: la respuesta correcta en su planeta, y una falsa en los demás */ does: string;
}
export type Chapter = 'explora' | 'conquista' | 'guerra';
/** `galaxy` es la clave con la que se guarda: la galaxia en las de conquista, un nombre propio en las demás */
export interface Mission {
  galaxy: string;
  chapter: Chapter;
  name: string;
  story: string;
  stops: Stop[];
}
export interface MissionLog {
  /** paradas resueltas (slugs) */ seen: string[];
  won?: boolean;
  paid?: boolean;
}

/** capítulo 1: cada parada es un mundo (el id de su nodo, que es también su slug) y se cumple al completarlo a pie */
const EXPLORE: Mission[] = [
  {
    galaxy: 'mundos-1',
    chapter: 'explora',
    name: tr('Del bolsillo a la red'),
    story: tr(
      'Empieza por lo básico: guarda tu llave, convierte efectivo, cambia monedas y compra un bono. Aterriza en cuatro mundos gigantes.',
    ),
    stops: ['freighter', 'moneygram', 'soroswap', 'etherfuse'].map(slug => ({ slug, does: '' })),
  },
  {
    galaxy: 'mundos-2',
    chapter: 'explora',
    name: tr('El dinero que trabaja'),
    story: tr(
      'De dónde sale un precio, cómo se presta, cómo se ahorra y quién reparte los premios. Otros cuatro mundos para recorrer a pie.',
    ),
    stops: ['reflector', 'blend', 'defindex', 'aquarius'].map(slug => ({ slug, does: '' })),
  },
];
/** capítulo 3: cada parada es un sector de la Frontera */
const WAR: Mission[] = [
  {
    galaxy: 'guerra',
    chapter: 'guerra',
    name: tr('La toma de la Frontera'),
    story: tr(
      'Ya conoces la red y sabes pelear. Levanta tu base y gana los cinco sectores de la Guerra total, del más fácil al más duro.',
    ),
    stops: ['umbral', 'cinturon', 'voragine', 'bastion', 'abismo'].map(slug => ({ slug, does: '' })),
  },
];
/** los mundos en el orden en que se exploran */
export const WORLD_PATH = EXPLORE.flatMap(m => m.stops.map(s => s.slug));

/** capítulo 2 */
const CONQUER: Mission[] = (
  [
    {
      galaxy: 'nucleo',
      name: tr('El pulso de la red'),
      story: tr('Una app no puede leer Stellar a ciegas. Sigue el camino de un dato, desde la red hasta la pantalla.'),
      stops: [
        { slug: 'gatewayfm', does: tr('Da a las apps una puerta de entrada a la red') },
        { slug: 'mercury', does: tr('Ordena los datos de la red para encontrarlos rápido') },
        { slug: 'soroban-explorer', does: tr('Deja comprobar el código de un contrato') },
        { slug: 'pg-atlas', does: tr('Mide con datos los proyectos que son de todos') },
      ],
    },
    {
      galaxy: 'wallets',
      name: tr('Una llave para cada quien'),
      story: tr('No todo el mundo guarda su dinero igual. Conoce cuatro wallets y para quién es cada una.'),
      stops: [
        { slug: 'mpcvault', does: tr('Wallet para empresas, donde firman varias partes') },
        { slug: 'hana', does: tr('Wallet para varias redes, en el navegador y el celular') },
        { slug: 'decaf', does: tr('Mueve dinero entre casi 200 países') },
        { slug: 'neon-wallet', does: tr('Wallet de código abierto para la computadora') },
      ],
    },
    {
      galaxy: 'defi',
      name: tr('El dinero en movimiento'),
      story: tr('En esta galaxia nada se queda quieto. Descubre cuatro formas de mover valor sin un banco en medio.'),
      stops: [
        { slug: 'sushi', does: tr('Cambia unos tokens por otros en muchas redes') },
        { slug: 'allbridge', does: tr('Es un puente que trae dólares digitales desde otras redes') },
        { slug: 'yieldblox', does: tr('Sirve para prestar y pedir prestado') },
        { slug: 'zenex', does: tr('Es un mercado para operar con apalancamiento') },
      ],
    },
    {
      galaxy: 'pagos',
      name: tr('Dinero sin fronteras'),
      story: tr(
        'Una familia, una empresa y un viajero necesitan pagar en otro país. Encuentra a quienes lo resuelven.',
      ),
      stops: [
        { slug: 'mykobo', does: tr('Mueve euros digitales') },
        { slug: 'cash-abroad', does: tr('Ayuda a empresas de Latinoamérica a pagar en otros países') },
        { slug: 'wirex-pay', does: tr('Tiene una tarjeta Visa que liquida en Stellar') },
        { slug: 'puenta', does: tr('Sirve para que los migrantes envíen dinero a su familia') },
      ],
    },
    {
      galaxy: 'soroban',
      name: tr('La forja de contratos'),
      story: tr(
        'Un contrato con un fallo puede costar millones. Recorre el taller donde se escriben, se prueban y se publican.',
      ),
      stops: [
        { slug: 'scout', does: tr('Busca fallos en los contratos mientras se escriben') },
        { slug: 'komet', does: tr('Comprueba con matemáticas que un contrato hace lo que dice') },
        { slug: 'smart-deploy', does: tr('Simplifica publicar y actualizar contratos') },
        { slug: 'stellar-php-sdk', does: tr('Conecta con Stellar los programas hechos en PHP') },
      ],
    },
    {
      galaxy: 'rwa',
      name: tr('Lo real, en la red'),
      story: tr('Bonos, casas y árboles también pueden vivir en la red. Averigua quién trae cada cosa.'),
      stops: [
        { slug: 'talwex', does: tr('Trae bonos de empresas') },
        { slug: 'stellar-carbon', does: tr('Registra compensaciones de carbono basadas en la naturaleza') },
        { slug: 'lend', does: tr('Trae bienes raíces') },
        { slug: 'constellation', does: tr('Agrupa activos en índices') },
      ],
    },
    {
      galaxy: 'ia',
      name: tr('Máquinas con cartera'),
      story: tr('Los programas empiezan a decidir y a pagar solos. Busca a quienes les ponen reglas y tareas.'),
      stops: [
        { slug: 'reapp', does: tr('Decide qué puede pagar un agente de IA') },
        { slug: 'devasign', does: tr('Paga a quienes mejoran código abierto y lo revisa con IA') },
        { slug: 'pathpulse-ai', does: tr('Revisa el estado de las carreteras con celulares') },
        { slug: 'lumen-loop', does: tr('Reúne las noticias del ecosistema Stellar') },
      ],
    },
    {
      galaxy: 'juegos',
      name: tr('Partida guardada'),
      story: tr('En el arcade, lo que ganas puede ser tuyo de verdad. Visita a quienes lo hacen posible.'),
      stops: [
        { slug: 'token-tails', does: tr('Une gatos virtuales con gatos reales de refugio') },
        { slug: 'warmancer', does: tr('Es un juego de estrategia sobre Stellar') },
        { slug: 'litemint', does: tr('Es un mercado de coleccionables') },
        { slug: 'beamable', does: tr('Da servidores y herramientas a los estudios de juegos') },
      ],
    },
    {
      galaxy: 'comunidad',
      name: tr('La gente primero'),
      story: tr('Detrás de la red hay personas que enseñan, ahorran y ayudan. Ve a conocerlas.'),
      stops: [
        { slug: 'rise-in', does: tr('Da cursos para desarrolladores') },
        { slug: 'rahat', does: tr('Hace llegar ayuda humanitaria') },
        { slug: 'tellus-cooperative', does: tr('Promueve finanzas sostenibles en Latinoamérica') },
        { slug: 'pigfi', does: tr('Ayuda a las familias a ahorrar en dólares') },
      ],
    },
  ] satisfies Omit<Mission, 'chapter'>[]
).map(m => ({ ...m, chapter: 'conquista' as const }));
export const MISSIONS: Mission[] = [...EXPLORE, ...CONQUER, ...WAR];
export const PRIZE = { LMN: 60, MTL: 40, NRG: 25 } as const;

export const missionOf = (galaxy: string | null | undefined): Mission | undefined =>
  MISSIONS.find(m => m.galaxy === galaxy);
const log = (w: WorldState, galaxy: string): MissionLog => ((w.missions ??= {})[galaxy] ??= { seen: [] });

/** si una parada está hecha: un mundo completado a pie, una pregunta acertada o un sector ganado */
export function stopDone(w: WorldState, m: Mission, slug: string): boolean {
  if (m.chapter === 'explora') return w.discovered.includes(slug);
  if (m.chapter === 'guerra') return w.sectors.some(s => s.id === slug && s.owner === 'player');
  return !!w.missions?.[m.galaxy]?.seen.includes(slug);
}
export interface Progress {
  /** pasos hechos, de `total` */ done: number;
  total: number;
  next: Stop | null;
  /** solo falta ganar una batalla */ fight: boolean;
  over: boolean;
  started: boolean;
}
export function progress(w: WorldState, m: Mission): Progress {
  const battle = m.chapter === 'conquista',
    won = !battle || !!w.missions?.[m.galaxy]?.won,
    next = m.stops.find(s => !stopDone(w, m, s.slug)) ?? null,
    seen = m.stops.filter(s => stopDone(w, m, s.slug)).length;
  return {
    done: seen + (battle && won ? 1 : 0),
    total: m.stops.length + (battle ? 1 : 0),
    next,
    fight: !next && !won,
    over: !next && won,
    started: w.mission === m.galaxy || seen > 0,
  };
}
/** misión en curso: la que se eligió o, si no hay, la primera que falte en el orden de los capítulos */
export function current(w: WorldState): Mission | null {
  const m = missionOf(w.mission);
  return m && !w.missions?.[m.galaxy]?.paid ? m : (MISSIONS.find(x => !w.missions?.[x.galaxy]?.paid) ?? null);
}
/** la parada pendiente que hay en este planeta */
export function stopAt(w: WorldState, slug: string): { mission: Mission; stop: Stop } | null {
  for (const mission of CONQUER) {
    const stop = mission.stops.find(s => s.slug === slug);
    if (stop) return w.missions?.[mission.galaxy]?.seen.includes(slug) ? null : { mission, stop };
  }
  return null;
}
/** tres respuestas posibles, siempre en el mismo orden; la correcta cambia de sitio de una parada a otra */
export function choices(m: Mission, stop: Stop): Stop[] {
  const i = m.stops.indexOf(stop),
    three = [0, 1, 2].map(k => m.stops[(i + k) % m.stops.length]);
  return three.map((_, k) => three[(k + i + 1) % 3]);
}
/** responde en un planeta; si acierta, la parada queda hecha y su misión pasa a ser la actual */
export function answer(w: WorldState, slug: string, pick: string): boolean {
  const at = stopAt(w, slug);
  if (!at || pick !== slug) return false;
  log(w, at.mission.galaxy).seen.push(slug);
  w.mission = at.mission.galaxy;
  return true;
}
/** ganaste un planeta en esta galaxia: cuenta para su misión si ya la habías empezado */
export function wonIn(w: WorldState, galaxy: string): void {
  const m = missionOf(galaxy);
  if (m?.chapter === 'conquista' && progress(w, m).started) log(w, galaxy).won = true;
}
/** paga una misión recién terminada, una sola vez */
export function collect(w: WorldState): Mission | null {
  const m = MISSIONS.find(x => progress(w, x).over && !w.missions?.[x.galaxy]?.paid);
  if (!m) return null;
  log(w, m.galaxy).paid = true;
  for (const [a, n] of Object.entries(PRIZE) as [keyof typeof PRIZE, number][]) w.wallet[a] += n;
  return m;
}
