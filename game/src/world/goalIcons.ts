// Íconos del menú inferior del Universo: trazos de 24 × 24 que toman el color del texto.
import { galaxyOf } from './ecosystem';
import type { Mission } from './missions';

const draw = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  target: draw('<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
  scout: draw('<path d="M4 20 20 4M20 4l-9 3M20 4l-3 9"/><path d="M4 11a9 9 0 0 1 3-6M13 20a9 9 0 0 0 6-3"/>'),
  flag: draw('<path d="M6 21.500V3M6 4h13l-4 4.500 4 4.500H6"/>'),
  ship: draw(
    '<path d="M12 2c3 3 4 7 4 12l4 5-5-1-1 3h-4l-1-3-5 1 4-5c0-5 1-9 4-12z"/><circle cx="12" cy="10" r="1.8"/>',
  ),
  world: draw('<path d="M2 20c4-5 7-5 10-2s6 1 10-3"/><path d="M9 3h6l2 6H7zM8 9l-1 4M16 9l1 4"/>'),
  war: draw('<path d="m12 3 8 4v5c0 5-4 8-8 9-4-1-8-4-8-9V7z"/><path d="M12 8v8M8 12h8"/>'),
  duel: draw('<path d="M4 4l11 11M20 4 9 15M12 18l3-3 4 4M12 18l-3-3-4 4"/>'),
  mine: draw('<circle cx="12" cy="12" r="5"/><path d="M3 16c-2 3 3 3 9-1s11-9 9-11-4 0-6 1"/>'),
  market: draw('<path d="M3 20h18M6 20v-6M11 20V9M16 20v-8"/><path d="m4 9 6-5 5 4 6-5"/>'),
  // wallet
  finger: draw(
    '<path d="M5 11a7 7 0 0 1 14 0v2M8.500 20c-1.500-3-1-6-1-9a4.500 4.500 0 0 1 9 0c0 3 0 5-.800 8M12 11c0 4 .500 6-.500 10M4.500 15.500V14"/>',
  ),
  gift: draw('<path d="M4 9h16v4H4zM6 13v8h12v-8M12 9v12M12 9C9 9 7 7 8 5s4-1 4 4c0-5 3-6 4-4s-1 4-4 4"/>'),
  lock: draw('<path d="M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3M12 15v3"/>'),
  plus: draw('<circle cx="12" cy="12" r="9"/><path d="M12 7.500v9M7.500 12h9"/>'),
  swap: draw('<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>'),
  receive: draw('<path d="M12 3v12M7 10.500l5 5 5-5M4 20h16"/>'),
};
/** símbolo propio de lo que hace cada mundo; no son los logos de los proyectos */
export const WORLD_ICON: Record<string, string> = {
  blend: draw('<path d="M9 3h6M10 3v5l-5 9a3 3 0 0 0 3 4h8a3 3 0 0 0 3-4l-5-9V3M7.500 14h9"/>'),
  soroswap: ICON.swap,
  aquarius: draw('<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM9 14.500a3 3 0 0 0 3 3"/>'),
  defindex: draw('<path d="m12 3 9 5-9 5-9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5"/>'),
  reflector: draw('<path d="M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z"/><circle cx="12" cy="12" r="3"/>'),
  freighter: draw('<circle cx="8" cy="8" r="5"/><path d="m11.500 11.500 9 9M16 16l3-3M18.500 18.500l2-2"/>'),
  moneygram: draw(
    '<path d="M2 6h20v12H2zM6 6a4 4 0 0 1-4 4M18 6a4 4 0 0 0 4 4M6 18a4 4 0 0 0-4-4M18 18a4 4 0 0 1 4-4"/><circle cx="12" cy="12" r="2.500"/>',
  ),
  usdc: draw(
    '<circle cx="12" cy="12" r="9"/><path d="M15 9c0-1.500-1.300-2.200-3-2.200S9 7.500 9 9.200c0 3.600 6 2 6 5.400 0 1.600-1.300 2.600-3 2.600s-3-.8-3-2.400M12 5v14"/>',
  ),
  etherfuse: draw(
    '<path d="M5 3h14v12H5zM8.500 7h7M8.500 10.500h4"/><circle cx="16" cy="16" r="3"/><path d="m14.500 18.500-1 3.500 2.500-1.200 2.500 1.200-1-3.500"/>',
  ),
  benji: draw('<path d="m3 9 9-6 9 6zM5 9v9M10 9v9M14 9v9M19 9v9M3 21h18"/>'),
};

/** emblema de cada galaxia: lo que se hace en ella. Sale en las fichas, las misiones y las insignias */
const SIGIL: Record<string, string> = {
  nucleo: draw(
    '<path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l3.500 3.500M15.500 15.500 19 19M19 5l-3.500 3.500M8.500 15.500 5 19"/><path d="M12 9.500 14.500 12 12 14.500 9.500 12z"/>',
  ),
  wallets: draw(
    '<circle cx="8" cy="8" r="4.500"/><path d="m11.300 11.300 9.200 9.200M15.500 15.500l3-3M18.500 18.500l2.500-2.500"/>',
  ),
  defi: draw('<path d="M3 17 9 9l5 5 7-9M15.500 5H21v5.500M3 21h18"/>'),
  pagos: draw('<path d="M21 3 2.500 10.500l7 3.500 3.500 7zM21 3 9.500 14"/>'),
  soroban: draw('<path d="M2 7h17c0 4-3 5.500-6 6v3l3.500 4h-11L9 16v-3C5 12.500 2.500 10 2 7zM19 7h3"/>'),
  rwa: draw('<path d="m2.500 9 9.500-6 9.500 6zM5.500 9v9M10 9v9M14 9v9M18.500 9v9M2.500 21h19"/>'),
  ia: draw('<path d="M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>'),
  juegos: draw(
    '<path d="M6.500 7h11l4 11-3.500 1.500L15 15H9l-3 4.500L2.500 18zM8.500 9.500v3M7 11h3M15.500 11h1.500"/>',
  ),
  comunidad: draw('<path d="M4 4h16v11h-8l-5 5v-5H4zM8 8.500h8M8 11.500h5"/>'),
  socios: draw(
    '<path d="M12 7v14M12 21c-5 0-8-3-8.500-7.500M12 21c5 0 8-3 8.500-7.500M8 11h8"/><circle cx="12" cy="4.500" r="2.500"/>',
  ),
  frontera: draw('<path d="m2 20 7-12 4 6 2.500-3.500L22 20zM9 8V2l5 2-5 2"/>'),
};
/** emblema de una misión: el de su galaxia o el de su capítulo */
export const missionHue = (m: Mission) =>
  m.chapter === 'conquista' ? galaxyOf(m.galaxy).color : m.chapter === 'explora' ? '#4fd8ff' : '#ff8a5c';
export const emblem = (m: Mission) =>
  m.chapter === 'conquista'
    ? sigil(m.galaxy, missionHue(m))
    : `<span class="sig" style="--e:${missionHue(m)}">${m.chapter === 'explora' ? ICON.world : ICON.war}</span>`;
export const sigil = (galaxy: string, color: string) =>
  `<span class="sig" style="--e:${color}">${SIGIL[galaxy] ?? ICON.target}</span>`;
