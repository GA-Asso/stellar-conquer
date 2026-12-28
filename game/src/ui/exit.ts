// Evita perder la partida al volver atrás sin querer (en el Mac basta deslizar dos dedos). Mientras hay algo en juego se
// mantiene una entrada de más en el historial: «Atrás» la consume, no cambia de página y abre la pregunta de salida.
// Si el navegador se va de todos modos (otra web, cerrar la pestaña), avisa él con su propio mensaje.
export const PLAY = '#jugar';
const GUARD = 'stellar-conquer.guard';

let onBack: (() => void) | null = null;
let atRisk: () => boolean = () => false;

const arm = () => {
  if (onBack && history.state !== GUARD) history.pushState(GUARD, '', PLAY);
};

/** `back`: qué hacer cuando el jugador intenta volver atrás. `risk`: ¿hay una partida viva que valga un aviso al cerrar? */
export function guardExit(back: () => void, risk: () => boolean = () => false) {
  onBack = back;
  atRisk = risk;
  arm();
}
/** el juego se va por decisión del jugador: ya no hay que preguntar */
export function releaseExit() {
  onBack = null;
  atRisk = () => false;
}
export const guarded = () => onBack !== null;

if (typeof window !== 'undefined') {
  addEventListener('popstate', () => {
    if (!onBack) return;
    arm();
    onBack();
  });
  addEventListener('beforeunload', e => {
    if (atRisk()) e.preventDefault();
  });
}
