// Puerta de entrada: decide entre la portada y el juego. El juego (Three.js, contratos) solo se descarga cuando
// hace falta; quien recarga a media partida o llega con un enlace directo no vuelve a pasar por la portada.
import { guarded, PLAY } from './ui/exit';
import { watchVersion } from './ui/fresh';

watchVersion();

const note = (key: string) => {
  try {
    return sessionStorage.getItem(key) !== null;
  } catch {
    return false;
  }
};
const query = new URLSearchParams(location.search);

if (
  location.hash === PLAY ||
  query.has('conquista') ||
  query.has('vitrina') ||
  query.has('ruta') ||
  query.has('tour') ||
  query.has('mundo') ||
  note('stellar-conquer.return') ||
  note('stellar-conquer.conquest')
) {
  if (location.hash !== PLAY) history.replaceState(null, '', PLAY);
  void import('./main');
} else {
  void import('./landing/landing').then(l =>
    l.showLanding(async () => {
      history.pushState(null, '', PLAY);
      await import('./main');
    }),
  );
}
// «Atrás» desde el juego regresa a la portada
addEventListener('popstate', () => {
  if (location.hash !== PLAY && !guarded()) location.reload();
});
