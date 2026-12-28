// Portada: un viaje que el scroll recorre (casco, universo, batalla, conquista y los tres bandos), capturas del juego
// de verdad, los mundos a pie, los mapas de batalla y las pruebas en la red. No usa Three.js ni anima nada en reposo: solo pinta cuando algo se mueve.
import './landing.css';
import TESTNET from '../chain/deployment.testnet.json';
import { lang, langButton, LOCALE, tr, wireLang } from '../i18n';
import { loadWorld, saveWorld } from '../world/economy';
import { CATALOG_SLUGS, chooseFaction, FACTIONS, walletSide, type FactionId } from '../world/factions';
import { payout } from '../world/payout';
import { LAYOUTS } from '../conquest/maps';
import { surfaceOf, WORLDS } from '../surface/worlds';
import { generatedAt, totals } from '../world/data/raven.json';
import { NAMES } from './names';
import helmet from './img/helmet.webp';
import { Film } from './film';
import orbitClip from './img/orbit.mp4';
import orbitStill from './img/orbit.webp';
import flightClip from './img/flight.mp4';
import flightStill from './img/flight.webp';

const SHOTS = import.meta.glob<string>('./img/{es,en,world,map}-*.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});
/** captura a dos tamaños: el navegador baja la grande solo si la pantalla la aprovecha */
const shot = (name: string, sizes: string, big: number, set: string = lang) => {
  const url = (s = '') => SHOTS[`./img/${set}-${name}${s}.webp`];
  return `src="${url()}" srcset="${url()} ${big / 2}w, ${url('@2x')} ${big}w" sizes="${sizes}"`;
};
const REPO = 'https://github.com/GA-Asso/stellar-conquer';
const explorer = (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`;
const ARROW =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" aria-hidden="true"><path d="M4 12h15M13 5.500l6.500 6.500-6.500 6.500"/></svg>';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** cuánto se ha recorrido una sección fija: 0 al pegarse arriba, 1 al soltarse */
function through(el: HTMLElement) {
  const r = el.getBoundingClientRect(),
    way = r.height - innerHeight;
  return way > 0 ? clamp(-r.top / way) : 0;
}

/** parte de cada tramo que mueve la cámara; el resto se queda quieto para poder leer */
const TRAVEL = 0.7;
const INTRO_MS = 2600;

/** mundos que se ven al abrirse la compuerta (hay más: `WORLDS`) */
const LANDINGS: [string, string][] = [
  ['blend', 'Blend'],
  ['aquarius', 'Aquarius'],
  ['moneygram', 'MoneyGram'],
  ['freighter', 'Freighter'],
];

/** los ojos del casco (en % de la pantalla) se abren hasta ocuparla entera */
const EYE: [number, number][] = [
  [-14, -9.5],
  [-2.5, 2],
  [-4.5, 10],
  [-10.5, 10],
  [-14, 3],
];
const HALF: [number, number][] = [
  [-50, -50],
  [0, -50],
  [0, 50],
  [-50, 50],
  [-50, 0],
];
function visor(t: number) {
  const wide = innerWidth / innerHeight / 1.67,
    big = wide < 0.6 ? 1.7 : 1; // conserva la forma en vertical
  const l = EYE.map(([x, y], i) => [mix(x * big, HALF[i][0], t), mix(y * big * wide, HALF[i][1], t)]);
  const at = (i: number, side: number) => `${(50 + l[i][0] * side).toFixed(2)}% ${(50 + l[i][1]).toFixed(2)}%`;
  const mid = `50% ${(50 + l[1][1]).toFixed(2)}%`;
  return `polygon(${[at(0, 1), at(1, 1), mid, at(1, -1), at(0, -1), at(4, -1), at(3, -1), at(2, -1), at(1, -1), mid, at(1, 1), at(2, 1), at(3, 1), at(4, 1)].join(',')})`;
}

export function showLanding(play: () => Promise<void>) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const words = (text: string) =>
    text
      .split(' ')
      .map(w => `<span>${w}</span>`)
      .join(' ');
  const side = (id: FactionId) => {
    const f = FACTIONS.find(x => x.id === id)!;
    return `<div class="lp-cue lp-side" style="--side:${f.color}"><h2>${f.name}</h2><div><p>${f.motto}</p><button class="lp-btn" data-side="${id}">${tr('Luchar con {0}', f.name)}${ARROW}</button></div></div>`;
  };
  const tour: [string, string, string][] = [
    [
      'universe',
      tr('Vuela entre proyectos reales'),
      tr('Cada planeta abre la ficha del proyecto: qué hace, su web y quién lo controla.'),
    ],
    [
      'wallet',
      tr('Entra con tu huella'),
      tr('Tu wallet se crea con una passkey. Sin frase secreta y sin instalar nada.'),
    ],
    [
      'dex',
      tr('Cambia monedas de verdad'),
      tr('Un DEX de Stellar dentro del juego: ves la ruta y el mínimo, y firmas con tu huella.'),
    ],
    [
      'bridge',
      tr('Trae USDC desde otras redes'),
      tr(
        'Conecta MetaMask, o mándalo a tu dirección con un código QR sin conectar nada. La comisión sale del mismo USDC.',
      ),
    ],
  ];
  const count = (n: number) => `<b>${n.toLocaleString(LOCALE)}</b>`,
    fund = `<b>$${Math.round(totals.scfUSD / 1e6)}${lang === 'es' ? ' ' : ''}M</b>`;
  const rows = [0, 1, 2].map(r => NAMES.filter((_, i) => i % 3 === r));
  const c = TESTNET.contracts;
  const proofs: [string, string, string][] = [
    ['Galaxy', tr('Sortea el mapa, comprueba quién ganó y solo entonces cambia el dueño del planeta.'), c.galaxy],
    ['Duel', tr('Guarda los pronósticos y paga según lo que dice Galaxy. Nadie decide el resultado.'), c.duel],
    ...('market' in c
      ? [
          [
            'Market',
            tr(
              'Mercado de predicciones con libro de órdenes y AMM sobre qué bando tendrá un planeta. Lee el dueño en Galaxy.',
            ),
            String(c.market),
          ] as [string, string, string],
        ]
      : []),
    ['Mine', tr('Emite litio, helio-3, titanio e hielo solo a quien controla el planeta.'), c.mine],
    [
      'Rewards',
      tr('Paga el premio de cada victoria comprobada desde un fondo público. No puede crear monedas.'),
      c.rewards,
    ],
    [
      'Anchor',
      tr('Cambia las monedas del juego por XLM de prueba a un precio fijo, desde una reserva a la vista.'),
      c.anchor,
    ],
    [
      'Profile',
      tr('Guarda el nombre y la bio que cada jugador decide publicar. Solo su dueño puede cambiarlos.'),
      c.profile,
    ],
  ];
  // los mercados que abrió la tesorería del juego. El código es de Soroswap; el de USDC / XLM ya existía y no se cuenta
  const pools = [
    ...(['STAR', 'LMN', 'MTL', 'NRG'] as const).map(a => [a, 'XLM', TESTNET.dex.pairs[a]] as const),
    ['STAR', 'USDC', TESTNET.dex.usdcPairs.STAR] as const,
  ];
  const coins = Object.entries({
    ...TESTNET.assets,
    ...Object.fromEntries((['LITHIUM', 'HELIUM3', 'TITANIUM', 'ICE'] as const).map(k => [k, TESTNET.resources[k]])),
  });
  const small = (id: string) => `<code>${id.slice(0, 6)}…${id.slice(-6)}</code>`;
  const d = document.createElement('div');
  d.className = 'lp';
  d.innerHTML = `
    <header class="lp-top"><a class="lp-brand" href="#" aria-label="Stellar Conquer"><i class="lp-logo"></i><b>Stellar Conquer</b></a><nav>${langButton('lp-lang')}<button class="lp-btn small" data-play>${tr('Jugar')}</button></nav></header>
    <main>
      <section class="lp-film" aria-label="${tr('Presentación')}"><div class="lp-stage">
        <div class="lp-cam"><canvas aria-hidden="true"></canvas></div>
        <div class="lp-cue lp-hero"><h1><span>Stellar</span> <span>Conquer</span></h1>
          <div class="lp-pitch"><div><p>${tr('El juego de estrategia donde cada planeta es un proyecto real de Stellar y cada victoria queda en la red.')}</p><p aria-hidden="true">${tr('Baja para entrar')}</p></div><button class="lp-btn" data-play>${tr('Jugar gratis')}${ARROW}</button></div></div>
        <div class="lp-cue lp-at-tl"><h2>${tr('{0} planetas por conquistar', CATALOG_SLUGS.length)}</h2><p>${tr('Todos existen: wallets, exchanges, pagos y herramientas que se construyeron sobre Stellar.')}</p></div>
        <div class="lp-cue lp-at-bl"><h2>${tr('Rompe el escudo en cinco minutos')}</h2><p>${tr('Batallas cortas, contra una defensa que crece con el tamaño del proyecto.')}</p></div>
        <div class="lp-cue lp-at-tl lp-narrow"><h2>${tr('La red comprueba tu victoria')}</h2><p>${tr('Stellar comprueba quién ganó. Si fuiste tú, el planeta es de tu bando para todos.')}</p></div>
        ${side('nova')}${side('pulsar')}${side('quasar')}
        <div class="lp-rail" aria-hidden="true"><i></i></div>
      </div></section>
      <section class="lp-words"><div class="lp-stage"><p>${words(tr('Cada planeta tiene dueño. Cada victoria es una transacción. Cada recurso se gana jugando.'))}</p></div></section>
      <section class="lp-orbit"><div class="lp-stage"><div class="lp-orb">${[
        [orbitClip, orbitStill],
        [flightClip, flightStill],
      ]
        .map(
          ([clip, still]) =>
            `<video data-src="${clip}" poster="${still}" muted loop playsinline preload="none" disablepictureinpicture aria-hidden="true"></video>`,
        )
        .join('')}</div><i class="lp-ring" aria-hidden="true"></i>
        <div class="lp-orbit-t"><h2>${tr('Un universo en movimiento')}</h2><p>${tr('Los planetas giran alrededor del centro de su galaxia, cada uno en su órbita. Lo que ves se grabó dentro del juego.')}</p></div>
        <div class="lp-orbit-t"><h2>${tr('Vuela hacia donde quieras')}</h2><p>${tr('Arriba, abajo o entre dos planetas. Y si prefieres mirar, el piloto automático los rodea por ti.')}</p><button class="lp-btn" data-play>${tr('Pilotar la nave')}${ARROW}</button></div>
      </div></section>
      <section class="lp-atlas">
        <div class="lp-names" aria-hidden="true">${rows.map(r => `<p>${r.map(n => `<span>${n}</span>`).join('')}</p>`).join('')}</div>
        <div class="lp-atlas-t"><h2>${tr('Todo el ecosistema de Stellar, en un solo mapa')}</h2><div>
          <p>${tr('{0} proyectos y {1} socios repartidos en galaxias. Vuela hasta cualquiera y mira qué hace, cuánta financiación recibió y si está auditado.', count(totals.projects), count(totals.partners))}</p>
          <p>${tr('Y con el Observatorio Raven lo ves completo: {0} entregados por el Stellar Community Fund, {1} auditorías, stablecoins, activos reales y hackathons.', fund, count(totals.audits))}</p>
          <button class="lp-btn" data-play>${tr('Explorar el ecosistema')}${ARROW}</button></div></div>
        <figure><img ${shot('observatory', '92vw', 2560)} alt="${tr('Observatorio Raven dentro del juego')}" loading="lazy" decoding="async" width="1280" height="764"><figcaption>${tr('Datos de Stellar Scout, la fuente que consulta Raven. Instantánea del {0}.', new Date(generatedAt).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }))}</figcaption></figure>
      </section>
      <section class="lp-land"><div class="lp-stage">
        ${LANDINGS.map(([id]) => `<div class="lp-world"><img ${shot(id, 'max(100vw, 160vh)', 2400, 'world')} alt="" loading="lazy" decoding="async"></div>`).join('')}
        ${LANDINGS.map(([id, name]) => {
          const w = surfaceOf(id)!;
          return `<div class="lp-place"><h2>${name}</h2><h3>${w.place}</h3><p>${w.goal}</p><a class="lp-btn" href="?mundo=${id}">${tr('Aterrizar en {0}', name)}${ARROW}</a></div>`;
        }).join('')}
        ${['up', 'down'].map((half, i) => `<div class="lp-door ${half}"${i ? ' aria-hidden="true"' : ''}><i class="lp-logo"></i>${i ? '<b>' : '<h2>'}${tr('Aterriza y camina')}${i ? '</b>' : '</h2>'}<p>${tr('{0} mundos para recorrer a pie y aprender cómo funciona cada proyecto.', WORLDS.length)}</p></div>`).join('')}
      </div></section>
      <section class="lp-visor"><div class="lp-stage"><div class="lp-glow"><img ${shot('battle', 'max(115vw, 192vh)', 3200)} alt="${tr('Batalla por un planeta dentro del juego')}" loading="lazy"></div><div class="lp-visor-t"><h2>${tr('Así se ve de verdad')}</h2><p>${tr('Captura de una batalla en el navegador, sin retoques.')}</p></div></div></section>
      <section class="lp-maps"><div class="lp-stage">
        <div class="lp-maps-t"><h2>${tr('{0} campos de batalla', LAYOUTS.length)}</h2><ol>${LAYOUTS.map(m => `<li><strong>${m.name}</strong><p>${m.hint}</p></li>`).join('')}</ol></div>
        <div class="lp-deck" aria-hidden="true">${LAYOUTS.map((_, i) => `<div><img ${shot(String(i), '(max-width: 900px) 92vw, 60vw', 2000, 'map')} alt="" loading="lazy" decoding="async" width="1000" height="625"></div>`).join('')}</div>
      </div></section>
      <section class="lp-bet"><div class="lp-bet-t"><h2>${tr('¿Tan seguro estás de ganar?')}</h2>
          <p class="lp-lead">${tr('Apuesta por ti antes de una batalla corta. Los demás tienen 90 segundos para ir contigo o en tu contra. Al terminar, cobras directo del contrato.')}</p>
          <p class="lp-free"><strong>${tr('Apostar es opcional.')}</strong> ${tr('Jugar es gratis: no hace falta wallet ni dinero, y las apuestas usan monedas de prueba.')}</p></div>
        <div class="lp-slip"><div class="lp-chips" role="group" aria-label="${tr('Tu apuesta')}"><span>${tr('Tu apuesta')}</span>${[5, 25, 100].map(n => `<button data-bet="${n}" aria-pressed="${n === 25}">${n} XLM</button>`).join('')}</div>
          <div class="lp-chips" role="group" aria-label="${tr('Apuestan en tu contra')}"><span>${tr('Apuestan en tu contra')}</span>${[0, 50, 100].map(n => `<button data-rival="${n}" aria-pressed="${n === 100}">${n ? '' : tr('Nadie')}</button>`).join('')}</div>
          <dl aria-live="polite"><div><dt>${tr('Si ganas, cobras')}</dt><dd id="lp-win"></dd></div><div><dt>${tr('Si pierdes')}</dt><dd id="lp-lose"></dd></div></dl>
          <p>${tr('Ya incluye la comisión del 2 %. Si nadie va en tu contra, recuperas lo que pusiste.')}</p></div></section>
      <section class="lp-tour"><div class="lp-stage"><div class="lp-track">${tour.map(([img, t, p]) => `<figure><img ${shot(img, '(max-width: 900px) 92vw, 64vw', 2560)} alt="" loading="lazy" decoding="async" width="1280" height="764"><figcaption><h3>${t}</h3><p>${p}</p></figcaption></figure>`).join('')}</div></div></section>
      <section class="lp-proof"><h2>${tr('Compruébalo tú')}</h2><p class="lp-lead">${tr('Los contratos están publicados en Stellar testnet y el código es abierto.')}</p>
        <ul>${proofs.map(([n, t, id]) => `<li><a href="${explorer(id)}" target="_blank" rel="noopener"><strong>${n}</strong><span>${t}</span><code>${id.slice(0, 6)}…${id.slice(-6)}</code>${ARROW}</a></li>`).join('')}</ul>
        <div class="lp-pools"><h3>${tr('Ocho monedas propias')}</h3><p>${tr('Activos de Stellar que cualquier wallet puede mostrar. Las cuentas que las emitieron están bloqueadas: de STAR no puede haber más de 100 millones, y las otras siete solo las crea un contrato.')}</p>
          <ul>${coins.map(([a, id]) => `<li><a href="${explorer(id)}" target="_blank" rel="noopener"><strong>${a}</strong>${small(id)}</a></li>`).join('')}</ul></div>
        <div class="lp-pools"><h3>${tr('Mercados abiertos')}</h3><p>${tr('Abrimos cinco mercados en Soroswap: las cuatro monedas del juego contra XLM y STAR contra USDC. El contrato es de Soroswap; la liquidez inicial la pusimos nosotros.')}</p>
          <ul>${pools.map(([a, b, id]) => `<li><a href="${explorer(id)}" target="_blank" rel="noopener"><strong>${a}</strong><span>/ ${b}</span>${small(id)}</a></li>`).join('')}</ul></div>
        <a class="lp-btn lp-all" href="${REPO}/blob/main/docs/${LOCALE.startsWith('es') ? 'EN-LA-RED' : 'ONCHAIN'}.md" target="_blank" rel="noopener">${tr('Ver todo lo que está en la red')}${ARROW}</a>
        <p class="lp-note">${tr('Es una red de prueba: nada tiene valor real. Los encargos, la tienda y la Guerra total todavía son una simulación en tu navegador.')}</p></section>
      <section class="lp-end"><img src="${helmet}" alt="" loading="lazy" width="1100" height="1100"><div><h2>${tr('Tu bando te espera')}</h2><button class="lp-btn big" data-play>${tr('Jugar ahora')}${ARROW}</button></div></section>
    </main>
    <footer class="lp-foot"><span>${tr('Hecho para Stellar Hacks: Full Orbit')}</span><a href="${REPO}" target="_blank" rel="noopener">GitHub</a><span>${tr('Imágenes y videos del viaje creados con Kling AI')}</span></footer>`;
  document.documentElement.classList.add('lp-on');
  document.body.appendChild(d);
  wireLang(d);

  const $ = <T extends HTMLElement>(q: string) => d.querySelector<T>(q)!;
  const canvas = $<HTMLCanvasElement>('canvas'),
    cam = $('.lp-cam'),
    film$ = $('.lp-film'),
    rail = $('.lp-rail i');
  const cues = [...d.querySelectorAll<HTMLElement>('.lp-cue')];
  const word$ = $('.lp-words'),
    spans = [...word$.querySelectorAll('span')];
  const visor$ = $('.lp-visor'),
    glow = $('.lp-glow'),
    pic = glow.querySelector('img')!,
    visorText = $('.lp-visor-t');
  const names$ = $('.lp-names'),
    lines = [...names$.children] as HTMLElement[];
  const tour$ = $('.lp-tour'),
    track = $('.lp-track'),
    end = $('.lp-end img'),
    slides = [...track.children] as HTMLElement[];
  const land$ = $('.lp-land'),
    worlds = [...d.querySelectorAll<HTMLElement>('.lp-world')],
    places = [...d.querySelectorAll<HTMLElement>('.lp-place')],
    doors = [...d.querySelectorAll<HTMLElement>('.lp-door')];
  const maps$ = $('.lp-maps'),
    cards = [...$('.lp-deck').children] as HTMLElement[],
    fields = [...maps$.querySelectorAll('li')];
  const screen$ = $('.lp-atlas figure');
  const orbit$ = $('.lp-orbit'),
    orb = $('.lp-orb'),
    ring = $('.lp-ring'),
    clips = [...orb.children] as HTMLVideoElement[],
    orbitText = [...orbit$.querySelectorAll<HTMLElement>('.lp-orbit-t')];

  let film: Film | null = null,
    tall: boolean | null = null,
    raf = 0,
    live = true;
  let intro = calm || scrollY > 40 ? 1 : 0,
    introAt = 0,
    scroll = 0,
    px = 0,
    py = 0,
    tx = 0,
    ty = 0;
  const ask = () => {
    if (!raf && live) raf = requestAnimationFrame(tick);
  };

  const size = () => {
    const vertical = innerWidth / innerHeight < 0.85;
    if (vertical !== tall) {
      film?.destroy();
      tall = vertical;
      film = new Film(canvas, vertical ? 'm' : 'd', ask);
    }
    const dpr = Math.min(devicePixelRatio || 1, 2, 2560 / canvas.clientWidth),
      w = Math.round(canvas.clientWidth * dpr),
      h = Math.round(canvas.clientHeight * dpr);
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w;
      canvas.height = h;
    }
    ask();
  };

  function journey() {
    const r = film$.getBoundingClientRect();
    if (r.bottom < 0) return;
    // el primer tramo (los ojos que se encienden) corre solo al llegar; los demás los mueve el scroll
    const legs = film!.acts - 1,
      p = scroll * legs,
      leg = Math.min(legs - 1, Math.floor(p)),
      local = p - leg;
    const move = calm ? Math.round(clamp(local / TRAVEL)) : smooth(clamp(local / TRAVEL));
    film!.draw(p <= 0.0001 ? smooth(intro) * 0.9999 : Math.min(film!.acts - 0.0001, 1 + leg + Math.min(move, 0.9999)));
    const drift = p <= 0 ? 0 : clamp((local - TRAVEL) / (1 - TRAVEL));
    cam.style.transform = `translate3d(${px.toFixed(2)}px,${py.toFixed(2)}px,0) scale(${(1.03 + drift * 0.02).toFixed(4)})`;
    cues.forEach((el, k) => {
      // el texto `k` pertenece al final del tramo `k`: entra al llegar y se va al arrancar el siguiente
      const enter = k ? clamp((p - (k - 1 + TRAVEL * 0.72)) / 0.16) : 1,
        leave = k === cues.length - 1 ? 0 : clamp((p - k - 0.02) / 0.16);
      const on = enter * (1 - leave);
      el.style.opacity = on.toFixed(3);
      el.style.visibility = on > 0.01 ? 'visible' : 'hidden';
      el.style.setProperty('--in', (1 - enter).toFixed(3));
      el.style.setProperty('--out', leave.toFixed(3));
    });
    rail.style.transform = `scaleY(${scroll.toFixed(4)})`;
  }

  function sections() {
    const near = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return r.top < innerHeight && r.bottom > 0;
    };
    if (near(word$)) {
      const t = calm ? spans.length : (through(word$) / 0.82) * spans.length;
      spans.forEach((s, i) => {
        s.style.opacity = (0.14 + 0.86 * clamp(t - i)).toFixed(3);
      });
    }
    if (near(names$) && !calm) {
      const r = names$.getBoundingClientRect(),
        t = clamp((innerHeight - r.top) / (innerHeight + r.height));
      lines.forEach((p, i) => {
        const way = p.scrollWidth - innerWidth;
        p.style.transform = `translate3d(${(-way * (i % 2 ? 1 - t : t)).toFixed(1)}px,0,0)`;
      });
    }
    if (near(visor$)) {
      const t = through(visor$),
        open = calm ? 1 : smooth(clamp((t - 0.08) / 0.62));
      pic.style.clipPath = open >= 1 ? 'none' : visor(open);
      pic.style.transform = `scale(${mix(1.6, 1.14, open).toFixed(4)})`;
      glow.classList.toggle('on', open < 0.35);
      visorText.style.opacity = clamp((t - 0.7) / 0.12).toFixed(3);
    }
    orbit();
    if (near(land$)) landing();
    if (near(maps$)) deck();
    if (near(screen$) && !calm) {
      const lift = smooth(clamp((innerHeight - screen$.getBoundingClientRect().top) / (innerHeight * 0.75)));
      (screen$.firstElementChild as HTMLElement).style.transform =
        lift < 1
          ? `perspective(1400px) rotateX(${((1 - lift) * 24).toFixed(2)}deg) scale(${mix(0.88, 1, lift).toFixed(4)})`
          : '';
    }
    if (near(tour$))
      track.style.transform =
        tall || innerWidth < 900
          ? ''
          : `translate3d(${(-through(tour$) * (track.scrollWidth - innerWidth)).toFixed(1)}px,0,0)`;
    // las capturas giran un poco al cruzar la pantalla, como si la cámara pasara frente a ellas
    if (near(tour$))
      for (const el of slides) {
        const r = el.getBoundingClientRect(),
          off = clamp((r.left + r.width / 2 - innerWidth / 2) / innerWidth, -1, 1);
        (el.firstElementChild as HTMLElement).style.transform =
          calm || tall || innerWidth < 900 ? '' : `perspective(1500px) rotateY(${(off * -20).toFixed(2)}deg)`;
      }
    if (near(end)) {
      const r = end.getBoundingClientRect();
      end.style.transform = calm
        ? ''
        : `translate3d(0,${((r.top + r.height / 2 - innerHeight / 2) * 0.06).toFixed(1)}px,0)`;
    }
  }

  /** un planeta crece hasta llenar la pantalla: dentro están las órbitas y luego la nave. Cada video baja al acercarse y solo corre a la vista */
  function orbit() {
    const r = orbit$.getBoundingClientRect(),
      seen = r.top < innerHeight && r.bottom > 0;
    if (r.top < innerHeight * 2.5 && r.bottom > -innerHeight && !calm)
      for (const v of clips) if (!v.src) v.src = v.dataset.src!;
    const t = through(orbit$),
      open = calm ? 1 : smooth(clamp((t - 0.02) / 0.3)),
      next = calm ? Math.round(t) : smooth(clamp((t - 0.56) / 0.12));
    clips.forEach((v, i) => {
      const on = seen && !calm && (i ? next > 0 : next < 1);
      if (on && v.paused)
        void v.play().catch(() => {
          /* sin permiso para reproducir queda la foto */
        });
      else if (!on && !v.paused) v.pause();
    });
    if (!seen) return;
    const full = Math.hypot(innerWidth, innerHeight) / 2,
      size = mix(Math.min(innerWidth, innerHeight) * 0.3, full + 4, open);
    orb.style.clipPath = open >= 1 ? 'none' : `circle(${size.toFixed(1)}px at 50% 50%)`;
    orb.style.transform = `scale(${mix(1.25, 1, open).toFixed(4)})`;
    ring.style.width = ring.style.height = `${(size * 2 * mix(1.25, 1, open)).toFixed(1)}px`;
    ring.style.opacity = (1 - open).toFixed(3);
    clips[1].style.opacity = next.toFixed(3);
    orbitText.forEach((el, i) => {
      const on = i ? clamp((t - 0.66) / 0.08) : clamp((open - 0.7) / 0.3) * (1 - clamp((t - 0.5) / 0.08));
      el.style.opacity = on.toFixed(3);
      el.style.visibility = on > 0.01 ? 'visible' : 'hidden';
      el.style.setProperty('--rise', (1 - on).toFixed(3));
    });
  }

  /** la compuerta se abre sobre el primer mundo; cada mundo siguiente entra con un corte en diagonal */
  function landing() {
    const t = through(land$),
      open = calm ? 1 : smooth(clamp((t - 0.05) / 0.2));
    doors.forEach((el, i) => {
      el.style.transform = `translate3d(0,${((i ? 1 : -1) * open * 72).toFixed(2)}%,0)`;
      el.style.visibility = open < 1 ? 'visible' : 'hidden';
    });
    const step = clamp((t - 0.36) / 0.56) * (worlds.length - 1);
    // cada mundo se queda quieto la mitad de su tramo para poder leerlo
    const at = Math.floor(step) + (calm ? Math.round(step % 1) : smooth(clamp(((step % 1) - 0.1) / 0.55)));
    worlds.forEach((el, i) => {
      const inside = i ? clamp(at - i + 1) : 1,
        x = mix(130, -30, inside);
      el.style.visibility = inside > 0 && at < i + 1 ? 'visible' : 'hidden';
      el.style.clipPath = inside >= 1 ? 'none' : `polygon(${x + 30}% 0, 100% 0, 100% 100%, ${x}% 100%)`;
      (el.firstElementChild as HTMLElement).style.transform =
        `scale(${(calm ? 1 : i ? mix(1.22, 1.04, inside) : mix(1.3, 1.04, open)).toFixed(4)})`;
      const on = clamp(1 - Math.abs(at - i) * 2.6) * (i ? 1 : clamp((open - 0.75) * 4));
      places[i].style.opacity = on.toFixed(3);
      places[i].style.visibility = on > 0.01 ? 'visible' : 'hidden';
      places[i].style.setProperty('--slide', ((i - at) * 90).toFixed(1));
    });
  }

  /** cada mapa cae sobre el anterior, que se hunde y se oscurece */
  function deck() {
    const step = clamp(through(maps$) / 0.94) * (cards.length - 1),
      at = calm ? Math.round(step) : Math.floor(step) + smooth(clamp(((step % 1) - 0.15) / 0.7));
    cards.forEach((el, i) => {
      const enter = clamp(at - i + 1),
        under = Math.max(0, at - i);
      el.style.visibility = enter > 0 && under < 4 ? 'visible' : 'hidden';
      el.style.transform =
        enter < 1
          ? `translate3d(0,${((1 - enter) * 115).toFixed(2)}%,0) rotate(${((1 - enter) * 5).toFixed(2)}deg)`
          : `translate3d(0,${(under * -4.5).toFixed(2)}%,0) scale(${(1 - under * 0.055).toFixed(4)})`;
      el.style.setProperty('--dim', Math.min(0.8, under * 0.42).toFixed(3));
    });
    fields.forEach((el, i) => el.classList.toggle('on', i === Math.round(at)));
  }

  function tick(now: number) {
    raf = 0;
    const goal = through(film$);
    // la cámara alcanza al scroll con un poco de inercia
    scroll = calm || Math.abs(goal - scroll) < 0.0002 ? goal : scroll + (goal - scroll) * 0.16;
    if (intro < 1 && canvas.dataset.on) {
      introAt ||= now;
      intro = goal > 0.01 ? 1 : clamp((now - introAt) / INTRO_MS);
    }
    px += (tx - px) * 0.08;
    py += (ty - py) * 0.08;
    journey();
    sections();
    if (scroll !== goal || (intro < 1 && canvas.dataset.on) || Math.abs(tx - px) + Math.abs(ty - py) > 0.1) ask();
  }

  const go = async (button: HTMLButtonElement, faction?: FactionId) => {
    if (d.classList.contains('leaving')) return;
    d.classList.add('leaving');
    if (faction) {
      faction = walletSide() ?? faction;
      await import('../world/intro').then(
        m => m.playIntro(faction!),
        () => {
          /* sin la presentación se entra igual */
        },
      );
      const w = loadWorld();
      chooseFaction(w, faction);
      saveWorld(w);
      // con bando elegido se entra directo al universo, sin pasar por el menú
      try {
        sessionStorage.setItem('stellar-conquer.return', '1');
      } catch {
        /* sin almacenamiento: abre el menú */
      }
    }
    const gate = document.createElement('div');
    gate.className = 'lp-gate';
    gate.setAttribute('role', 'status');
    gate.innerHTML = `<i class="lp-logo"></i><strong>${tr('Preparando la flota')}</strong>`;
    document.body.appendChild(gate);
    try {
      await Promise.all([play(), new Promise(ok => setTimeout(ok, 500))]);
      live = false;
      cancelAnimationFrame(raf);
      film?.destroy();
      clips.forEach(v => v.pause());
      watch.disconnect();
      removeEventListener('scroll', ask);
      removeEventListener('pointermove', aim);
      document.documentElement.classList.remove('lp-on');
      scrollTo(0, 0);
      d.remove();
      gate.classList.add('off');
      setTimeout(() => gate.remove(), 600);
    } catch (e) {
      console.error('No se pudo abrir el juego:', e);
      d.classList.remove('leaving');
      gate.remove();
      button.textContent = tr('No cargó. Reintentar');
    }
  };
  d.querySelectorAll<HTMLButtonElement>('[data-play]').forEach(b => b.addEventListener('click', () => void go(b)));
  d.querySelectorAll<HTMLButtonElement>('[data-side]').forEach(b =>
    b.addEventListener('click', () => void go(b, b.dataset.side as FactionId)),
  );
  let bet = 25,
    rival = 100;
  const slip = () => {
    const against = (bet * rival) / 100,
      n = (x: number) => `${x.toLocaleString(LOCALE, { maximumFractionDigits: 2 })} XLM`;
    $('#lp-win').textContent = n(payout({ stake: bet, backed: 0, against }, { win: bet, lose: 0 }, true));
    $('#lp-lose').textContent = against ? tr('pierdes {0}', n(bet)) : tr('recuperas {0}', n(bet));
    d.querySelectorAll<HTMLElement>('[data-bet]').forEach(b =>
      b.setAttribute('aria-pressed', String(Number(b.dataset.bet) === bet)),
    );
    d.querySelectorAll<HTMLElement>('[data-rival]').forEach(b => {
      const r = Number(b.dataset.rival);
      b.setAttribute('aria-pressed', String(r === rival));
      if (r) b.textContent = n((bet * r) / 100);
    });
  };
  d.querySelectorAll<HTMLElement>('[data-bet]').forEach(b =>
    b.addEventListener('click', () => {
      bet = Number(b.dataset.bet);
      slip();
    }),
  );
  d.querySelectorAll<HTMLElement>('[data-rival]').forEach(b =>
    b.addEventListener('click', () => {
      rival = Number(b.dataset.rival);
      slip();
    }),
  );
  slip();
  $('.lp-brand').addEventListener('click', e => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  });

  const aim = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || calm || film$.getBoundingClientRect().bottom < 0) return;
    tx = (0.5 - e.clientX / innerWidth) * 18;
    ty = (0.5 - e.clientY / innerHeight) * 10;
    ask();
  };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('pointermove', aim, { passive: true });
  const watch = new ResizeObserver(size);
  watch.observe(canvas);
  size();
}
