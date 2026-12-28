// Ruta de prueba: los cuatro pasos que enseñan el juego completo sobre Stellar. Cada uno se marca solo, con lo que ya
// está en la red, para que quien evalúa no tenga que creernos.
import { loadWallet } from '../chain/session';
import { tr } from '../i18n';

const KEY = 'stellar-conquer.route',
  BET = 'stellar-conquer.route.bet';
interface Bet {
  id: number;
  planet: string;
  ends: number;
  /** ya se cobró */ paid?: boolean;
  /** wallet que la hizo */ by?: string;
}
/** al cobrar, el contrato borra la apuesta: se recuerda aquí para saber que ese paso ya se hizo */
const lastBet = (): Bet | null => {
  try {
    const b = JSON.parse(localStorage.getItem(BET) ?? 'null') as Bet | null;
    return b && b.by === loadWallet()?.id ? b : null;
  } catch {
    return null;
  }
};
/** se pide con ?ruta en la dirección y dura lo que la pestaña, aunque entre batallas se recargue la página */
export function onRoute(): boolean {
  try {
    if (new URLSearchParams(location.search).has('ruta')) sessionStorage.setItem(KEY, '1');
    return sessionStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}
export const leaveRoute = () => {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* sin almacenamiento */
  }
};

export interface RouteOptions {
  /** planetas que esta wallet conquistó en el contrato */
  held(): string[];
  onWallet(): void;
  /** `bet`: ya hay una apuesta, basta con enseñar la lista */ onMarket(bet: boolean): void;
  onPlanet(slug?: string): void;
  onLeave(): void;
  onBridge(): void;
  onSwap(): void;
}
/** devuelve la función que la apaga */
export function routePanel(root: HTMLElement, o: RouteOptions): () => void {
  let bet = lastBet(),
    paid = !!bet?.paid,
    alive = true;
  const explorer = (id: string) =>
    `<a href="https://stellar.expert/explorer/testnet/contract/${id}" target="_blank" rel="noopener">${tr('Ver en Stellar')}</a>`;
  function draw() {
    const w = loadWallet(),
      ready = !!w?.funded,
      held = o.held(),
      late = !!bet && Date.now() / 1000 > bet.ends;
    const steps: [boolean, string, string, string, string][] = [
      [
        ready,
        tr('Crea tu wallet'),
        tr('Una huella, sin extensión ni frase secreta. Llega con monedas de prueba.'),
        'wallet',
        tr('Crear wallet'),
      ],
      [
        !!bet,
        tr('Haz un pronóstico'),
        tr('Abre un mercado de 10 minutos en un planeta ajeno y compra acciones de tu bando.'),
        'market',
        tr('Ir al mercado'),
      ],
      [
        paid || (!!bet && held.includes(bet.planet)),
        tr('Conquista ese planeta'),
        tr('Una batalla de 3 a 5 minutos. Stellar comprueba quién ganó antes de cambiar el dueño.'),
        'planet',
        tr('Ir al planeta'),
      ],
      [
        paid,
        tr('Cobra'),
        late
          ? tr('Ya llegó la hora: cierra el mercado y cobra.')
          : tr('Al llegar la hora, el contrato mira quién tiene el planeta y paga.'),
        'market',
        tr('Ir al mercado'),
      ],
    ];
    const next = steps.findIndex(s => !s[0]);
    root.innerHTML = `<h2>${tr('Compruébalo en 15 minutos')}</h2><p class="u-lead">${tr('Cuatro pasos sobre Stellar testnet. Se marcan solos con lo que ya está en la red.')}</p>
      <ol class="t-steps">${steps.map(([ok, title, text, go, label], i) => `<li class="${ok ? 'ok' : i === next ? 'now' : ''}"><div><b>${title}</b><p>${text}</p>${ok && i === 0 ? explorer(w!.id) : ''}</div>${ok ? `<em>${tr('Hecho')}</em>` : i === next ? `<button class="u-cta" data-step="${go}">${label}</button>` : ''}</li>`).join('')}</ol>
      <div class="t-more"><b>${tr('¿Con tiempo para más?')}</b><p>${tr('Trae USDC desde otra red con CCTP de Circle, con USDC de prueba gratis, o cámbialo en Soroswap y mira la gráfica del mercado.')}</p><button class="u-btn" id="t-bridge" ${ready ? '' : 'disabled'}>${tr('Traer USDC de otra red')}</button> <button class="u-btn" id="t-swap">${tr('Cambiar monedas')}</button></div>
      <div class="u-foot"><button class="u-btn" id="t-leave">${tr('Salir de la ruta')}</button></div>`;
    root.querySelector('#t-bridge')!.addEventListener('click', o.onBridge);
    root.querySelector('#t-swap')!.addEventListener('click', o.onSwap);
    root.querySelector('#t-leave')!.addEventListener('click', () => {
      leaveRoute();
      o.onLeave();
    });
    root
      .querySelectorAll<HTMLElement>('[data-step]')
      .forEach(b =>
        b.addEventListener('click', () =>
          b.dataset.step === 'wallet'
            ? o.onWallet()
            : b.dataset.step === 'market'
              ? o.onMarket(!!bet)
              : o.onPlanet(bet?.planet),
        ),
      );
  }
  draw();
  void import('../chain/market')
    .then(c => c.readMarkets())
    .then(l => {
      const f = l.find(x => x.mine) ?? l.find(x => x.id === bet?.id);
      if (!f) return;
      paid = !f.mine && f.state !== 'open';
      bet = { id: f.id, planet: f.planet, ends: f.ends, paid, by: loadWallet()?.id };
      try {
        localStorage.setItem(BET, JSON.stringify(bet));
      } catch {
        /* sin almacenamiento */
      }
      if (alive) draw();
    })
    .catch(e => console.warn('Ruta:', e));
  return () => {
    alive = false;
  };
}

// ---------- recorrido rápido: lo mejor del juego en cinco paradas, sin wallet ----------
const TOUR = 'stellar-conquer.tour';
/** una conquista nuestra del 23 de diciembre de 2026, comprobada por el contrato Galaxy */
const PROOF = '6488126a5b5961f56729e3482572206a9c3e9a32606b52d323ebaad8635ef383';
export type TourStop = 'fly' | 'land' | 'proof' | 'swap' | 'market';
const STOPS: [TourStop, string, string, string][] = [
  [
    'fly',
    tr('Vuela a un proyecto real'),
    tr('La nave va sola hasta el planeta de Anclap y abre su ficha.'),
    tr('Volar'),
  ],
  [
    'land',
    tr('Pasea por un mundo'),
    tr('Baja a Blend y descubre a pie cómo funciona un préstamo. Vuelves cuando quieras.'),
    tr('Aterrizar'),
  ],
  [
    'proof',
    tr('Mira una victoria en Stellar'),
    tr('Una conquista nuestra que el contrato comprobó antes de cambiar el dueño del planeta.'),
    tr('Ver en Stellar'),
  ],
  [
    'swap',
    tr('Cambia monedas'),
    tr('Mercados de Soroswap en la red de pruebas, con sus precios de esta semana.'),
    tr('Abrir el DEX'),
  ],
  [
    'market',
    tr('Pronostica quién gana'),
    tr('Un mercado sobre qué bando tendrá cada planeta. Puedes ir a pelear por lo que compraste.'),
    tr('Ver mercados'),
  ],
];
/** paradas ya vistas. Se recuerdan en este navegador: al volver otro día, el recorrido sigue donde iba */
export function tourDone(): TourStop[] {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(TOUR) ?? '[]');
    return Array.isArray(x) ? STOPS.map(s => s[0]).filter(id => x.includes(id)) : [];
  } catch {
    return [];
  }
}
/** lo mismo mientras se está haciendo, o null si no. También se pide con ?tour en la dirección */
export function tourSeen(): TourStop[] | null {
  try {
    if (new URLSearchParams(location.search).has('tour') && sessionStorage.getItem(TOUR) === null) startTour();
    return sessionStorage.getItem(TOUR) === 'on' ? tourDone() : null;
  } catch {
    return null;
  }
}
const keep = (seen: TourStop[]) => {
  try {
    localStorage.setItem(TOUR, JSON.stringify(seen));
  } catch {
    /* sin almacenamiento */
  }
};
/** una parada cuenta también si se llegó a ella por cuenta propia; true si es nueva */
export function seeStop(id: TourStop): boolean {
  const seen = tourDone();
  if (seen.includes(id)) return false;
  keep([...seen, id]);
  return true;
}
export const startTour = () => {
  try {
    sessionStorage.setItem(TOUR, 'on');
  } catch {
    /* sin almacenamiento */
  }
};
export const nextStop = (seen: TourStop[]) => STOPS.find(([id]) => !seen.includes(id)) ?? null;
export const TOUR_LENGTH = STOPS.length;
export function leaveTour(): void {
  try {
    // 'off' y no vacío: con ?tour en la dirección volvería a empezar
    sessionStorage.setItem(TOUR, 'off');
  } catch {
    /* sin almacenamiento */
  }
  // si quedara en la dirección, volvería a empezar solo
  const u = new URL(location.href);
  if (u.searchParams.has('tour')) {
    u.searchParams.delete('tour');
    history.replaceState(history.state, '', u);
  }
}
export function tourPanel(
  root: HTMLElement,
  o: { onStop(id: TourStop): void; onRoute(): void; onLeave(): void; onAgain(): void },
): void {
  const seen = tourDone(),
    next = nextStop(seen)?.[0];
  // completado: se felicita una vez y deja de salir solo
  if (!next) leaveTour();
  root.innerHTML = `<h2>${next ? tr('Recorrido rápido') : tr('Ya viste lo principal')}</h2><p class="u-lead">${next ? tr('Cinco paradas para ver lo mejor del juego. No necesitas wallet.') : tr('Ahora puedes comprobarlo tú: crea una wallet gratis y conquista un planeta.')}</p>
    <ol class="t-steps">${STOPS.map(([id, title, text, label]) => {
      const ok = seen.includes(id),
        kind = id === next ? 'u-cta' : 'u-btn';
      return `<li class="${ok ? 'ok' : id === next ? 'now' : ''}"><div><b>${title}</b><p>${text}</p>${ok ? `<em>${tr('Visto')}</em>` : ''}</div>${id === 'proof' ? `<a class="${kind}" data-stop="proof" href="https://stellar.expert/explorer/testnet/tx/${PROOF}" target="_blank" rel="noopener">${label}</a>` : `<button class="${kind}" data-stop="${id}">${label}</button>`}</li>`;
    }).join('')}</ol>
    <div class="t-more"><b>${tr('¿Quieres comprobarlo todo?')}</b><p>${tr('Con tu propia wallet: haz un pronóstico, conquista el planeta y cobra. Toma unos 15 minutos.')}</p><button class="${next ? 'u-btn' : 'u-cta'}" id="t-route">${tr('Hacer la ruta completa')}</button></div>
    <div class="u-foot"><button class="u-btn" id="t-end">${next ? tr('Salir del recorrido') : tr('Seguir jugando')}</button>${next ? '' : `<button class="u-btn" id="t-again">${tr('Repetir el recorrido')}</button>`}</div>`;
  root.querySelectorAll<HTMLElement>('[data-stop]').forEach(b =>
    b.addEventListener('click', () => {
      const id = b.dataset.stop as TourStop;
      seeStop(id);
      o.onStop(id);
    }),
  );
  root.querySelector('#t-route')!.addEventListener('click', () => {
    leaveTour();
    o.onRoute();
  });
  root.querySelector('#t-again')?.addEventListener('click', () => {
    keep([]);
    o.onAgain();
  });
  root.querySelector('#t-end')!.addEventListener('click', () => {
    leaveTour();
    o.onLeave();
  });
}
