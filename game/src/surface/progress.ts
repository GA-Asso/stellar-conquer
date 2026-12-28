// Hasta dónde se llegó en cada mundo a pie. Vive en este navegador: el premio lo sigue dando `discovered`, una sola vez.
const KEY = 'stellar-conquer.walks';

export interface Walk {
  /** torres encendidas, en orden */ lit: number;
  /** experimentos resueltos */ learned: number[];
  /** se está repitiendo un mundo ya completado */ again?: boolean;
}

const all = (): Record<string, Walk> => {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return x && typeof x === 'object' ? (x as Record<string, Walk>) : {};
  } catch {
    return {};
  }
};
/** lo guardado de un mundo, o null si no hay nada que sirva */
export function walkOf(node: string): Walk | null {
  const w = all()[node];
  return w && Number.isInteger(w.lit) && w.lit >= 0 && Array.isArray(w.learned) ? w : null;
}
export function keepWalk(node: string, w: Walk): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...all(), [node]: w }));
  } catch {
    /* sin almacenamiento */
  }
}
