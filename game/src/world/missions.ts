// Misiones: cada galaxia con planetas tiene la suya. Cuatro planetas concretos por visitar, una pregunta en cada uno y, al
// final, una batalla en esa galaxia. Pagan recursos para fabricar y una insignia, nunca STAR: lo que cuenta el navegador no
// se puede comprobar. Lo que se dice de cada proyecto sale de su descripción en el directorio de Raven.
import { tr } from '../i18n';
import type { WorldState } from './economy';

export interface Stop { /** slug del proyecto */ slug: string; /** qué hace: la respuesta correcta en su planeta, y una falsa en los demás */ does: string }
export interface Mission { galaxy: string; name: string; story: string; stops: Stop[] }
export interface MissionLog { /** paradas resueltas (slugs) */ seen: string[]; won?: boolean; paid?: boolean }

export const MISSIONS: Mission[] = [
  { galaxy: 'nucleo', name: tr('El pulso de la red'),
    story: tr('Una app no puede leer Stellar a ciegas. Sigue el camino de un dato, desde la red hasta la pantalla.'),
    stops: [
      { slug: 'gatewayfm', does: tr('Da a las apps una puerta de entrada a la red') }, 
      { slug: 'mercury', does: tr('Ordena los datos de la red para encontrarlos rápido') }, 
      { slug: 'soroban-explorer', does: tr('Deja comprobar el código de un contrato') }, 
      { slug: 'pg-atlas', does: tr('Mide con datos los proyectos que son de todos') }] },
  { galaxy: 'wallets', name: tr('Una llave para cada quien'),
    story: tr('No todo el mundo guarda su dinero igual. Conoce cuatro wallets y para quién es cada una.'),
    stops: [
      { slug: 'mpcvault', does: tr('Wallet para empresas, donde firman varias partes') }, 
      { slug: 'hana', does: tr('Wallet para varias redes, en el navegador y el celular') }, 
      { slug: 'decaf', does: tr('Mueve dinero entre casi 200 países') }, 
      { slug: 'neon-wallet', does: tr('Wallet de código abierto para la computadora') }] },
  { galaxy: 'defi', name: tr('El dinero en movimiento'),
    story: tr('En esta galaxia nada se queda quieto. Descubre cuatro formas de mover valor sin un banco en medio.'),
    stops: [
      { slug: 'sushi', does: tr('Cambia unos tokens por otros en muchas redes') }, 
      { slug: 'allbridge', does: tr('Es un puente que trae dólares digitales desde otras redes') }, 
      { slug: 'yieldblox', does: tr('Sirve para prestar y pedir prestado') }, 
      { slug: 'zenex', does: tr('Es un mercado para operar con apalancamiento') }] },
  { galaxy: 'pagos', name: tr('Dinero sin fronteras'),
    story: tr('Una familia, una empresa y un viajero necesitan pagar en otro país. Encuentra a quienes lo resuelven.'),
    stops: [
      { slug: 'mykobo', does: tr('Mueve euros digitales') }, 
      { slug: 'cash-abroad', does: tr('Ayuda a empresas de Latinoamérica a pagar en otros países') }, 
      { slug: 'wirex-pay', does: tr('Tiene una tarjeta Visa que liquida en Stellar') }, 
      { slug: 'puenta', does: tr('Sirve para que los migrantes envíen dinero a su familia') }] },
  { galaxy: 'soroban', name: tr('La forja de contratos'),
    story: tr('Un contrato con un fallo puede costar millones. Recorre el taller donde se escriben, se prueban y se publican.'),
    stops: [
      { slug: 'scout', does: tr('Busca fallos en los contratos mientras se escriben') }, 
      { slug: 'komet', does: tr('Comprueba con matemáticas que un contrato hace lo que dice') }, 
      { slug: 'smart-deploy', does: tr('Simplifica publicar y actualizar contratos') }, 
      { slug: 'stellar-php-sdk', does: tr('Conecta con Stellar los programas hechos en PHP') }] },
  { galaxy: 'rwa', name: tr('Lo real, en la red'),
    story: tr('Bonos, casas y árboles también pueden vivir en la red. Averigua quién trae cada cosa.'),
    stops: [
      { slug: 'talwex', does: tr('Trae bonos de empresas') }, 
      { slug: 'stellar-carbon', does: tr('Registra compensaciones de carbono basadas en la naturaleza') }, 
      { slug: 'lend', does: tr('Trae bienes raíces') }, 
      { slug: 'constellation', does: tr('Agrupa activos en índices') }] },
  { galaxy: 'ia', name: tr('Máquinas con cartera'),
    story: tr('Los programas empiezan a decidir y a pagar solos. Busca a quienes les ponen reglas y tareas.'),
    stops: [
      { slug: 'reapp', does: tr('Decide qué puede pagar un agente de IA') }, 
      { slug: 'devasign', does: tr('Paga a quienes mejoran código abierto y lo revisa con IA') }, 
      { slug: 'pathpulse-ai', does: tr('Revisa el estado de las carreteras con celulares') }, 
      { slug: 'lumen-loop', does: tr('Reúne las noticias del ecosistema Stellar') }] },
  { galaxy: 'juegos', name: tr('Partida guardada'),
    story: tr('En el arcade, lo que ganas puede ser tuyo de verdad. Visita a quienes lo hacen posible.'),
    stops: [
      { slug: 'token-tails', does: tr('Une gatos virtuales con gatos reales de refugio') }, 
      { slug: 'warmancer', does: tr('Es un juego de estrategia sobre Stellar') }, 
      { slug: 'litemint', does: tr('Es un mercado de coleccionables') }, 
      { slug: 'beamable', does: tr('Da servidores y herramientas a los estudios de juegos') }] },
  { galaxy: 'comunidad', name: tr('La gente primero'),
    story: tr('Detrás de la red hay personas que enseñan, ahorran y ayudan. Ve a conocerlas.'),
    stops: [
      { slug: 'rise-in', does: tr('Da cursos para desarrolladores') }, 
      { slug: 'rahat', does: tr('Hace llegar ayuda humanitaria') }, 
      { slug: 'tellus-cooperative', does: tr('Promueve finanzas sostenibles en Latinoamérica') }, 
      { slug: 'pigfi', does: tr('Ayuda a las familias a ahorrar en dólares') }] },
];
export const PRIZE = { LMN: 60, MTL: 40, NRG: 25 } as const;

export const missionOf = (galaxy: string | null | undefined): Mission | undefined => MISSIONS.find(m => m.galaxy === galaxy);
const log = (w: WorldState, galaxy: string): MissionLog => ((w.missions ??= {})[galaxy] ??= { seen: [] });

export interface Progress { /** pasos hechos, de `total` */ done: number; total: number; next: Stop | null; /** solo falta ganar una batalla */ fight: boolean; over: boolean; started: boolean }
export function progress(w: WorldState, m: Mission): Progress {
  const l = w.missions?.[m.galaxy], next = m.stops.find(s => !l?.seen.includes(s.slug)) ?? null, seen = m.stops.filter(s => l?.seen.includes(s.slug)).length;
  return { done: seen + (l?.won ? 1 : 0), total: m.stops.length + 1, next, fight: !next && !l?.won, over: !next && !!l?.won, started: w.mission === m.galaxy || seen > 0 };
}
/** misión en curso, si no se ha terminado */
export function current(w: WorldState): Mission | null {
  const m = missionOf(w.mission);
  return m && !w.missions?.[m.galaxy]?.paid ? m : null;
}
/** la parada pendiente que hay en este planeta */
export function stopAt(w: WorldState, slug: string): { mission: Mission; stop: Stop } | null {
  for (const mission of MISSIONS) { const stop = mission.stops.find(s => s.slug === slug); if (stop) return w.missions?.[mission.galaxy]?.seen.includes(slug) ? null : { mission, stop }; }
  return null;
}
/** tres respuestas posibles, siempre en el mismo orden; la correcta cambia de sitio de una parada a otra */
export function choices(m: Mission, stop: Stop): Stop[] {
  const i = m.stops.indexOf(stop), three = [0, 1, 2].map(k => m.stops[(i + k) % m.stops.length]);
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
  if (m && progress(w, m).started) log(w, galaxy).won = true;
}
/** paga una misión recién terminada, una sola vez */
export function collect(w: WorldState): Mission | null {
  const m = MISSIONS.find(x => progress(w, x).over && !w.missions![x.galaxy].paid);
  if (!m) return null;
  log(w, m.galaxy).paid = true;
  for (const [a, n] of Object.entries(PRIZE) as [keyof typeof PRIZE, number][]) w.wallet[a] += n;
  return m;
}
