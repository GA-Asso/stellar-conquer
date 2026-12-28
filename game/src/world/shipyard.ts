// Astillero: naves que se compran con lo que se gana jugando. Aquí están sus precios y las reglas; los modelos, en `shipModels.ts`.
// Como el resto de la tienda, la nave comprada se guarda en este navegador; lo que falte se paga desde la wallet, en Stellar.
import { tr } from '../i18n';
import { fmt, note, round, type Asset, type Result, type WorldState } from './economy';

export type ShipId = 'lanza' | 'colibri' | 'manta' | 'tridente' | 'aureola' | 'leviatan';
export interface ShipDef {
  id: ShipId;
  name: string;
  desc: string;
  cost: Partial<Record<Asset, number>>;
  /** cuánto corre respecto a la primera */ speed: number;
}
/** de la primera a la más cara. La Colibrí se puede pagar con lo que se recibe al empezar */
export const SHIPS: readonly ShipDef[] = [
  {
    id: 'lanza',
    name: tr('Lanza'),
    desc: tr('Tu primera nave: lanza doble, tres aletas y el anillo dorado de Stellar.'),
    cost: {},
    speed: 1,
  },
  {
    id: 'colibri',
    name: tr('Colibrí'),
    desc: tr('Dardo de alas hacia delante. Ligera, afilada y con dos motores enormes.'),
    cost: { MTL: 160, NRG: 80 },
    speed: 1.15,
  },
  {
    id: 'manta',
    name: tr('Manta'),
    desc: tr('Ala volante de borde encendido. Se desliza en silencio entre los planetas.'),
    cost: { LMN: 260, MTL: 180 },
    speed: 1.2,
  },
  {
    id: 'tridente',
    name: tr('Tridente'),
    desc: tr('Tres lanzas alrededor de un reactor a la vista.'),
    cost: { MTL: 320, NRG: 240, STAR: 20 },
    speed: 1.3,
  },
  {
    id: 'leviatan',
    name: tr('Leviatán'),
    desc: tr('Portanaves acorazado: puente alto, cuatro baterías y cinco motores.'),
    cost: { MTL: 700, NRG: 360, STAR: 60 },
    speed: 1.25,
  },
  {
    id: 'aureola',
    name: tr('Aureola'),
    desc: tr('Un huso de cristal dentro de un gran aro habitado. La más rápida de la flota.'),
    cost: { LMN: 640, NRG: 420, STAR: 100 },
    speed: 1.4,
  },
];
export const shipDef = (id: string | undefined): ShipDef => SHIPS.find(s => s.id === id) ?? SHIPS[0];
export const owns = (w: WorldState, id: ShipId) => id === 'lanza' || !!w.ships?.includes(id);

/** compra la nave y la deja puesta. La mitad del STAR se quema, igual que en la tienda */
export function buyShip(w: WorldState, id: ShipId): Result {
  const s = shipDef(id),
    cost = Object.entries(s.cost) as [Asset, number][];
  if (owns(w, id)) return { ok: false, msg: tr('Esa nave ya es tuya') };
  const short = cost.find(([a, n]) => w.wallet[a] < n);
  if (short) return { ok: false, msg: tr('Te faltan {0} {1}', fmt(short[1] - w.wallet[short[0]]), short[0]) };
  for (const [a, n] of cost) w.wallet[a] = round(w.wallet[a] - n);
  const star = s.cost.STAR ?? 0;
  w.stats.burned += star / 2;
  w.stats.treasury += star / 2;
  (w.ships ??= []).push(id);
  w.ship = id;
  note(w, tr('Estrenaste la nave {0}', s.name));
  return { ok: true, msg: tr('¡{0} es tuya! Ya la estás pilotando.', s.name) };
}
export function flyShip(w: WorldState, id: ShipId): Result {
  if (!owns(w, id)) return { ok: false, msg: tr('Todavía no tienes esa nave') };
  w.ship = id;
  return { ok: true, msg: tr('Ahora pilotas la {0}', shipDef(id).name) };
}
