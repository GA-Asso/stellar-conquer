// Íconos del menú inferior del Universo: trazos de 24 × 24 que toman el color del texto.
const draw = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  target: draw('<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
  scout: draw('<path d="M4 20 20 4M20 4l-9 3M20 4l-3 9"/><path d="M4 11a9 9 0 0 1 3-6M13 20a9 9 0 0 0 6-3"/>'),
  world: draw('<path d="M2 20c4-5 7-5 10-2s6 1 10-3"/><path d="M9 3h6l2 6H7zM8 9l-1 4M16 9l1 4"/>'),
  war: draw('<path d="m12 3 8 4v5c0 5-4 8-8 9-4-1-8-4-8-9V7z"/><path d="M12 8v8M8 12h8"/>'),
  duel: draw('<path d="M4 4l11 11M20 4 9 15M12 18l3-3 4 4M12 18l-3-3-4 4"/>'),
  mine: draw('<circle cx="12" cy="12" r="5"/><path d="M3 16c-2 3 3 3 9-1s11-9 9-11-4 0-6 1"/>'),
  market: draw('<path d="M3 20h18M6 20v-6M11 20V9M16 20v-8"/><path d="m4 9 6-5 5 4 6-5"/>'),
};
