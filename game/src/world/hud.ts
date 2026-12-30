// Interfaz del Universo Stellar: wallet, panel del nodo cercano (descubrimiento, DEX, mercado, puerto
// comercial y Frontera), inventario con la carga de partida y registro de operaciones.
import { esc } from '../ui/esc';
import { COMMANDERS, Guide, guideDone, resetGuides } from '../ui/guide';
import { universeTour } from './tour';
import { langButton, LOCALE, tr, wireLang } from '../i18n';
import { soundButton, soundSwitches } from '../ui/audio';
import { canPlayOnChain, loadWallet, short } from '../chain/session';
import type { Funds } from '../chain/dex';
import type { Coin } from '../chain/duel';
import { bridgePanel } from './bridgePanel';
import { playIntro } from './intro';
import { amounts, coin, coinsPanel, dexBox, newSwap, type CoinsTab, type DexOptions } from './coinsPanel';
import { duelPanel } from './duelPanel';
import { marketPanel } from './marketPanel';
import {
  leaveTour,
  nextStop,
  onRoute,
  routePanel,
  seeStop,
  startTour,
  TOUR_LENGTH,
  tourDone,
  tourPanel,
  tourSeen,
  type TourStop,
} from './route';
import { minePanel } from './minePanel';
import { Stick } from '../ui/stick';
import type { Seat } from './helm';
import './dock.css';
import './missions.css';
import {
  answer,
  choices,
  collect,
  current,
  MISSIONS,
  PRIZE,
  progress,
  stopAt,
  stopDone,
  WORLD_PATH,
  wonIn,
  type Chapter,
  type Mission,
} from './missions';
import { profilePanel, type ProfileTab } from './profilePanel';
import { gem, kindOf, RESOURCES } from './resources';
import { payout } from './payout';
import { blendPanel } from './blendPanel';
import { walletPanel } from './walletPanel';
import { notice } from '../ui/notice';
import { biomeOf } from './planets';
import deployment from '../chain/deployment.testnet.json';
import type { ChainPlanet } from '../chain/galaxy';
import {
  CATALOG_SLUGS,
  catalogEntry,
  chooseFaction,
  factionOf,
  FACTIONS,
  ownerOf,
  SIEGE_STAR,
  type Control,
  type FactionId,
  type SiegeLevel,
} from './factions';
import {
  ASSETS,
  ASSET_INFO,
  GAME_ASSETS,
  ITEMS,
  MAX_LOADOUT,
  RECIPES,
  ROYALTY,
  addToLoadout,
  buyFromShop,
  buyListing,
  cancelListing,
  craft,
  discover,
  equipSkin,
  fmt,
  fulfillOrder,
  shortfall,
  itemDef,
  listItem,
  premium,
  removeFromLoadout,
  round,
  sellerName,
  sourceAndFulfill,
  sourceOrder,
  stationName,
  visitProject,
  type Asset,
  type ItemCategory,
  type Order,
  type Result,
  type Sector,
  type WorldState,
  LOOT_LMN,
  WAR_POINTS,
} from './economy';
import './hud.css';
import './sheet.css';
import { buyShip, flyShip, shipDef } from './shipyard';
import { GALAXIES, NODES, DISCOVERABLE, galaxyOf, nodeSlug, type Galaxy, type WorldNode } from './ecosystem';
import { surfaceOf, WORLDS } from '../surface/worlds';
import { emblem, ICON, missionHue, sigil, WORLD_ICON } from './goalIcons';
import {
  STATUS_INFO,
  galaxyForProject,
  galaxyStats,
  projectUrl,
  usd,
  type RavenProject,
  type RavenSnapshot,
  type Star,
} from './atlas';
import { observatoryHtml, wireObservatory } from './observatory';
import { searchTargets, type SearchTarget } from './search';

/** foto de cada mundo, tomada en el juego */
const WORLD_SHOTS = import.meta.glob<string>('../surface/shots/*.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});

const KIND_ES: Record<SearchTarget['kind'], string> = {
  galaxy: tr('Galaxia'),
  node: tr('Nodo'),
  project: tr('Proyecto'),
  partner: tr('Socio'),
  gate: tr('Portal'),
};

const TYPE_ES: Record<string, string> = {
  Wallet: tr('Wallet'),
  DEX: 'DEX',
  Lending: tr('Préstamos'),
  Bridge: tr('Puente'),
  Infrastructure: tr('Infraestructura'),
  Payments: tr('Pagos'),
  Anchor: tr('Ancla'),
  SDK: 'SDK',
  Indexer: tr('Indexador'),
  Explorer: tr('Explorador'),
  Analytics: tr('Analítica'),
  AI: tr('IA'),
  Gaming: tr('Juegos'),
  Education: tr('Educación'),
  Security: tr('Seguridad'),
  NFT: 'NFT',
  RWA: tr('Activos reales'),
  Stablecoin: tr('Stablecoin'),
  'Social Impact': tr('Impacto social'),
  RPC: 'RPC',
  Faucet: tr('Faucet'),
  'Card Issuing': tr('Tarjetas'),
  Exchange: tr('Exchange'),
  Oracle: tr('Oráculo'),
  Yield: tr('Rendimiento'),
  Derivatives: tr('Derivados'),
};
const PARTNER_ES: Record<string, string> = {
  anchor: tr('Ancla'),
  'on-off-ramp': tr('Rampa de entrada y salida'),
  infrastructure: tr('Infraestructura'),
  tooling: tr('Herramientas'),
  protocol: tr('Protocolo'),
  wallet: tr('Wallet'),
  'audit-firm': tr('Firma de auditoría'),
  legal: tr('Legal'),
  agency: tr('Agencia'),
  'asset-issuer': tr('Emisor de activos'),
  other: tr('Otros'),
};

const KIND_LABEL: Record<WorldNode['kind'], string> = {
  info: tr('Nodo'),
  dex: tr('Exchange'),
  market: tr('Mercado'),
  trade: tr('Puerto'),
  frontier: tr('Sector'),
  atlas: tr('Datos'),
};
const day = (iso: string) =>
  new Date(iso).toLocaleDateString(LOCALE, { day: '2-digit', month: 'short', year: 'numeric' });
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/** cabecera de ficha: ruta galaxia / tipo, título y una línea de acento del color de la galaxia */
function cardHead(g: Galaxy, title: string, kind: string, code?: string): string {
  return `<header class="u-ph" style="--g:${g.color}"><div class="u-crumb">${sigil(g.id, g.color)}${esc(g.name)}<span>${esc(kind)}</span>${code ? `<em>${esc(code)}</em>` : ''}</div><h2>${esc(title)}</h2></header>`;
}

/** hoja de datos: etiqueta a la izquierda, valor monoespaciado a la derecha */
function spec(rows: [string, string, string?][]): string {
  return `<dl class="u-spec">${rows.map(([k, v, cls]) => `<div><dt>${esc(k)}</dt><dd${cls ? ` class="${cls}"` : ''}>${v}</dd></div>`).join('')}</dl>`;
}

interface Source {
  label: string;
  url?: string | null;
  note?: string;
  state?: 'ok' | 'down' | 'ref';
}
/** lista de fuentes con su estado: la web oficial primero, el directorio al final */
function sources(list: Source[], foot?: string): string {
  const rows = list
    .filter(x => x.url)
    .map(x =>
      x.state === 'down'
        ? `<div class="u-srcl down" title="${tr('La web no respondió al comprobarla')}"><span>${esc(x.label)}</span><small>${esc(x.note ?? tr('sin respuesta'))}</small></div>`
        : `<a class="u-srcl ${x.state ?? 'ref'}" href="${esc(x.url!)}" target="_blank" rel="noopener"><span>${esc(x.label)}</span><small>${esc(x.note ?? host(x.url!))}</small><b>↗</b></a>`,
    );
  if (!rows.length) return '';
  return `<section class="u-src"><h5>${tr('Fuentes')}</h5>${rows.join('')}${foot ? `<p>${foot}</p>` : ''}</section>`;
}

const DIFF_LABEL = { facil: tr('Fácil'), normal: tr('Normal'), dificil: tr('Difícil') } as const;

export interface WorldHudEvents {
  onChange(): void;
  onLaunch(sector: Sector): void;
  /** pone rumbo al planeta ajeno más cercano */
  /** suelta los exploradores; devuelve cuántos salieron */
  onScouts(): number;
  onNextTarget(): void;
  /** señala en el mapa las paradas de una misión (índices de proyecto) */
  onMarks(stops: number[], color: string): void;
  /** pone rumbo al planeta ajeno más fácil de una galaxia; false si no queda ninguno */
  onHunt(galaxy: string): boolean;
  /** el proyecto al que llevaría `onNextTarget` */
  targetSlug(): string | null;
  /** acerca o aleja la cámara; 0 vuelve a la vista normal */
  onZoom(f: number): void;
  /** elige la vista; si ya es la que hay, la vuelve a centrar */
  onSeat(s: Seat): void;
  /** repite la lección de vuelo desde el principio */
  onLesson(): void;
  /** quién controla un proyecto y cuánto se defiende (null si no es un proyecto) */
  /** pone rumbo a la Frontera, donde se juega la guerra total */
  onWar(): void;
  /** cruza el portal donde está la nave hacia otra galaxia */
  onJump(galaxy: string): void;
  /** el Observatorio como planeta: el proyecto Raven */
  home(): Star | null;
  /** la estrella de un proyecto por su número en el atlas */
  star(i: number): Star | null;
  siege(s: Star): { slug: string; owner: FactionId | null; level: SiegeLevel } | null;
  control(galaxy?: string): Control;
  onConquer(s: Star, practice: boolean, stake?: number, coin?: Coin): void;
  /** la wallet cambió: puede venir con bando propio */
  onWallet(): void;
  /** baja a pie al mundo de un nodo */
  onLand(node: string): void;
  setFrozen(f: boolean): void;
  onFlyToStar(kind: Star['kind'], index: number): void;
  /** índice del buscador (lo aporta el Universo, que conoce las posiciones) */
  searchTargets(): SearchTarget[];
  onNavigate(t: SearchTarget): void;
  /** palanca táctil, de -1 a 1 en cada eje */
  onSteer(x: number, y: number, held: boolean): void;
  onSheet(open: boolean): void;
}

const DEFENSE: Record<SiegeLevel, string> = { facil: tr('baja'), normal: tr('media'), dificil: tr('alta') };
const ITEM_KIND: Record<ItemCategory, string> = { skin: tr('casco'), squadron: tr('escuadra'), blueprint: tr('plano') };
const COIN = Object.fromEntries(ASSETS.map(a => [a, ASSET_INFO[a].color]));

/** el mercado de planetas solo aparece si su contrato está desplegado */
const MARKET = !!(deployment.contracts as Record<string, string>).market;

/** se juega con el dedo; la misma condición que en hud.css */
const TOUCH = '(max-width: 760px), (pointer: coarse)';
const CHEVRON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 8l4-4 4 4"/></svg>',
  MORE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
const SEAT_LIST: [Seat, string, string][] = [
  ['chase', tr('Nave'), tr('Detrás de la nave')],
  ['cabin', tr('Cabina'), tr('Dentro de la cabina')],
  ['map', tr('Mapa'), tr('Todo el espacio en 3D: arrastra para girarlo')],
];
const SEAT_ICON: Record<Seat, string> = {
  chase: '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 3l3 9 6 5-6-1-3 3-3-3-6 1 6-5z"/></svg>',
  cabin: '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M3 17L6 5h12l3 12zM3 17h18M12 5v7M9 12h6"/></svg>',
  map: '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v13l-6 2-6-2-6 2zM9 4v13M15 6v13"/></svg>',
};
/** opción de un menú de la barra: qué es y para qué sirve */
const item = (id: string, icon: string, name: string, why: string, key = '') =>
  `<button class="dk-item" id="${id}">${icon}<span><b>${name}</b><small>${why}</small></span>${key ? `<kbd>${key}</kbd>` : ''}</button>`;

/** las descripciones largas llegan cortadas a media frase: quita solo la palabra suelta del final, nunca lo que da la respuesta */
const whole = (text: string) => text.replace(/\s*[—–,;:]\s*[^\s.]{0,12}\s*(…|\.\.\.)$/, '.');

/** el recorrido en la portada de opciones: cuánto falta, o que ya se hizo */
function tourText(): string {
  const n = tourDone().length;
  return n === 0
    ? tr('Lo mejor del juego en cinco paradas, sin wallet.')
    : n < TOUR_LENGTH
      ? tr('Llevas {0} de {1} paradas. Sigue donde ibas.', n, TOUR_LENGTH)
      : tr('Completado. Puedes repetirlo cuando quieras.');
}

export class WorldHud {
  private root = document.createElement('div');
  private panel: HTMLDivElement;
  private toasts: HTMLDivElement;
  private node: WorldNode | null = null;
  private star: Star | null = null;
  private tab = '';
  private lastTop = '';
  private lastCoins = '';

  constructor(
    host: HTMLElement,
    private w: WorldState,
    private ev: WorldHudEvents,
    private atlas: RavenSnapshot | null = null,
  ) {
    this.root.className = 'u-hud';
    this.root.innerHTML = `
      <div class="topbar u-top">
        <button class="brand" id="u-home" title="${tr('¿Qué quieres hacer?')}"><span class="logo"></span>Stellar Conquer</button>
        <button class="ut-cell ut-wal" id="u-wal"></button>
        <button class="ut-cell ut-coins" id="u-coins" title="${tr('Tus monedas: para qué sirven y qué fabricar con ellas')}"></button>
        <div class="ut-stats" id="u-progress"></div>
        <a class="ut-cell" id="u-net" href="https://stellar.expert/explorer/testnet/contract/${deployment.contracts.galaxy}" target="_blank" rel="noopener" title="${tr('Quién controla cada planeta vive en este contrato de Stellar (red de pruebas). El mercado de ítems y la Guerra total siguen siendo una simulación en tu navegador.')}"><b>…</b><small>${tr('Conectando con Stellar…')}</small></a>
        <button class="u-btn" id="u-obs">${tr('Observatorio')} <span>Raven</span> <kbd>O</kbd></button>
        <button class="u-btn" id="u-rank">${tr('Clasificación')}</button>
        <button class="u-btn" id="u-me">${tr('Perfil')} <kbd>P</kbd></button>
        <button class="u-btn" id="u-inv">${tr('Inventario')} <kbd>I</kbd></button>
        <button class="u-btn" id="u-help">${tr('Ayuda')} <kbd>H</kbd></button>
        ${soundButton('u-btn')}
      </div>
      <div class="u-search" id="u-search">
        <label><i class="u-search-ic"></i><input id="u-q" type="search" placeholder="${tr('Buscar proyecto, galaxia o nodo')}" autocomplete="off" spellcheck="false" aria-label="${tr('Buscar en el universo')}"><kbd>/</kbd></label>
        <div class="u-results" id="u-results" role="listbox"></div>
      </div>
      <div class="u-route" id="u-route"></div>
      <div class="u-galaxy" id="u-galaxy"></div>
      <section class="u-mission" id="u-mission" aria-live="polite"></section>
      <section class="u-scouts" id="u-scouts" aria-live="polite"></section>
      <div class="u-panel" id="u-panel"></div>
      <div class="u-mini" id="u-mini"></div>
      <div class="dock" role="toolbar" aria-label="${tr('Qué hacer')}"><button class="u-peek" id="u-peek"></button><button id="u-next">${ICON.target}<span><b>${tr('Siguiente objetivo')}</b><small id="u-goal">${tr('Vuela a un planeta para conquistar')}</small></span></button>
        <div class="dk-more" id="u-more">
          <div class="dk-set"><button class="dk dk-open" aria-expanded="false" aria-haspopup="true">${ICON.world}<span>${tr('Explorar')}</span>${CHEVRON}</button><div class="dk-pop">
            ${item('u-missions', ICON.flag, tr('Misiones'), tr('Explora los mundos, conquista galaxias y gana la guerra'), 'J')}${item('u-ships', ICON.ship, tr('Astillero'), tr('Compra naves nuevas con lo que ganas'), 'N')}${item('u-worlds', ICON.world, tr('Aterrizar'), tr('Baja a un mundo y camina por él'))}</div></div>
          <div class="dk-set"><button class="dk dk-open" aria-expanded="false" aria-haspopup="true">${ICON.war}<span>${tr('Jugar')}</span>${CHEVRON}</button><div class="dk-pop">
            ${item('u-war', ICON.war, tr('Guerra total'), tr('Partida larga: base, ejército y Núcleo rival'))}${item('u-market', ICON.market, tr('Pronósticos'), tr('Acierta quién gana un planeta o una batalla'))}</div></div>
          <button class="dk" id="u-mine" title="${tr('Recoge lo que producen los planetas que conquistaste')}">${ICON.mine}<span>${tr('Mis planetas')}</span></button>
          <div class="dk-only">${(
            [
              ['u-rank', tr('Clasificación')],
              ['u-obs', tr('Observatorio')],
              ['u-inv', tr('Inventario')],
              ['u-me', tr('Perfil')],
              ['u-help', tr('Ayuda')],
            ] as const
          )
            .map(([id, text]) => `<button data-go="${id}">${text}</button>`)
            .join('')}</div>
        </div>
        <button class="dk" id="u-dex" title="${tr('Cambia XLM, USDC y las monedas del juego')}"><span class="dk-coins">${coin('XLM', 25)}${coin('STAR', 25)}</span><span>${tr('Cambiar')}</span></button><button class="dk" id="u-menu" aria-expanded="false">${MORE}<span>${tr('Más')}</span></button></div>
      <div class="seats" role="group" aria-label="${tr('Vista')}">${SEAT_LIST.map(([id, name, tip]) => `<button data-seat="${id}" title="${tip}" aria-pressed="false">${SEAT_ICON[id]}<span>${name}</span></button>`).join('')}<button class="st-near" data-zoom="0.7" title="${tr('Acercar')}" aria-label="${tr('Acercar')}">+</button><button class="st-near" data-zoom="1.43" title="${tr('Alejar')}" aria-label="${tr('Alejar')}">−</button></div>
      <div class="u-legend" id="u-legend"></div>
      <div class="toasts"></div>
      <div class="u-modal" id="u-modal"></div>`;
    host.appendChild(this.root);
    this.panel = this.$('#u-panel') as HTMLDivElement;
    this.toasts = this.$('.toasts') as HTMLDivElement;
    this.$('#u-home').addEventListener('click', () => {
      this.closeModal();
      this.openStart();
    });
    this.$('#u-inv').addEventListener('click', () => this.toggleInventory());
    this.$('#u-me').addEventListener('click', () => this.openProfile());
    this.$('#u-rank').addEventListener('click', () => this.openProfile('tabla'));
    this.$('#u-obs').addEventListener('click', () => this.toggleObservatory());
    if (atlas) {
      this.$('#u-legend').innerHTML =
        `<b>${tr('Cada planeta es un proyecto. El halo dice quién lo controla')}</b>${FACTIONS.map(f => `<span><i style="background:${f.color}"></i>${f.name}</span>`).join('')}<span><i style="background:#5d6275"></i>${tr('libre')}</span><span><i class="ring"></i>${tr('con auditoría')}</span><span><i class="dia"></i>${tr('socio')}</span><span class="u-legend-size">${tr('más grande = más financiación')}</span>`;
    } else this.$('#u-obs').style.display = 'none';
    this.$('#u-help').addEventListener('click', () => this.toggleHelp());
    this.$('#u-wal').addEventListener('click', () => this.openWallet());
    this.$('#u-coins').addEventListener('click', () => this.toggleCoins());
    this.$('#u-dex').addEventListener('click', () => this.toggleDex());
    this.$('#u-mine').addEventListener('click', () => this.openMine());
    this.$('#u-missions').addEventListener('click', () => this.openMissions());
    this.$('#u-ships').addEventListener('click', () => this.openShips());
    this.$('#u-worlds').addEventListener('click', () => this.openWorlds());
    this.$('#u-market').addEventListener('click', () => {
      if (MARKET) this.openMarket();
      else this.openDuels();
    });
    this.showWallet();
    void this.readFunds();
    this.$('#u-war').addEventListener('click', () => this.ev.onWar());
    this.$('#u-next').addEventListener('click', () => this.goNext());
    this.$('#u-menu').addEventListener('click', () => this.showMore(!this.root.classList.contains('more')));
    this.$('#u-more').addEventListener('click', e => {
      if (!(e.target as HTMLElement).closest('.dk-open')) this.showMore(false);
    });
    this.root
      .querySelectorAll<HTMLElement>('[data-go]')
      .forEach(b => b.addEventListener('click', () => this.$(`#${b.dataset.go}`).click()));
    this.$('#u-peek').addEventListener('click', () => this.showMini(true));
    this.wireMini();
    new Stick(this.root, tr('Palanca para mover la nave'), (x, y, held) => {
      if (held) this.showMore(false);
      this.steering = held;
      this.root.classList.toggle('flying', held);
      if (!held) this.liftStick();
      this.ev.onSteer(x, y, held);
    });
    this.root.querySelectorAll<HTMLElement>('.seats [data-seat]').forEach(b =>
      b.addEventListener('click', () => {
        b.blur();
        // en el teléfono solo se ve la vista de ahora: tocarla enseña las otras
        const box = b.parentElement!;
        box.classList.toggle('open', !box.classList.contains('open') && b.getAttribute('aria-pressed') === 'true');
        this.ev.onSeat(b.dataset.seat as Seat);
      }),
    );
    this.$('#u-galaxy').addEventListener('click', () => this.$('#u-galaxy').classList.toggle('open'));
    const sets = [...this.root.querySelectorAll<HTMLElement>('.dk-open')],
      fold = (but?: HTMLElement) =>
        sets.forEach(x => {
          if (x !== but) x.setAttribute('aria-expanded', 'false');
        });
    for (const x of sets)
      x.addEventListener('click', () => {
        fold(x);
        x.setAttribute('aria-expanded', String(x.getAttribute('aria-expanded') !== 'true'));
      });
    // elegir algo, tocar fuera o Escape cierran el menú
    this.root.querySelectorAll('.dk-item').forEach(x => x.addEventListener('click', () => fold()));
    this.outside = e => {
      if (!(e.target as HTMLElement).closest?.('.dk-set')) fold();
      if (!(e.target as HTMLElement).closest?.('.dock')) this.showMore(false);
    };
    window.addEventListener('pointerdown', this.outside);
    this.foldMenus = fold;
    this.root
      .querySelectorAll<HTMLElement>('[data-zoom]')
      .forEach(b => b.addEventListener('click', () => this.ev.onZoom(Number(b.dataset.zoom))));
    this.wireSearch();
    this.keyHandler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === 'Escape') {
        this.foldMenus();
        this.showMore(false);
        this.closeModal();
        return;
      }
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === '/' || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        (this.$('#u-q') as HTMLInputElement).focus();
        return;
      }
      if (e.key === 'i' || e.key === 'I') this.toggleInventory();
      if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey) this.toggleCoins();
      if ((e.key === 'j' || e.key === 'J') && !e.metaKey && !e.ctrlKey) {
        if (this.$('#u-modal').classList.contains('on')) this.closeModal();
        else this.openMissions();
      }
      if ((e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey) {
        if (this.$('#u-modal').classList.contains('on')) this.closeModal();
        else this.openShips();
      }
      if ((e.key === 'x' || e.key === 'X') && !e.metaKey && !e.ctrlKey) this.toggleDex();
      if ((e.key === 'p' || e.key === 'P') && !e.metaKey && !e.ctrlKey) {
        if (this.$('#u-modal').classList.contains('on')) this.closeModal();
        else this.openProfile();
      }
      if (e.key === 'h' || e.key === 'H') this.toggleHelp();
      if (e.key === 'o' || e.key === 'O') this.toggleObservatory();
      if ((e.key === 'e' || e.key === 'E') && !e.metaKey && !e.ctrlKey) this.sendScouts();
    };
    window.addEventListener('keydown', this.keyHandler);
    this.panel.addEventListener('pointerdown', e => e.stopPropagation());
    this.update();
    // al volver de la batalla que cierra una misión, primero la celebración
    if (this.settleMissions()) return;
    if (atlas && !w.faction) this.chooseSide();
    else if (atlas && tourSeen()) this.openTour();
    else if (MARKET && onRoute()) this.openRoute();
    else if (!guideDone('universe')) this.openStart();
    else if (!w.discovered.length && !w.log.length) this.toggleHelp();
  }
  private keyHandler: (e: KeyboardEvent) => void;

  /** la ficha solo se abre si se pide: al llegar a un sitio sale una tarjeta pequeña, para no tapar lo que se vino a ver */
  private showSheet(open: boolean) {
    if (open) this.showMini(false);
    this.root.classList.toggle('sheet', open);
    if (open) this.fitSheet();
    this.ev.onSheet(open);
  }
  /** una ficha corta no ocupa más de lo que necesita */
  private fitSheet() {
    const body = this.panel.querySelector<HTMLElement>('.u-body');
    if (body?.offsetHeight)
      this.root.style.setProperty('--fit', `${Math.max(170, body.offsetTop + body.offsetHeight + 24)}px`);
  }

  /** altura de la hoja en computadora; recogida vuelve a ser la tarjeta pequeña */
  private setSheet(size: 'low' | 'mid' | 'tall') {
    this.root.classList.toggle('tall', size === 'tall');
    if (size === 'low') {
      this.showSheet(false);
      this.showMini(true);
    }
    if (size !== 'tall') this.panel.scrollTop = 0;
    else
      this.root.style.setProperty(
        '--tall',
        `${(this.panel.querySelector<HTMLElement>('.u-body')?.offsetHeight ?? 560) + 110}px`,
      );
  }
  /** el tirador: sigue al ratón y al soltar se queda en la altura más cercana; un clic la agranda o la devuelve */
  private grip(el: HTMLElement) {
    el.addEventListener('pointerdown', e => {
      if ((e.target as HTMLElement).closest('button')) return;
      const y0 = e.clientY,
        h0 = this.panel.offsetHeight,
        was = this.root.classList.contains('tall') ? 2 : 1;
      let dy = 0;
      el.setPointerCapture(e.pointerId);
      this.panel.classList.add('drag');
      const move = (m: PointerEvent) => {
        dy = y0 - m.clientY;
        this.panel.style.height = `${Math.max(78, Math.min(innerHeight - 190, h0 + dy))}px`;
      };
      const end = () => {
        el.removeEventListener('pointermove', move);
        this.panel.classList.remove('drag');
        this.panel.style.height = '';
        const to =
          Math.abs(dy) < 6
            ? was === 1
              ? 2
              : 1
            : Math.max(0, Math.min(2, was + Math.sign(dy) * (Math.abs(dy) > 300 ? 2 : 1)));
        this.setSheet((['low', 'mid', 'tall'] as const)[to]);
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', end, { once: true });
      el.addEventListener('pointercancel', end, { once: true });
    });
  }

  // ---------- tarjeta pequeña: sale sola al llegar; de ahí a la ficha entera o, en el teléfono, a la barra ----------
  private steering = false;
  private place = '';
  private arrival = 0;
  private showMini(open: boolean) {
    this.root.classList.toggle('mini', open);
    this.liftStick();
  }
  /** la palanca sube para dejar sitio, pero nunca se mueve con el dedo encima */
  private liftStick() {
    if (!this.steering) this.root.classList.toggle('lift', this.root.classList.contains('mini'));
  }
  /** al cambiar de sitio se guarda la tarjeta anterior; la nueva espera a que sueltes la palanca, para no saltar con cada planeta que pasas */
  private arrive(place: string) {
    if (place === this.place) return;
    this.place = place;
    clearTimeout(this.arrival);
    this.showSheet(false);
    this.showMini(false);
    this.setSheet('mid');
    if (!place) return;
    const show = () => {
      if (this.steering) this.arrival = window.setTimeout(show, 400);
      else if (!this.root.classList.contains('sheet')) this.showMini(true);
    };
    this.arrival = window.setTimeout(show, 450);
  }
  private wireMini() {
    const el = this.$('#u-mini');
    let from: number | null = null,
      swiped = false;
    el.addEventListener('pointerdown', e => {
      from = e.clientY;
      swiped = false;
    });
    el.addEventListener('pointerup', e => {
      const dy = from === null ? 0 : e.clientY - from;
      from = null;
      if (Math.abs(dy) < 28) return;
      swiped = true;
      if (dy > 0) this.showMini(false);
      else this.showSheet(true);
    });
    el.addEventListener('pointercancel', () => {
      from = null;
    });
    el.addEventListener('click', e => {
      if (swiped) {
        swiped = false;
        return;
      }
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.hasAttribute('data-hide')) {
        this.showMini(false);
        return;
      }
      // el botón principal es el mismo de la ficha
      const act = b.dataset.act && this.panel.querySelector<HTMLElement>(b.dataset.act);
      if (act) act.click();
      else this.showSheet(true);
    });
  }
  private outside: (e: PointerEvent) => void = () => {};
  private foldMenus: () => void = () => {};
  setSeat(seat: Seat) {
    this.root.dataset.seat = seat;
    this.root
      .querySelectorAll<HTMLElement>('.seats [data-seat]')
      .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.seat === seat)));
  }
  private showMore(open: boolean) {
    this.root.classList.toggle('more', open);
    this.$('#u-menu').setAttribute('aria-expanded', String(open));
  }
  /** `action`: lo más útil que se puede hacer ahí; `act`, el botón de la ficha que lo hace. Sin ellos, solo se abre la ficha */
  private peek(name: string, detail: string, action = '', act = '') {
    const open = tr('Abrir ficha');
    this.$('#u-mini').innerHTML =
      `<button class="mi-text" aria-label="${open}"><b>${esc(name)}</b><small>${esc(detail)}</small></button><button class="mi-x" data-hide aria-label="${tr('Cerrar ficha')}">×</button>
      ${act ? `<button class="u-cta" data-act="${act}">${action}</button><button class="u-btn">${open}</button>` : `<button class="u-cta mi-all">${action || open}</button>`}`;
    this.$('#u-peek').innerHTML =
      `<span><b>${esc(name)}</b><small>${esc(detail)}</small></span><em>${action || tr('Abrir')}</em>`;
  }
  /** lo que el tutorial señala; si en el teléfono está recogido, el botón que lo abre */
  private pointAt(q: string): Element | null {
    const el = this.root.querySelector(q);
    if (!el || el.getClientRects().length) return el;
    // la tarjeta pequeña hace de ficha, y su botón, del que hay dentro
    if (this.root.classList.contains('mini') && el.closest('#u-panel'))
      return (
        this.root.querySelector(q === '#u-siege' ? '#u-mini [data-act="#u-siege"]' : '#u-mini') ?? this.$('#u-mini')
      );
    const open = el.closest('.dk-set')?.querySelector('.dk-open');
    if (open?.getClientRects().length) return open;
    return el.closest('#u-panel') ? this.$('#u-peek') : el.closest('#u-more') ? this.$('#u-menu') : el;
  }

  private guide: Guide | null = null;
  /** el comandante del bando enseña a explorar; sin datos de proyectos no hay nada que enseñar */
  private startGuide() {
    const side = factionOf(this.w.faction);
    if (!this.atlas || !side) return;
    this.guide?.destroy();
    this.guide = new Guide(
      this.root.parentElement!,
      'universe',
      side.id,
      universeTour(
        COMMANDERS[side.id].name,
        side.name,
        () => !!(this.star || this.node),
        q => this.pointAt(q),
        matchMedia(TOUCH).matches,
      ),
      true,
    );
  }
  private conquer(s: Star, practice: boolean, stake?: number, coin?: Coin) {
    if (this.guide?.at('siege')) this.guide.advance();
    this.ev.onConquer(s, practice, stake, coin);
  }

  private $(sel: string) {
    return this.root.querySelector(sel)! as HTMLElement;
  }

  toast(msg: string, kind: 'good' | 'bad' | 'info' = 'info') {
    notice(this.toasts, msg, kind, COIN);
  }

  /** lo que hay para gastar: el saldo del juego más lo de la wallet */
  private purse = (a: Asset): number =>
    this.w.wallet[a] + (this.funds?.id === loadWallet()?.id ? (this.funds?.coins[a] ?? 0) : 0);
  private paying = false;
  /** gasta primero lo que está en el juego; lo que falte lo paga la wallet, con la huella */
  private async pay(item: string, cost: Partial<Record<Asset, number>>, done: () => Result): Promise<boolean> {
    const short = shortfall(this.w, cost),
      need = Object.entries(short) as [Asset, number][];
    if (!need.length || need.some(([a]) => this.purse(a) < cost[a]!)) return this.act(done());
    if (this.paying) return false;
    this.paying = true;
    this.toast(
      tr('Confirma con tu huella: {0} salen de tu wallet', need.map(([a, n]) => `${fmt(n)} ${a}`).join(' + ')),
    );
    try {
      await (await import('../chain/rewards')).spend(item, short);
      for (const [a, n] of need) this.w.wallet[a] = round(this.w.wallet[a] + n);
      const ok = this.act(done());
      this.ev.onChange(); // lo pagado no se pierde aunque la oferta ya no estuviera
      void this.readFunds();
      return ok;
    } catch (e) {
      this.toast(e instanceof Error ? e.message : tr('No se pudo completar'), 'bad');
      return false;
    } finally {
      this.paying = false;
    }
  }

  private act(r: Result) {
    this.toast(r.msg, r.ok ? 'good' : 'bad');
    if (r.ok) this.ev.onChange();
    this.renderPanel();
    this.update();
    return r.ok;
  }

  /** barra superior y registro; barato, se llama cada frame */
  update() {
    const side = factionOf(this.w.faction);
    const html = `${side ? `<div class="ut-cell" style="--f:${side.color}"><b>${this.held()}</b><small>${tr('Planetas de {0}', side.name)}</small></div>` : ''}<div class="ut-cell"><b>${this.w.discovered.length}/${DISCOVERABLE.length}</b><small>${tr('Nodos')}</small></div>`;
    if (html !== this.lastTop) this.$('#u-progress').innerHTML = this.lastTop = html;
    // con wallet, sus saldos en Stellar; sin ella, el saldo del juego. Los dos juntos solo salen en «Monedas»
    const real = this.funds && this.funds.id === loadWallet()?.id ? this.funds.coins : null,
      have = real ?? this.w.wallet;
    const coins = `<b>${GAME_ASSETS.map(a => `<span><i style="background:${ASSET_INFO[a].color}"></i>${fmt(have[a])} <em>${a}</em></span>`).join('')}</b><small>${real ? tr('En tu wallet') : tr('Saldo del juego')}</small>`;
    if (coins !== this.lastCoins) this.$('#u-coins').innerHTML = this.lastCoins = coins;
  }

  private tallied: { owners: unknown; key: string; n: number } | null = null;
  /** planetas que controla tu bando; solo se recuenta cuando cambia el mapa */
  private held(): number {
    const { owners, faction } = this.w,
      key = `${faction} ${Object.keys(owners ?? {}).length}`;
    if (this.tallied?.owners !== owners || this.tallied?.key !== key) {
      this.tallied = {
        owners,
        key,
        n: CATALOG_SLUGS.filter(slug => ownerOf(this.w, slug, catalogEntry(slug)!.initial) === faction).length,
      };
    }
    return this.tallied!.n;
  }

  /** monedas de la simulación: se enseñan donde se usan, separadas de los fondos reales de la barra */
  private galaxy: Galaxy | null = null;
  setGalaxy(g: Galaxy | null) {
    this.galaxy = g;
    const el = this.$('#u-galaxy');
    if (!g) {
      el.classList.remove('on');
      return;
    }
    let stats = '';
    if (this.atlas && g.id !== 'frontera') {
      const st = galaxyStats(this.atlas, g.id);
      stats =
        g.id === 'socios'
          ? `<em>${tr('{0} socios del ecosistema', st.partners)}</em>`
          : `<em>${tr('{0} · {1} proyectos · {2} en producción · SCF {3}{4} · {5} auditados', biomeOf(g.id).label, st.projects, st.live, usd(st.scf), st.tvl ? ` ${tr('· TVL {0}', usd(st.tvl))}` : '', st.audited)}</em>`;
    }
    el.innerHTML = `<b style="color:${g.color}">${esc(g.name)}</b><span>${esc(g.blurb)}</span>${stats}${g.id === 'frontera' || g.id === 'socios' || !this.atlas ? '' : this.controlBar(g.id)}`;
    el.classList.add('on');
  }

  /** mapa compartido leído de Stellar; undefined = cargando, null = sin conexión */
  private map: Map<string, ChainPlanet> | null | undefined;
  setMap(map: Map<string, ChainPlanet> | null) {
    this.map = map;
    this.setGalaxy(this.galaxy);
    const el = this.$('#u-net');
    el.classList.toggle('off', !map);
    el.innerHTML = map
      ? `<b>${map.size}</b><small>${map.size === 1 ? tr('Conquista en Stellar') : tr('Conquistas en Stellar')}</small>`
      : `<b>—</b><small>${tr('Sin conexión con Stellar')}</small>`;
    const box = this.panel.querySelector('.u-siege');
    const s = this.planet;
    if (box && s) {
      box.outerHTML = this.siegeBox(s);
      this.wireSiege(s);
    }
  }
  /** el planeta conquistable de la ficha abierta */
  private get planet(): Star | null {
    return this.node ? (this.node.kind === 'atlas' ? this.ev.home() : null) : this.star;
  }
  /** empieza la conquista; si falta el bando o la wallet, primero los pide */
  private attack(s: Star, stake = 0) {
    if (!this.w.faction) this.chooseSide();
    else if (canPlayOnChain(loadWallet())) this.conquer(s, false, stake, this.coin);
    else this.openWallet(s);
  }
  private starOf(slug: string): Star | null {
    return this.ev.star(this.atlas?.projects.findIndex(p => p.s === slug) ?? -1);
  }
  private wireSiege(s: Star) {
    this.panel.querySelector('#u-siege')?.addEventListener('click', () => this.attack(s, this.stake));
    this.panel.querySelector('[data-market]')?.addEventListener('click', () => {
      const k = this.ev.siege(s);
      if (k) this.openMarket(k.slug);
    });
    this.panel.querySelector('[data-coin]')?.addEventListener('click', e => {
      this.coin = this.coin === 'XLM' ? 'USDC' : 'XLM';
      (e.currentTarget as HTMLElement).textContent = this.coin;
      this.panel.querySelector('.u-odds')!.innerHTML = this.odds();
    });
    this.panel.querySelectorAll<HTMLButtonElement>('[data-stake]').forEach(b =>
      b.addEventListener('click', () => {
        this.stake = Number(b.dataset.stake);
        this.panel.querySelector('.u-odds')!.innerHTML = this.odds();
        this.panel.querySelectorAll<HTMLButtonElement>('[data-stake]').forEach(x => {
          x.classList.toggle('on', x === b);
          x.setAttribute('aria-pressed', String(x === b));
        });
      }),
    );
  }

  // ---------- exploradores ----------

  private reports: Star[] = [];
  private scoutsOut = 0;
  private sendScouts() {
    if (this.root.parentElement?.classList.contains('cinema')) return;
    if (!this.w.faction) {
      this.chooseSide();
      return;
    }
    const n = this.ev.onScouts();
    if (!n) {
      this.toast(tr('Tus exploradores siguen fuera'), 'info');
      return;
    }
    this.reports = [];
    this.scoutsOut = n;
    this.drawScouts();
  }
  /** un explorador terminó su escaneo */
  scouted(s: Star) {
    this.reports.push(s);
    this.drawScouts();
  }
  private drawScouts() {
    const el = this.$('#u-scouts'),
      left = this.scoutsOut - this.reports.length;
    el.classList.toggle('on', this.scoutsOut > 0);
    if (!this.scoutsOut) return;
    el.innerHTML = `<header><h3>${tr('Exploradores')}</h3><button data-close aria-label="${tr('Cerrar')}">✕</button></header>
      ${this.reports
        .map((s, i) => {
          const k = this.ev.siege(s)!,
            own = factionOf(k.owner);
          return `<button class="u-find" data-go="${i}" style="--f:${own?.color ?? '#8b93ab'}"><i></i><span><b>${esc(this.atlas!.projects[s.index].n)}</b><small>${own?.name ?? tr('libre')} · ${tr('Defensa {0}', DEFENSE[k.level])}</small></span><em>${tr('+{0} STAR', SIEGE_STAR)}</em></button>`;
        })
        .join('')}
      ${left ? `<p>${left === 1 ? tr('Falta 1 informe') : tr('Faltan {0} informes', left)}</p>` : ''}`;
    el.querySelector('[data-close]')!.addEventListener('click', () => {
      this.scoutsOut = 0;
      this.drawScouts();
    });
    el.querySelectorAll<HTMLElement>('[data-go]').forEach(b =>
      b.addEventListener('click', () => {
        const s = this.reports[Number(b.dataset.go)];
        this.ev.onFlyToStar(s.kind, s.index);
      }),
    );
  }

  /** quién manda en la galaxia: una barra con la parte de cada bando y la que sigue libre */
  private controlBar(galaxy: string): string {
    const c = this.ev.control(galaxy);
    return `<div class="u-control" role="img" aria-label="${FACTIONS.map(f => `${f.name} ${c[f.id]}`).join(', ')}${tr(', libres {0}', c.libre)}">
      <div>${FACTIONS.map(f => `<i style="flex:${c[f.id]};background:${f.color}"></i>`).join('')}<i style="flex:${c.libre};background:#4a5068"></i></div>
      <p>${FACTIONS.map(f => `<em style="color:${f.color}">${f.name} ${c[f.id]}</em>`).join('')}<em>${tr('libres {0}', c.libre)}</em></p></div>`;
  }

  private searchIndex: SearchTarget[] | null = null;
  private results: SearchTarget[] = [];
  private active = 0;

  private wireSearch() {
    const input = this.$('#u-q') as HTMLInputElement;
    const box = this.$('#u-results') as HTMLDivElement;
    const render = () => {
      this.searchIndex ??= this.ev.searchTargets();
      this.results = searchTargets(this.searchIndex, input.value, 8);
      this.active = Math.min(this.active, Math.max(0, this.results.length - 1));
      if (!input.value.trim()) {
        box.innerHTML = '';
        box.classList.remove('on');
        return;
      }
      box.innerHTML = this.results.length
        ? this.results
            .map(
              (t, i) => `<button role="option" class="${i === this.active ? 'on' : ''}" data-r="${i}">
          <i style="background:${t.color ?? 'var(--stellar)'}"></i><span><b>${esc(t.label)}</b><small>${esc(t.sub)}</small></span><em>${KIND_ES[t.kind]}</em></button>`,
            )
            .join('')
        : `<p>${tr('Sin resultados para «{0}».', esc(input.value.trim()))}</p>`;
      box.classList.add('on');
    };
    const go = (i: number) => {
      const t = this.results[i];
      if (!t) return;
      this.ev.onNavigate(t);
      input.value = '';
      input.blur();
      render();
    };
    input.addEventListener('input', () => {
      this.active = 0;
      render();
    });
    input.addEventListener('focus', render);
    input.addEventListener('blur', () => setTimeout(() => box.classList.remove('on'), 150));
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        this.active =
          (this.active + (e.key === 'ArrowDown' ? 1 : -1) + this.results.length) % Math.max(1, this.results.length);
        render();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        go(this.active);
      } else if (e.key === 'Escape') {
        input.value = '';
        input.blur();
        render();
      }
      e.stopPropagation();
    });
    // mousedown y no click: el blur del input cerraría la lista antes del click
    box.addEventListener('mousedown', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-r]');
      if (b) {
        e.preventDefault();
        go(Number(b.dataset.r));
      }
    });
  }

  /** chip de rumbo: a dónde vamos y cuánto falta */
  setRoute(r: { label: string; dist: number; eta: number; color: string } | null) {
    const el = this.$('#u-route');
    const html = r
      ? `<i style="background:${r.color}"></i><span>${tr('Rumbo a')} <b>${esc(r.label)}</b></span><em>${Math.round(r.dist).toLocaleString(LOCALE)} u · ${r.eta < 1 ? tr('llegando') : Math.ceil(r.eta) + ' s'}</em>`
      : '';
    if (el.innerHTML !== html) el.innerHTML = html;
    el.classList.toggle('on', !!r);
  }

  setStar(s: Star | null) {
    if (s?.kind === 'project') this.stopSeen('fly');
    if (s === this.star) return;
    this.star = s;
    if (s && s.kind === 'project' && this.atlas) {
      const p = this.atlas.projects[s.index];
      if (visitProject(this.w, p.s)) this.ev.onChange();
    }
    if (!this.node) this.renderPanel();
  }

  setNode(n: WorldNode | null) {
    if (n?.id === this.node?.id) return;
    this.node = n;
    this.drawGoal();
    const slug = n && nodeSlug(n.id);
    const p = slug && this.atlas?.projects.find(x => x.s === slug);
    if (p && visitProject(this.w, p.s)) this.ev.onChange();
    this.tab = '';
    this.renderPanel();
  }

  /** se llama en cada ledger: refresca listas que cambian solas (mercado, encargos) sin tocar formularios */
  onLedger() {
    if (!document.hidden && Date.now() - this.fundsAt > 30_000) void this.readFunds();
    if (this.node && ((this.node.kind === 'market' && this.tab !== 'vender') || this.node.kind === 'trade'))
      this.renderPanel();
  }

  private renderPanel() {
    this.fillPanel();
    this.arrive(
      !this.panel.classList.contains('on') ? '' : this.node ? this.node.id : `${this.star!.kind} ${this.star!.index}`,
    );
    if (!this.place) return;
    // franja fija de la ficha: el contenido pasa por debajo sin mezclarse con la ×; el nombre sale al bajar
    const bar = document.createElement('div');
    bar.className = 'u-fold';
    bar.innerHTML = `<b aria-hidden="true">${esc(this.panel.querySelector('h2')?.textContent ?? '')}</b><button class="u-x" aria-label="${tr('Cerrar ficha')}">×</button>`;
    bar.querySelector('button')!.addEventListener('click', () => this.showSheet(false));
    // en computadora la hoja es ancha: el contenido va en columnas y el tirador cambia su altura
    const body = document.createElement('div');
    body.className = 'u-body';
    body.append(...[...this.panel.childNodes].filter(x => !(x instanceof HTMLElement && x.classList.contains('u-ph'))));
    const grip = document.createElement('div');
    grip.className = 'sh-bar';
    grip.title = tr('Arrastra para agrandar o recoger');
    grip.innerHTML = `<button class="u-x" aria-label="${tr('Recoger la ficha')}">${CHEVRON}</button>`;
    grip.querySelector('button')!.addEventListener('click', () => this.setSheet('low'));
    this.grip(grip);
    this.panel.append(body);
    this.panel.prepend(grip, bar);
    this.fitSheet();
    this.panel.onscroll = () => this.panel.classList.toggle('down', this.panel.scrollTop > 70);
    const k = !this.node && this.star ? this.ev.siege(this.star) : null;
    // en el tutorial el comandante pide conquistar: la pregunta de la misión espera dentro de la ficha
    const ask =
      !this.guide?.active && !this.node && this.star?.kind === 'project'
        ? stopAt(this.w, this.atlas!.projects[this.star.index].s)
        : null;
    if (ask)
      this.peek(
        this.panel.querySelector('h2')?.textContent ?? '',
        `${tr('Misión')} · ${tr('Parada {0} de {1}', ask.mission.stops.indexOf(ask.stop) + 1, ask.mission.stops.length)}`,
        tr('Responder'),
      );
    else if (this.node?.kind === 'frontier') {
      const s = this.w.sectors.find(x => x.id === this.node!.sector)!;
      this.peek(
        this.node.name,
        `${s.owner === 'player' ? tr('Tuyo') : tr('Rival')} · ${DIFF_LABEL[s.difficulty]} · +${LOOT_LMN * WAR_POINTS[s.difficulty]} LMN`,
        tr('Guerra total'),
        '#u-launch',
      );
    } else if (this.node) {
      const land = !!this.panel.querySelector('[data-land]');
      this.peek(
        this.node.name,
        land ? galaxyOf(this.node.galaxy).name : KIND_LABEL[this.node.kind],
        land ? tr('Aterrizar') : '',
        land ? '[data-land]' : '',
      );
    } else if (this.star)
      this.peek(
        this.panel.querySelector('h2')?.textContent ?? '',
        k ? `${factionOf(k.owner)?.name ?? tr('libre')} · ${tr('defensa {0}', DEFENSE[k.level])}` : tr('Socio'),
        this.panel.querySelector('#u-siege') ? tr('Conquistar') : '',
        this.panel.querySelector('#u-siege') ? '#u-siege' : '',
      );
  }
  private fillPanel() {
    const n = this.node;
    if (!n && this.star && this.atlas) {
      this.renderStar(this.star);
      return;
    }
    if (!n) {
      this.panel.classList.remove('on');
      this.panel.innerHTML = '';
      return;
    }
    const g = galaxyOf(n.galaxy);
    const head = cardHead(g, n.name, KIND_LABEL[n.kind]) + `<p class="u-desc">${esc(n.desc)}</p>`;
    const slug = nodeSlug(n.id);
    const proj = slug ? this.atlas?.projects.find(x => x.s === slug) : undefined;
    // los nodos que son proyectos del directorio listan sus fuentes en projectFacts; el resto, su enlace propio
    const link =
      !proj && n.url
        ? sources([
            {
              label: n.url.includes('developers.stellar.org') ? tr('Documentación de Stellar') : tr('Web oficial'),
              url: n.url,
              state: 'ok',
            },
          ])
        : '';
    let body = '';
    if (n.kind === 'info') body = this.landBox(n) + this.projectFacts(n) + this.infoBody(n);
    if (n.kind === 'dex') body = this.infoBody(n) + '<div id="dx-box"></div>';
    if (n.kind === 'market') body = this.marketBody();
    if (n.kind === 'trade') body = this.tradeBody();
    if (n.kind === 'frontier') body = this.frontierBody(n);
    const home = n.kind === 'atlas' ? this.ev.home() : null;
    if (n.kind === 'atlas') body = this.atlasBody() + (home ? this.siegeBox(home) : '') + this.projectFacts(n);
    this.panel.innerHTML = head + link + body;
    this.panel.classList.add('on');
    if (home) this.wireSiege(home);
    this.wire(n);
  }

  /** los proyectos grandes tienen un mundo que se recorre a pie */
  private landBox(n: WorldNode): string {
    const w = surfaceOf(n.id);
    return w
      ? `<div class="u-land"><button class="u-cta big" data-land><span>${tr('Aterrizar en este mundo')}</span></button><p>${esc(w.goal)}</p>${n.id === 'blend' ? `<button class="u-btn" data-lend>${coin('XLM', 20)}${tr('Depositar en Blend')}</button>` : ''}</div>`
      : '';
  }

  private infoBody(n: WorldNode): string {
    // los mundos gigantes se descubren a pie, no con una pregunta en la ficha
    if (!n.quiz || (surfaceOf(n.id) && !this.w.discovered.includes(n.id))) return '';
    if (this.w.discovered.includes(n.id)) return `<div class="u-done">${tr('✓ Nodo descubierto')}</div>`;
    return `<div class="qz"><h3>${esc(n.quiz.q)}</h3><div class="qz-opts">${n.quiz.options.map((o, i) => `<button data-quiz="${i}">${esc(o)}</button>`).join('')}</div>
      <p class="qz-pay">${tr('Recompensa: {0} {1}', n.reward!.amount, n.reward!.asset)}</p></div>`;
  }

  /** lo que hay escrito en el cambio: sobrevive a redibujar la ficha y se comparte con la ventana del DEX */
  private swap = newSwap();
  private dexOptions: DexOptions = {
    onFunds: () => void this.readFunds(),
    onWallet: () => {
      this.closeModal();
      this.openWallet();
    },
    onSupply: () => {
      this.closeModal();
      this.openCoins('reparto');
    },
  };

  private marketBody(): string {
    const tabs =
      this.tabs(['tienda', 'mercado', 'vender'], [tr('Tienda'), tr('Mercado'), tr('Vender')]) +
      amounts(this.purse, ['STAR']);
    if (this.tab === 'mercado') {
      const ls = this.w.listings;
      return (
        tabs +
        (ls.length
          ? ls
              .map(l => {
                const d = itemDef(l.item);
                return `<div class="u-row"><div><b>${esc(d.name)}</b><small>${esc(sellerName(l))} · ${ITEM_KIND[d.category]}</small></div>
          <span class="u-price">${tr('{0} STAR', fmt(l.price))}</span>
          ${l.mine ? `<button data-cancel="${l.id}">${tr('Retirar')}</button>` : `<button data-buyl="${l.id}">${tr('Comprar')}</button>`}</div>`;
              })
              .join('')
          : `<p class="u-note">${tr('No hay ofertas ahora mismo.')}</p>`) +
        `<p class="u-note">${tr('Cada venta paga un {0} % de regalía al tesoro. Los ítems a la venta quedan en custodia del contrato.', ROYALTY * 100)}</p>`
      );
    }
    if (this.tab === 'vender') {
      const owned = Object.entries(this.w.inventory).filter(([, n]) => n > 0);
      return (
        tabs +
        (owned.length
          ? owned
              .map(
                ([
                  id,
                  n,
                ]) => `<div class="u-row"><div><b>${esc(itemDef(id).name)}</b><small>${tr('tienes {0} · tienda {1} STAR', n, itemDef(id).price)}</small></div>
        <input type="number" min="0.1" step="0.1" value="${itemDef(id).price}" data-price="${id}"><button data-list="${id}">${tr('Publicar')}</button></div>`,
              )
              .join('')
          : `<p class="u-note">${tr('No tienes ítems. Cómpralos en la tienda o en el mercado.')}</p>`)
      );
    }
    const usdc = this.funds?.id === loadWallet()?.id ? (this.funds?.coins.USDC ?? 0) : 0;
    const packs = `<div class="u-packs"><div><b>${tr('Compra STAR con USDC')}</b><small>${usdc > 0 ? tr('Tienes {0} USDC en tu wallet', fmt(usdc)) : tr('Tráelo desde otra red y llega como USDC nativo')}</small></div>
      ${usdc > 0 ? [5, 10, 25].map(n => `<button class="u-btn" data-pack="${n}">${coin('USDC', 20)}${n} USDC</button>`).join('') : ''}<button class="${usdc > 0 ? 'u-btn' : 'u-cta'}" data-bring>${tr('Agregar USDC')}</button></div>`;
    return (
      tabs +
      packs +
      `<div class="u-row"><div><b>${tr('Astillero')}</b><small>${tr('Compra naves nuevas con lo que ganas')}</small></div><button data-ships>${tr('Ver naves')}</button></div>` +
      ITEMS.map(
        d => `<div class="u-row"><div><b>${d.color ? `<i class="u-sw" style="background:${d.color}"></i>` : ''}${esc(d.name)}</b><small>${esc(d.desc)}</small></div>
      <span class="u-price">${tr('{0} STAR', d.price)}</span><button data-shop="${d.id}">${tr('Comprar')}</button></div>`,
      ).join('') +
      `<p class="u-note">${tr('La mitad de cada compra en la tienda se quema: el suministro de STAR baja con el uso. Quemados hasta ahora: {0} STAR.', fmt(this.w.stats.burned))}</p>`
    );
  }

  /** encargo con las cuentas abiertas antes de cambiar nada */
  private quoting: number | null = null;
  private tradeBody(): string {
    if (!this.w.orders.length) return `<p class="u-note">${tr('No hay encargos ahora. Vuelve en unos ledgers.')}</p>`;
    return (
      amounts(this.purse) +
      this.w.orders
        .map(o => {
          const have = this.purse(o.want),
            ready = have >= o.amount,
            more = Math.round(premium(this.w, o) * 100);
          const secs = (o.expires - this.w.ledger) * 5,
            time = secs < 90 ? tr('{0} s', secs) : tr('{0} min', Math.round(secs / 60));
          return `<div class="u-job"><header><b>${esc(stationName(o))}</b><small>${tr('caduca en {0}', time)}</small></header>
        <p class="u-deal"><span><small>${tr('Entregas')}</small><b>${o.amount} ${o.want}</b></span><i>→</i><span><small>${tr('Te pagan')}</small><b class="ok">${fmt(o.reward)} ${o.pay}</b></span></p>
        <div class="u-have"><i style="width:${Math.min(100, (have / o.amount) * 100)}%"></i></div>
        <small>${ready ? tr('Ya tienes todo lo que piden') : tr('Tienes {0} de {1}', fmt(have), o.amount)}${more > 0 ? ` · ${tr('paga {0} % más de lo normal', more)}` : ''}</small>
        ${ready ? `<button class="u-cta" data-fill="${o.id}">${tr('Entregar')}</button>` : this.quoting === o.id ? this.jobQuote(o) : `<button class="u-btn" data-quote="${o.id}">${tr('Conseguir lo que falta')}</button>`}</div>`;
        })
        .join('') +
      `<p class="u-note">${tr('Las estaciones pagan de más. Entrega lo que te sobró de la Guerra total, o compra lo que falta en el puerto y gana la diferencia.')}</p>`
    );
  }
  private jobQuote(o: Order): string {
    const q = sourceOrder(this.w, o);
    if (!q)
      return `<p class="u-warn">${tr('No te alcanza para comprar lo que falta. Gana recursos en la Guerra total o prueba otro encargo.')}</p>`;
    return `<ol class="u-steps"><li>${tr('Das {0} en el puerto', `<b>${fmt(q.in)} ${q.from}</b>`)}</li>
      <li>${tr('Recibes {0}', `<b>${fmt(q.out)} ${o.want}</b>`)}</li>
      <li>${tr('La estación te paga {0}', `<b>${fmt(o.reward)} ${o.pay}</b>`)}</li></ol>
      <p class="u-gain">${q.gain >= 0 ? tr('Ganas unos {0}', `<b class="ok">${fmt(q.gain)} ${q.from}</b>`) : tr('Pierdes unos {0}', `<b class="bad">${fmt(-q.gain)} ${q.from}</b>`)}</p>
      <div class="u-two"><button class="u-cta" data-source="${o.id}">${tr('Comprar y entregar')}</button><button class="u-btn" data-quote="">${tr('Cancelar')}</button></div>`;
  }

  private frontierBody(n: WorldNode): string {
    const s = this.w.sectors.find(x => x.id === n.sector)!;
    const load = this.w.loadout.length
      ? this.w.loadout.map(id => esc(itemDef(id).name)).join(', ')
      : tr('nada (cárgala en el inventario)');
    return `<div class="u-kv"><span>${tr('Rival')}</span><b>${DIFF_LABEL[s.difficulty]}</b><span>${tr('Control')}</span><b class="${s.owner === 'player' ? 'ok' : 'bad'}">${s.owner === 'player' ? tr('Tuyo') : tr('Rival')}</b>
      <span>${tr('Recompensa')}</span><b>${tr('Rango, insignia y {0} LMN para fabricar', LOOT_LMN * WAR_POINTS[s.difficulty])}</b><span>${tr('Carga')}</span><b>${load}</b></div>
      <button class="u-cta big" id="u-launch">${s.owner === 'player' ? tr('Defender de nuevo') : tr('Empezar la guerra total')}</button>
      <p class="u-note">${tr('La Guerra total da progreso, no dinero: sube tu rango y te deja recursos para fabricar naves. No llega a tu wallet, porque Stellar no puede comprobarla.')}</p>`;
  }

  /** datos de Raven para un nodo curado que es un proyecto del directorio */
  private projectFacts(n: WorldNode): string {
    const slug = nodeSlug(n.id);
    const p = slug && this.atlas?.projects.find(x => x.s === slug);
    if (!p) return '';
    return this.chips(p) + this.projectSpec(p) + this.projectSources(p, n.url);
  }

  private chips(p: RavenProject): string {
    const st = STATUS_INFO[p.st];
    return `<div class="u-chips"><span class="u-status">${st.label}</span>${p.t.map(t => `<span>${esc(TYPE_ES[t] ?? t)}</span>`).join('')}</div>`;
  }

  private projectSpec(p: RavenProject): string {
    return spec([
      [tr('Financiación SCF'), p.scf ? usd(p.scf) : tr('sin registro'), p.scf ? '' : 'dim'],
      ['TVL', p.tvl ? usd(p.tvl) : '—', p.tvl ? '' : 'dim'],
      [tr('Auditorías'), p.au ? `${p.au.n} · ${esc(p.au.by.join(', '))}` : tr('sin registro'), p.au ? '' : 'dim'],
      [tr('Repositorios'), p.r ? String(p.r) : '—', p.r ? '' : 'dim'],
      ...(p.by ? [[tr('Equipo'), esc(p.by)] as [string, string]] : []),
      ...(p.act ? [[tr('Última actividad'), day(p.act)] as [string, string]] : []),
    ]);
  }

  /** fuentes de un proyecto: su web (si responde), su código, su cuenta de X, el SCF y por último el directorio */
  private projectSources(p: RavenProject, curatedUrl?: string): string {
    const web = p.web ?? curatedUrl ?? null,
      day0 = this.atlas?.generatedAt;
    const checked = this.atlas?.sitesCheckedAt;
    return sources(
      [
        {
          label: tr('Web oficial'),
          url: web,
          state: p.down ? 'down' : 'ok',
          note: p.down ? `${tr('sin respuesta{0}', checked ? ' · ' + day(checked) : '')}` : undefined,
        },
        { label: tr('Código en GitHub'), url: p.gh },
        { label: tr('Cuenta en X'), url: p.x },
        { label: tr('Stellar Community Fund'), url: p.scfUrl },
        { label: tr('Directorio Stellar Light'), url: p.gone ? null : projectUrl(p.s), note: tr('datos agregados') },
      ],
      p.down
        ? tr(
            'La web oficial no respondió al generar los datos. Puede ser temporal; el código y las redes suelen seguir activos.',
          )
        : p.gone && day0
          ? tr('Ya no aparece en el directorio (consultado el {0}); estos son sus últimos datos.', day(day0))
          : undefined,
    );
  }

  private atlasBody(): string {
    if (!this.atlas)
      return `<p class="u-note">${tr('No hay instantánea de datos. Genera una con')} <code>pnpm snapshot</code>.</p>`;
    const t = this.atlas.totals;
    const a = this.atlas;
    return `<div class="u-metrics">
        <div><span>${tr('Proyectos')}</span><b>${t.projects.toLocaleString(LOCALE)}</b></div>
        <div><span>${tr('SCF repartido')}</span><b>${usd(t.scfUSD)}</b></div>
        <div><span>TVL</span><b>${usd(t.tvlUSD)}</b></div>
        <div><span>${tr('Stablecoins')}</span><b>${t.stablecoins}</b></div>
      </div>
      ${
        a.sitesDown != null
          ? spec([
              [tr('Webs comprobadas'), a.sitesCheckedAt ? day(a.sitesCheckedAt) : '—'],
              [
                tr('Sin respuesta'),
                `${tr('{0} de {1}', a.sitesDown, a.projects.filter(p => p.web).length)}`,
                a.sitesDown ? 'warn' : '',
              ],
            ])
          : ''
      }
      <button class="u-cta big" id="u-open-obs"><span>${tr('Abrir el Observatorio')}</span><kbd>O</kbd></button>
      <p class="u-meta">${tr('Instantánea del {0} · {1} · licencia {2}', day(a.generatedAt), esc(a.source.name.replace(' vía ', ` ${tr('vía')} `)), esc(a.source.license))}</p>`;
  }

  /** ficha de un astro del atlas: proyecto (datos de Raven) o socio */
  private renderStar(s: Star) {
    const a = this.atlas!;
    const g = galaxyOf(s.galaxy);
    let html: string;
    if (s.kind === 'partner') {
      const p = a.partners[s.index];
      html = `${cardHead(g, p.n, tr('Socio'))}
        <div class="u-chips"><span>${esc(PARTNER_ES[p.type] ?? p.type)}</span>${p.ramps.map(r => `<span>${esc(r)}</span>`).join('')}</div>
        <p class="u-desc">${esc(p.tag)}</p>
        ${p.regions.length ? spec([[tr('Regiones'), esc(p.regions.join(', '))]]) : ''}
        ${sources([{ label: tr('Web oficial'), url: p.url, state: 'ok' }])}`;
    } else {
      const p = a.projects[s.index];
      const similar = a.projects
        .map((q, i) => ({ q, i }))
        .filter(({ q }) => q.s !== p.s && galaxyForProject(q) === s.galaxy && q.t.some(t => p.t.includes(t)))
        .sort((x, y) => (y.q.scf ?? 0) + (y.q.tvl ?? 0) - ((x.q.scf ?? 0) + (x.q.tvl ?? 0)))
        .slice(0, 4);
      const ask = this.missionBox(p);
      html = `${cardHead(g, p.n, tr('Proyecto'))}
        ${ask}
        ${this.siegeBox(s)}
        ${this.chips(p)}${p.down ? `<div class="u-alert"><i></i>${tr('Señal perdida: la web oficial no responde')}</div>` : ''}
        ${ask.includes('u-desc') ? '' : `<p class="u-desc">${esc(p.d || tr('Sin descripción en el directorio.'))}</p>`}
        ${this.projectSpec(p)}
        ${this.projectSources(p)}
        ${similar.length ? `<h4 class="u-h4">${tr('Parecidos en esta galaxia')}</h4><div class="u-similar">${similar.map(({ q, i }) => `<button class="u-opt" data-star="${i}"><span>${esc(q.n)}</span><small>${q.scf ? 'SCF ' + usd(q.scf) : STATUS_INFO[q.st].label}</small></button>`).join('')}</div>` : ''}
        <p class="u-meta">${tr('"Sin registro" significa que la fuente no tiene el dato, no que no exista. Datos del {0}.', day(a.generatedAt))}</p>`;
    }
    this.panel.innerHTML = html;
    this.panel.classList.add('on');
    this.wireSiege(s);
    if (s.kind === 'project') this.wireMission(a.projects[s.index]);
    this.panel
      .querySelectorAll<HTMLButtonElement>('[data-star]')
      .forEach(b => b.addEventListener('click', () => this.ev.onFlyToStar('project', Number(b.dataset.star))));
  }

  /** quién tiene el planeta y el botón para conquistarlo */
  private siegeBox(s: Star): string {
    const k = this.ev.siege(s);
    if (!k) return '';
    const own = factionOf(k.owner),
      mine = !!own && own.id === this.w.faction;
    const who = `<div class="u-owner" style="--f:${own?.color ?? '#8b93ab'}"><svg viewBox="0 0 14 16" aria-hidden="true"><path d="M1 0h2v16H1zM3 1h11l-3 4 3 4H3z"/></svg><span>${mine ? tr('Es de tu bando') : own ? tr('Lo controla') : tr('Planeta')} <b>${mine ? own!.name : (own?.name ?? tr('libre'))}</b></span>${mine ? '' : `<em>${tr('Defensa {0}', DEFENSE[k.level])}</em>`}</div>`;
    const last = this.map?.get(k.slug);
    const story = last
      ? `<p class="u-last">${tr('Lo conquistó')} <a href="https://stellar.expert/explorer/testnet/${last.player.startsWith('C') ? 'contract' : 'account'}/${esc(last.player)}" target="_blank" rel="noopener">${esc(last.player.slice(0, 4))}…${esc(last.player.slice(-4))}</a> ${tr('el {0}', new Date(last.since * 1000).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }))}${last.conquests > 1 ? ` ${tr('· ha cambiado de manos {0} veces', last.conquests)}` : ''}</p>`
      : '';
    void kindOf(k.slug).then(n => {
      const el = this.panel.querySelector(`[data-kind="${k.slug}"]`);
      if (el) el.innerHTML = `${gem(n, 18)} ${tr('Produce {0}', RESOURCES[n].name)}`;
    });
    return `<div class="u-siege">${who}<p class="r-kind" data-kind="${esc(k.slug)}"></p>${story}${mine ? '' : `<button class="u-cta big" id="u-siege"><span>${tr('Conquistar este planeta')}</span><small>${tr('+{0} STAR', SIEGE_STAR)}</small></button>${this.stakeRow()}`}${MARKET ? `<button class="u-btn f-link" data-market>${tr('Mercado de este planeta')}</button>` : ''}</div>`;
  }

  /** monedas de prueba que el piloto se juega por sí mismo; 0 = batalla normal */
  private stake = 0;
  private coin: Coin = 'XLM';
  private stakeRow(): string {
    return `<div class="u-stake" role="group" aria-label="${tr('Apostar por ti')}"><span>${tr('Apostar por ti')} <button data-coin title="${tr('Cambiar de moneda')}">${this.coin}</button></span>${[0, 5, 25, 100].map(n => `<button data-stake="${n}" class="${n === this.stake ? 'on' : ''}" aria-pressed="${n === this.stake}">${n || tr('Nada')}</button>`).join('')}</div><p class="u-odds">${this.odds()}</p>`;
  }
  /** qué se juega el piloto, dicho antes de empezar */
  private odds(): string {
    const n = this.stake,
      best = payout({ stake: n, backed: 0, against: n }, { win: n, lose: 0 }, true);
    return n
      ? tr(
          'Lo que ganas lo ponen quienes apuestan en tu contra: puedes cobrar hasta {0}. Si nadie lo hace, ganes o pierdas, se te devuelve todo.',
          `<b>${fmt(best)} ${this.coin}</b>`,
        )
      : tr('Es opcional: con «Nada» juegas gratis.');
  }
  /** los dos pronósticos viven juntos: qué bando tendrá un planeta y quién gana una batalla en vivo */
  private bets(on: 'planets' | 'battles', panel: string): HTMLElement {
    this.closeModal();
    const card = this.openModal(
      `${MARKET ? `<div class="pf-tabs pr-tabs" role="tablist"><button role="tab" data-bets="planets" aria-selected="${on === 'planets'}">${tr('Planetas')}</button><button role="tab" data-bets="battles" aria-selected="${on === 'battles'}">${tr('Batallas en vivo')}</button></div>` : ''}<div class="${panel}"></div>`,
    );
    card.querySelectorAll<HTMLElement>('[data-bets]').forEach(b =>
      b.addEventListener('click', () => {
        if (b.dataset.bets === 'planets') this.openMarket();
        else this.openDuels();
      }),
    );
    return card;
  }
  private openDuels() {
    this.stopSeen('market');
    const card = this.bets('battles', 'd-panel');
    this.stopPanel = duelPanel(card.querySelector<HTMLElement>('.d-panel')!, {
      planet: slug => esc(this.atlas?.projects.find(p => p.s === slug)?.n ?? slug),
      onWallet: () => {
        this.closeModal();
        this.openWallet();
      },
      onBet: () => {
        this.closeModal();
        if (!this.stake) this.stake = 5;
        this.ev.onNextTarget();
      },
    });
  }
  /** depositar XLM de prueba en el pool de Blend */
  private openBlend() {
    this.closeModal();
    this.stopPanel = blendPanel(
      this.openModal('<div class="bl-panel"></div>').querySelector<HTMLElement>('.bl-panel')!,
      {
        onWallet: () => {
          this.closeModal();
          this.openWallet();
        },
        onMoved: () => void this.readFunds(),
      },
    );
  }
  /** mercado de planetas; con `slug`, abre el formulario para ese planeta */
  private openMarket(slug?: string) {
    this.stopSeen('market');
    const card = this.bets('planets', 'f-panel');
    this.stopPanel = marketPanel(card.querySelector<HTMLElement>('.f-panel')!, {
      slug,
      planet: s => esc(this.planetName(s)),
      side: this.w.faction ?? null,
      owner: s => {
        const star = this.starOf(s);
        return (star && this.ev.siege(star)?.owner) ?? null;
      },
      onConquer: s => {
        const star = this.starOf(s);
        this.closeModal();
        if (star) this.attack(star);
      },
      onWallet: () => {
        this.closeModal();
        this.openWallet();
      },
      onPlanet: s => {
        this.closeModal();
        this.flyTo(s);
      },
    });
  }
  /** lo mejor del juego en cinco paradas; entre una y otra queda un aviso con la siguiente */
  private openTour() {
    this.closeModal();
    startTour();
    const root = this.openModal('<div class="t-panel"></div>').querySelector<HTMLElement>('.t-panel')!;
    tourPanel(root, {
      onStop: id => {
        this.drawMission();
        if (id === 'proof') {
          this.openTour();
          return;
        }
        this.closeModal();
        if (id === 'fly') this.flyTo('anclap');
        else if (id === 'land') this.ev.onLand('blend');
        else if (id === 'swap') this.openDex();
        else if (MARKET) this.openMarket();
        else this.openDuels();
      },
      onAgain: () => this.openTour(),
      onRoute: () => {
        this.drawMission();
        if (MARKET) this.openRoute();
        else this.closeModal();
      },
      onLeave: () => {
        this.drawMission();
        this.closeModal();
      },
    });
    this.drawMission();
  }
  /** marca una parada del recorrido rápido, se esté haciendo o no */
  private stopSeen(id: TourStop) {
    if (seeStop(id) && tourSeen()) this.drawMission();
  }
  /** los cuatro pasos para comprobar el juego sobre Stellar */
  private openRoute() {
    this.closeModal();
    const card = this.openModal('<div class="t-panel"></div>');
    this.stopPanel = routePanel(card.querySelector<HTMLElement>('.t-panel')!, {
      held: () => {
        const id = loadWallet()?.id;
        return this.map ? [...this.map].filter(([, p]) => p.player === id).map(([slug]) => slug) : [];
      },
      onWallet: () => {
        this.closeModal();
        this.openWallet();
      },
      onMarket: bet => this.openMarket(bet ? undefined : (this.ev.targetSlug() ?? undefined)),
      onPlanet: s => {
        this.closeModal();
        this.flyTo(s);
      },
      onLeave: () => this.closeModal(),
      onBridge: () => this.openBridge(),
      onSwap: () => {
        this.closeModal();
        this.openDex();
      },
    });
  }
  private planetName(slug: string): string {
    return this.atlas?.projects.find(p => p.s === slug)?.n ?? slug;
  }
  /** el mundo gigante que toca explorar; con el tutorial en marcha no, porque ahí el comandante enseña a conquistar */
  private nextWorld(): string | null {
    if (!this.atlas || !guideDone('universe')) return null;
    // si ya se está junto a uno sin completar, el botón lleva al que sigue en vez de no moverse
    const from = WORLD_PATH.indexOf(this.node?.id ?? '') + 1,
      left = [...WORLD_PATH.slice(from), ...WORLD_PATH.slice(0, from)].filter(id => !this.w.discovered.includes(id));
    return left.find(id => id !== this.node?.id) ?? null;
  }
  /** «Siguiente objetivo»: primero los mundos gigantes, en el orden de las misiones; ya explorados, un planeta ajeno que valga la pena */
  private goNext() {
    const id = this.nextWorld(),
      t = id && this.ev.searchTargets().find(x => x.kind === 'node' && x.ref === id);
    if (t) this.ev.onNavigate(t);
    else this.ev.onNextTarget();
  }
  private flyTo(slug?: string) {
    const i = this.atlas?.projects.findIndex(p => p.s === slug) ?? -1;
    if (i < 0) this.ev.onNextTarget();
    else this.ev.onFlyToStar('project', i);
  }
  private openProfile(tab: ProfileTab = 'perfil') {
    this.closeModal();
    const card = this.openModal('<div class="pf-panel"></div>');
    this.stopPanel = profilePanel(card.querySelector<HTMLElement>('.pf-panel')!, this.w, {
      tab,
      map: () => this.map,
      planet: s => this.planetName(s),
      funds: () => (this.funds?.id === loadWallet()?.id ? this.funds : null),
      onPlanet: s => {
        this.closeModal();
        this.flyTo(s);
      },
      onWallet: () => {
        this.closeModal();
        this.openWallet();
      },
      onInventory: () => {
        this.closeModal();
        this.toggleInventory();
      },
    });
  }
  /** la nave llegó a un portal: a dónde saltar, con lo que queda por conquistar en cada galaxia */
  openGate(here: Galaxy) {
    if (this.$('#u-modal').classList.contains('on')) return;
    const mine = factionOf(this.w.faction);
    const card = this.openModal(
      `<div class="gt-panel"><h2>${tr('Portal')}</h2><p class="u-lead">${tr('Estás en {0}. ¿A qué galaxia quieres saltar?', here.name)}</p><div class="gt-grid">${GALAXIES.filter(
        g => g !== here,
      )
        .map(g => {
          const c = this.ev.control(g.id),
            all = c.nova + c.pulsar + c.quasar + c.libre;
          return `<button data-jump="${g.id}" style="--e:${g.color}"><b>${g.name}</b><span>${all ? tr('{0} planetas libres', c.libre) : g.blurb}</span>${all && mine ? `<span>${tr('{0} de {1}', c[mine.id], mine.name)}</span>` : ''}</button>`;
        })
        .join('')}</div></div>`,
    );
    card.querySelectorAll<HTMLElement>('[data-jump]').forEach(b =>
      b.addEventListener('click', () => {
        this.closeModal();
        this.ev.onJump(b.dataset.jump!);
      }),
    );
  }
  /** los mundos que se recorren a pie, completados o no: siempre se puede volver */
  /** Astillero: naves que se pagan con las monedas ganadas */
  private openShips() {
    const card = this.openModal('<div class="sy-panel"></div>').querySelector<HTMLElement>('.sy-panel')!,
      side = factionOf(this.w.faction),
      trim = this.w.skin ? (itemDef(this.w.skin).color ?? null) : null;
    void import('./shipPanel').then(m => {
      if (!card.isConnected) return;
      this.stopPanel = m.shipPanel(card, {
        world: this.w,
        color: side?.color ?? null,
        trim,
        purse: this.purse,
        buy: id => this.pay(`nave-${id}`, shipDef(id).cost, () => buyShip(this.w, id)),
        fly: id => {
          this.act(flyShip(this.w, id));
        },
      });
    });
  }
  private openWorlds() {
    const done = (id: string) => this.w.discovered.includes(id),
      won = WORLDS.filter(w => done(w.node)).length,
      list = WORLD_PATH.map(id => WORLDS.find(w => w.node === id)!);
    const card = this.openModal(
      `<div class="wd-panel"><h2>${tr('Explorar mundos')}</h2><p class="u-lead">${tr('Aterriza y descubre cómo funciona cada proyecto. Completados: {0} de {1}.', won, WORLDS.length)}</p><div class="wd-grid">${list
        .map(w => {
          const n = NODES.find(x => x.id === w.node)!;
          return `<button data-world="${w.node}" style="--e:${w.land.accent}"><img src="${WORLD_SHOTS[`../surface/shots/${w.node}.webp`]}" alt="" width="440" height="275"><i>${WORLD_ICON[w.node]}</i><b>${esc(n.name)}</b><span>${esc(w.place)}</span>${done(w.node) ? `<em>${tr('Completado')}</em>` : ''}</button>`;
        })
        .join('')}</div></div>`,
    );
    card.querySelectorAll<HTMLElement>('[data-world]').forEach(b =>
      b.addEventListener('click', () => {
        this.closeModal();
        this.ev.onLand(b.dataset.world!);
      }),
    );
  }
  // ---------- misiones ----------

  private projectName = (slug: string) => this.atlas?.projects.find(p => p.s === slug)?.n ?? slug;
  private stopName = (m: Mission, slug: string) =>
    m.chapter === 'guerra'
      ? (this.w.sectors.find(s => s.id === slug)?.name ?? slug)
      : m.chapter === 'explora'
        ? (NODES.find(n => n.id === slug)?.name ?? slug)
        : this.projectName(slug);
  private openMissions() {
    if (!this.atlas) return;
    const now = current(this.w),
      over = MISSIONS.filter(m => progress(this.w, m).over).length;
    const chapters: [Chapter, string, string][] = [
      [
        'explora',
        tr('Explora los mundos'),
        tr('Aterriza en los ocho planetas gigantes y enciende sus torres. Sin batallas.'),
      ],
      [
        'conquista',
        tr('Conquista las galaxias'),
        tr('En cada galaxia, visita cuatro planetas, descubre qué hacen y gana una batalla.'),
      ],
      ['guerra', tr('Gana la Guerra total'), tr('La partida larga: base, ejército y el Núcleo rival.')],
    ];
    const row = (m: Mission) => {
      const p = progress(this.w, m),
        log = this.w.missions?.[m.galaxy];
      const route = [
        ...m.stops.map(s => [this.stopName(m, s.slug), stopDone(this.w, m, s.slug)] as const),
        ...(m.chapter === 'conquista' ? [[tr('Batalla'), log?.won] as const] : []),
      ];
      return `<article class="${p.over ? 'over' : m === now ? 'now' : ''}" style="--e:${missionHue(m)}">${emblem(m)}
        <div><h3>${m.name}</h3><p>${m.story}</p><ol>${route.map(([name, ok]) => `<li class="${ok ? 'ok' : ''}">${esc(name)}</li>`).join('')}</ol></div>
        <footer>${p.over ? `<b>${tr('Cumplida')}</b>` : `<button class="${m === now ? 'u-cta' : 'u-btn'}" data-mission="${m.galaxy}">${p.started ? tr('Continuar') : tr('Empezar')}</button>${p.started ? `<span>${tr('{0} de {1} pasos', p.done, p.total)}</span>` : ''}`}</footer></article>`;
    };
    const card = this.openModal(
      `<div class="ms-panel"><h2>${tr('Misiones')}</h2><p class="u-lead">${tr('Primero explora, luego conquista y al final ve a la guerra. Es el mejor orden, pero puedes empezar por donde quieras. Completadas: {0} de {1}.', over, MISSIONS.length)}</p>${chapters
        .map(([id, name, text], i) => {
          const own = MISSIONS.filter(m => m.chapter === id).sort((a, b) => Number(b === now) - Number(a === now));
          return `<section class="ms-list"><header><i>${i + 1}</i><div><h3>${name}</h3><p>${text}</p></div></header>${own.map(row).join('')}</section>`;
        })
        .join(
          '',
        )}<p class="ms-scout">${tr('¿Solo buscas un planeta fácil de conquistar?')} <button class="u-btn" data-scout>${tr('Enviar exploradores')}</button></p></div>`,
    );
    card.querySelector('[data-scout]')!.addEventListener('click', () => {
      this.closeModal();
      this.sendScouts();
    });
    card.querySelectorAll<HTMLElement>('[data-mission]').forEach(b =>
      b.addEventListener('click', () => {
        this.closeModal();
        this.w.mission = b.dataset.mission;
        this.ev.onChange();
        this.drawMission();
        this.followMission();
      }),
    );
  }
  /** pone rumbo a lo que toca en la misión actual */
  private followMission() {
    const m = current(this.w);
    if (!m) return;
    const { next } = progress(this.w, m);
    if (!next && m.chapter !== 'conquista') {
      this.settleMissions();
      return;
    }
    if (m.chapter === 'guerra') {
      const t = this.ev.searchTargets().find(x => x.kind === 'node' && x.ref === `f-${next?.slug}`);
      if (t) this.ev.onNavigate(t);
      return;
    }
    const i = next ? this.atlas!.projects.findIndex(p => p.s === next.slug) : -1;
    if (next) {
      if (i >= 0) this.ev.onFlyToStar('project', i);
      return;
    }
    if (this.ev.onHunt(m.galaxy)) return;
    // tu bando ya lo tiene todo: no se puede pedir una batalla imposible
    wonIn(this.w, m.galaxy);
    this.toast(tr('Ya no quedan planetas ajenos en esta galaxia. ¡Paso cumplido!'), 'good');
    this.settleMissions();
  }
  /** a dónde lleva «Siguiente objetivo» */
  private drawGoal() {
    const world = this.nextWorld(),
      goal = this.$('#u-goal');
    if (goal)
      goal.textContent = world
        ? tr('Explora {0}', NODES.find(n => n.id === world)?.name ?? '')
        : tr('Vuela a un planeta para conquistar');
  }
  /** lo que toca ahora, siempre a la vista, y sus planetas señalados en el mapa */
  private drawMission() {
    this.drawGoal();
    const el = this.$('#u-mission'),
      seen = this.atlas ? tourSeen() : null,
      m = this.atlas ? current(this.w) : null;
    el.classList.toggle('tour', !!seen);
    if (seen) {
      const stop = nextStop(seen);
      el.classList.add('on');
      el.style.setProperty('--e', '#fdda24');
      this.ev.onMarks([], '');
      el.innerHTML = `<button class="ms-what"><small>${tr('Recorrido rápido')} · ${seen.length}/${TOUR_LENGTH}</small><b>${stop ? stop[1] : tr('Ya viste lo principal')}</b><i>${Array.from({ length: TOUR_LENGTH }, (_, i) => `<u class="${i < seen.length ? 'ok' : ''}"></u>`).join('')}</i></button><button class="u-cta" data-go>${tr('Seguir')}</button>`;
      el.querySelectorAll('button').forEach(b =>
        b.addEventListener('click', () => {
          b.blur();
          this.openTour();
        }),
      );
      return;
    }
    el.classList.toggle('on', !!m);
    if (!m) {
      el.innerHTML = '';
      this.ev.onMarks([], '');
      return;
    }
    const hue = missionHue(m),
      p = progress(this.w, m),
      left = m.stops.filter(s => !stopDone(this.w, m, s.slug)),
      name = p.next ? esc(this.stopName(m, p.next.slug)) : '';
    el.style.setProperty('--e', hue);
    el.innerHTML = `${emblem(m)}<button class="ms-what" title="${tr('Ver misiones')}"><small>${tr('Misión')} · ${m.name}</small><b>${p.next ? (m.chapter === 'explora' ? tr('Aterriza en {0}', name) : m.chapter === 'guerra' ? tr('Gana {0}', name) : tr('Visita {0}', name)) : tr('Gana una batalla en {0}', galaxyOf(m.galaxy)?.name ?? '')}</b><i>${Array.from({ length: p.total }, (_, i) => `<u class="${i < p.done ? 'ok' : ''}"></u>`).join('')}</i></button><button class="u-cta" data-go>${tr('Ir')}</button>`;
    el.querySelector('.ms-what')!.addEventListener('click', () => this.openMissions());
    el.querySelector('[data-go]')!.addEventListener('click', e => {
      (e.currentTarget as HTMLElement).blur();
      this.followMission();
    });
    this.ev.onMarks(
      left.map(s => this.atlas!.projects.findIndex(q => q.s === s.slug)).filter(i => i >= 0),
      hue,
    );
  }
  /** al completar una: premio, insignia y a elegir la siguiente */
  private settleMissions(): boolean {
    const m = this.atlas ? collect(this.w) : null;
    this.drawMission();
    if (!m) return false;
    this.ev.onChange();
    const next = current(this.w),
      turn =
        next && next.chapter !== m.chapter
          ? next.chapter === 'conquista'
            ? tr('Ya conoces los mundos. Ahora toca conquistar.')
            : next.chapter === 'guerra'
              ? tr('Las galaxias ya te conocen. Ahora toca la Guerra total.')
              : ''
          : '';
    const card = this
      .openModal(`<div class="ms-done" style="--e:${missionHue(m)}"><i>${ICON.flag}</i><small>${tr('Misión cumplida')}</small><h2>${m.name}</h2><p class="u-lead">${tr('Su insignia ya está en tu perfil.')} ${turn}</p>
      <p class="ms-prize">${Object.entries(PRIZE)
        .map(([a, n]) => `<b><i style="background:${ASSET_INFO[a as Asset].color}"></i>+${n} ${a}</b>`)
        .join(
          '',
        )}</p><p class="u-note">${tr('Para fabricar en Monedas. No llega a tu wallet: lo cuenta tu navegador.')}</p>
      <div class="u-foot">${next ? `<button class="u-cta" data-next>${tr('Siguiente: {0}', next.name)}</button>` : ''}<button class="u-btn" data-more>${tr('Ver misiones')}</button><button class="u-btn" data-stay>${tr('Seguir explorando')}</button></div></div>`);
    card.querySelector('[data-next]')?.addEventListener('click', () => {
      this.closeModal();
      this.w.mission = next!.galaxy;
      this.ev.onChange();
      this.drawMission();
      this.followMission();
    });
    card.querySelector('[data-more]')!.addEventListener('click', () => {
      this.closeModal();
      this.openMissions();
    });
    card.querySelector('[data-stay]')!.addEventListener('click', () => this.closeModal());
    return true;
  }
  /** en un planeta de la misión, la pregunta va primero, con la descripción que la responde */
  private missionBox(p: RavenProject): string {
    const at = stopAt(this.w, p.s);
    if (!at) {
      const m = current(this.w);
      if (m?.chapter !== 'conquista' || !m.stops.some(s => s.slug === p.s)) return '';
      const { next } = progress(this.w, m);
      // si este mismo planeta se puede conquistar, el botón que cierra la misión es el de abajo
      if (!next && ownerOf(this.w, p.s, catalogEntry(p.s)!.initial) !== this.w.faction)
        return `<div class="ms-box qz" style="--e:${galaxyOf(m.galaxy).color}"><header>${sigil(m.galaxy, galaxyOf(m.galaxy).color)}<span>${m.name}</span></header><b>${tr('Último paso: gana una batalla aquí o en otro planeta de la galaxia')}</b></div>`;
      return `<div class="ms-box ok" style="--e:${galaxyOf(m.galaxy).color}"><button class="u-cta big" data-follow><span>${next ? tr('Siguiente parada: {0}', esc(this.projectName(next.slug))) : tr('Buscar un planeta que conquistar')}</span></button></div>`;
    }
    const { mission: m, stop } = at;
    const n = m.stops.indexOf(stop) + 1;
    return `<div class="ms-box qz" style="--e:${galaxyOf(m.galaxy).color}"><header>${sigil(m.galaxy, galaxyOf(m.galaxy).color)}<span>${m.name}</span><small>${tr('Parada {0} de {1}', n, m.stops.length)}</small></header><p class="u-desc">${esc(whole(p.d))}</p><h3>${tr('¿Cuál describe a {0}?', esc(p.n))}</h3><div class="qz-opts">${choices(
      m,
      stop,
    )
      .map(c => `<button data-pick="${c.slug}">${c.does}</button>`)
      .join('')}</div></div>`;
  }
  private wireMission(p: RavenProject) {
    this.panel.querySelector('[data-follow]')?.addEventListener('click', () => this.followMission());
    this.panel.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(b =>
      b.addEventListener('click', () => {
        const at = stopAt(this.w, p.s);
        if (!answer(this.w, p.s, b.dataset.pick!)) {
          b.classList.add('wrong');
          this.toast(tr('No es esa. Vuelve a leer la descripción.'), 'bad');
          return;
        }
        this.toast(tr('¡Eso es! {0}.', at!.stop.does), 'good');
        this.ev.onChange();
        this.renderPanel();
        this.settleMissions();
      }),
    );
  }

  /** punto de partida para quien no sabe por dónde empezar o no juega: cuatro cosas, cada una con su botón */
  private openStart() {
    if (!this.atlas) return;
    const w = loadWallet(),
      side = factionOf(this.w.faction),
      tile = (id: string, icon: string, title: string, text: string) =>
        `<button data-start="${id}">${icon}<b>${title}</b><span>${text}</span></button>`;
    const card = this
      .openModal(`<div class="st-panel"><h2>${tr('¿Qué quieres hacer?')}</h2><p class="u-lead">${tr('No hace falta saber de juegos ni de cripto. Vuelve aquí cuando quieras: toca el logo de arriba.')}</p><button class="st-tour" data-start="tour">${ICON.flag}<b>${tr('Recorrido rápido')}</b><span>${tourText()}</span></button><div class="st-grid">
      ${tile('play', ICON.target, tr('Aprender a jugar'), tr('{0} te guía paso a paso hasta tu primer planeta.', side ? COMMANDERS[side.id].name : 'Zenit'))}
      ${tile('walk', ICON.world, tr('Pasear por un mundo'), tr('Aterriza y descubre cómo funciona un proyecto, sin batallas ni prisa.'))}
      ${tile('know', ICON.scout, tr('Conocer proyectos'), tr('Mira qué se construye en Stellar: datos, webs y financiación.'))}
      ${tile('money', ICON.lock, w ? tr('Abrir mi wallet') : tr('Crear mi wallet'), w ? tr('Tus monedas: agregar, cambiar o recibir.') : tr('Gratis, con tu huella y con monedas de prueba.'))}
    </div><div class="u-foot"><button class="u-btn" data-start="mission">${tr('Hacer una misión')}</button><button class="u-btn" data-start="free">${tr('Solo quiero mirar el mapa')}</button></div></div>`);
    card.querySelectorAll<HTMLElement>('[data-start]').forEach(b =>
      b.addEventListener('click', () => {
        const go = b.dataset.start;
        this.closeModal();
        if (go === 'tour') {
          this.openTour();
          return;
        }
        leaveTour();
        this.drawMission();
        if (go === 'play') {
          resetGuides();
          this.ev.onLesson();
          this.startGuide();
        } else if (go === 'walk') this.openWorlds();
        else if (go === 'mission') this.openMissions();
        else if (go === 'know') this.toggleObservatory();
        else if (go === 'money') this.openWallet();
      }),
    );
  }
  private openMine() {
    const card = this.openModal('<div class="r-panel"></div>');
    this.stopPanel = minePanel(card.querySelector<HTMLElement>('.r-panel')!, {
      mine: () => {
        const id = loadWallet()?.id;
        return this.map ? [...this.map].filter(([, p]) => p.player === id).map(([slug]) => slug) : null;
      },
      planet: slug => esc(this.atlas?.projects.find(p => p.s === slug)?.n ?? slug),
      onWallet: () => {
        this.closeModal();
        this.openWallet();
      },
    });
  }
  private toggleCoins() {
    if (this.$('#u-modal').classList.contains('on')) {
      this.closeModal();
      return;
    }
    this.openCoins();
  }
  private openCoins(tab?: CoinsTab) {
    const card = this.openModal('<div class="c-panel"></div>');
    coinsPanel(card.querySelector<HTMLElement>('.c-panel')!, this.w, {
      tab,
      purse: this.purse,
      make: id => this.pay(id, RECIPES[id], () => craft(this.w, id)),
      onWallet: this.dexOptions.onWallet,
      funds: () => (this.funds?.id === loadWallet()?.id ? this.funds : null),
      onMine: () => {
        this.closeModal();
        this.openMine();
      },
      onDex: () => {
        this.closeModal();
        this.openDex();
      },
    });
  }
  private toggleDex() {
    if (this.$('#u-modal').classList.contains('on')) {
      this.closeModal();
      return;
    }
    this.openDex();
  }
  /** paquetes de STAR en USDC: abre el DEX con el cambio ya escrito, a precio de mercado */
  private buyStar(usdc: number) {
    this.swapTo('USDC', 'STAR', String(usdc));
  }
  private swapTo(from: Asset, to: Asset, amount: string) {
    Object.assign(this.swap, { from, to, amount });
    this.closeModal();
    this.openDex();
  }
  private openDex() {
    this.stopSeen('swap');
    const card = this.openModal(
      `<div class="dx-panel"><h2>${tr('Cambiar monedas')}</h2><p class="u-lead">${tr('Eliges, confirmas con tu huella y en segundos está en tu wallet. El cambio lo hace Soroswap, un mercado abierto de Stellar.')}</p><div data-box></div></div>`,
    );
    dexBox(card.querySelector<HTMLElement>('[data-box]')!, this.swap, this.dexOptions);
  }
  private openBridge() {
    this.closeModal();
    const card = this.openModal('<div class="w-panel b-panel"></div>');
    this.stopPanel = bridgePanel(card.querySelector<HTMLElement>('.b-panel')!, {
      onBack: () => {
        this.closeModal();
        this.openWallet();
      },
      onBuy: usdc => this.buyStar(usdc),
      onSwap: () => this.swapTo('XLM', 'USDC', '50'),
      onDone: () => {
        this.toast(tr('Tu USDC ya está en Stellar'), 'good');
        void this.readFunds();
      },
    });
  }
  private stopPanel: (() => void) | null = null;
  /** llegaron a la wallet premios que habían quedado pendientes */
  prized(text: string) {
    this.toast(text, 'good');
    void this.readFunds();
  }
  warn(text: string) {
    this.toast(text, 'bad');
  }

  private funds: Funds | null = null;
  private fundsAt = 0;
  /** lee de Stellar los fondos de la wallet; si la red falla se queda lo último que se leyó */
  private async readFunds() {
    const w = loadWallet();
    this.fundsAt = Date.now();
    if (!w?.funded) return;
    try {
      const f = await (await import('../chain/dex')).readFunds(w.id);
      if (loadWallet()?.id !== w.id) return;
      this.funds = f;
      if (this.root.isConnected) {
        this.showWallet();
        this.update();
      }
    } catch {
      /* sin red */
    }
  }

  /** botón de la barra: los fondos del jugador en testnet o la invitación a crear su wallet */
  private showWallet() {
    const w = loadWallet(),
      b = this.$('#u-wal'),
      f = this.funds?.id === w?.id ? this.funds : null;
    const n = (x: number) => x.toLocaleString(LOCALE, { maximumFractionDigits: 2 });
    b.innerHTML = !w
      ? `<b>${tr('Crear wallet')}</b><small>${tr('Gratis, con tu huella')}</small>`
      : !w.funded
        ? `<b>${tr('Reclama tus XLM')}</b><small>${short(w.id)}</small>`
        : `<b>${f ? n(f.coins.XLM) : '…'} <em>XLM</em> <span class="ut-usdc">${f ? n(f.coins.USDC) : '…'} <em>USDC</em></span></b><small>${short(w.id)} · ${canPlayOnChain(w) ? tr('testnet') : tr('abre tu sesión')}</small>`;
    b.classList.toggle('todo', !canPlayOnChain(w));
    b.title = !w
      ? tr('Crea tu wallet con passkey')
      : canPlayOnChain(w)
        ? tr('Tu wallet, con la sesión de juego abierta')
        : tr('Termina de preparar tu wallet');
  }
  /** wallet con passkey; si viene de un planeta, al terminar empieza esa batalla */
  openWallet(target: Star | null = null) {
    const card = this.openModal('<div class="w-panel"></div>');
    walletPanel(card.querySelector<HTMLElement>('.w-panel')!, {
      pilot: `${tr('Piloto de {0}', factionOf(this.w.faction)?.name ?? 'Stellar')}`,
      battle: target ? (this.atlas?.projects[target.index]?.n ?? null) : null,
      onChange: () => {
        this.showWallet();
        void this.readFunds();
        this.ev.onWallet();
      },
      onPlay: () => {
        this.closeModal();
        if (target) this.conquer(target, false, this.stake, this.coin);
      },
      onBridge: () => this.openBridge(),
      onSwap: () => {
        this.closeModal();
        this.openDex();
      },
      onSkip: () => this.closeModal(),
      onPractice: () => {
        this.closeModal();
        if (target) this.conquer(target, true);
      },
    });
  }

  private chooseSide() {
    const m = this.openModal(`<h2>${tr('Elige tu bando')}</h2>
      <p class="u-lead">${tr('Cada planeta es un proyecto real de Stellar. Vuela hasta uno, gana la batalla y será de tu bando.')}</p>
      <div class="u-sides">${FACTIONS.map(f => `<button data-side="${f.id}" style="--f:${f.color}"><img src="${COMMANDERS[f.id].img}" alt=""><b>${f.name}</b><span>${f.motto}</span></button>`).join('')}</div>
      <p class="u-note">${tr('El mapa es el mismo para todos y vive en Stellar (testnet, la red de pruebas: no usa dinero real). El reparto inicial de planetas es simulado.')}</p>`);
    m.querySelectorAll<HTMLButtonElement>('[data-side]').forEach(b =>
      b.addEventListener('click', async () => {
        const first = !this.w.faction,
          mine = loadWallet()?.faction;
        if (mine !== undefined && FACTIONS[mine].id !== b.dataset.side) {
          this.toast(`${tr('Tu wallet ya juega con {0} en Stellar', FACTIONS[mine].name)}`, 'bad');
          return;
        }
        const side = b.dataset.side as FactionId,
          changed = side !== this.w.faction,
          teach = first ? !guideDone('universe') : !!this.guide?.active;
        this.act(chooseFaction(this.w, side));
        this.closeModal();
        this.setGalaxy(this.galaxy);
        if (changed) {
          this.ev.setFrozen(true);
          await playIntro(side);
          this.ev.setFrozen(false);
        }
        if (teach) this.openStart();
      }),
    );
  }

  toggleObservatory() {
    if (!this.atlas) return;
    const m = this.$('#u-modal');
    if (m.classList.contains('on')) {
      this.closeModal();
      return;
    }
    const root = this.openModal(observatoryHtml(this.atlas, this.w.visited?.length ?? 0));
    const card = root.querySelector<HTMLElement>('.u-card')!;
    card.classList.add('wide');
    wireObservatory(card, (kind, index) => {
      this.closeModal();
      this.ev.onFlyToStar(kind, index);
    });
  }

  private tabs(ids: string[], labels: string[]): string {
    if (!ids.includes(this.tab)) this.tab = ids[0];
    return `<div class="u-tabs">${ids.map((id, i) => `<button data-tab="${id}" class="${id === this.tab ? 'on' : ''}">${labels[i]}</button>`).join('')}</div>`;
  }

  private wire(n: WorldNode) {
    const p = this.panel;
    p.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b =>
      b.addEventListener('click', () => {
        this.tab = b.dataset.tab!;
        this.renderPanel();
      }),
    );
    p.querySelectorAll<HTMLButtonElement>('[data-quiz]').forEach(b =>
      b.addEventListener('click', () => {
        if (Number(b.dataset.quiz) === n.quiz!.answer) this.act(discover(this.w, n.id, n.reward!));
        else {
          b.classList.add('wrong');
          this.toast(tr('No es esa. Vuelve a leer la descripción.'), 'bad');
        }
      }),
    );
    p.querySelector('[data-lend]')?.addEventListener('click', () => this.openBlend());
    p.querySelector('[data-land]')?.addEventListener('click', () => this.ev.onLand(n.id));
    const box = p.querySelector<HTMLElement>('#dx-box');
    if (box) dexBox(box, this.swap, this.dexOptions);
    p.querySelectorAll<HTMLButtonElement>('[data-shop]').forEach(b =>
      b.addEventListener(
        'click',
        () =>
          void this.pay(b.dataset.shop!, { STAR: itemDef(b.dataset.shop!).price }, () =>
            buyFromShop(this.w, b.dataset.shop!),
          ),
      ),
    );
    p.querySelectorAll<HTMLButtonElement>('[data-pack]').forEach(b =>
      b.addEventListener('click', () => this.buyStar(Number(b.dataset.pack))),
    );
    p.querySelector('[data-ships]')?.addEventListener('click', () => this.openShips());
    p.querySelector('[data-bring]')?.addEventListener('click', () => {
      if (loadWallet()?.funded) this.openBridge();
      else this.openWallet();
    });
    p.querySelectorAll<HTMLButtonElement>('[data-buyl]').forEach(b =>
      b.addEventListener('click', () => {
        const l = this.w.listings.find(x => x.id === Number(b.dataset.buyl));
        if (l) void this.pay(l.item, { STAR: l.price }, () => buyListing(this.w, l.id));
      }),
    );
    p.querySelectorAll<HTMLButtonElement>('[data-cancel]').forEach(b =>
      b.addEventListener('click', () => this.act(cancelListing(this.w, Number(b.dataset.cancel)))),
    );
    p.querySelectorAll<HTMLButtonElement>('[data-list]').forEach(b =>
      b.addEventListener('click', () => {
        const price = Number(p.querySelector<HTMLInputElement>(`[data-price="${b.dataset.list}"]`)!.value);
        this.act(listItem(this.w, b.dataset.list!, price));
      }),
    );
    p.querySelectorAll<HTMLButtonElement>('[data-fill]').forEach(b =>
      b.addEventListener('click', () => {
        const o = this.w.orders.find(x => x.id === Number(b.dataset.fill));
        if (o) void this.pay('encargo', { [o.want]: o.amount }, () => fulfillOrder(this.w, o.id));
      }),
    );
    p.querySelectorAll<HTMLButtonElement>('[data-source]').forEach(b =>
      b.addEventListener('click', () => {
        if (this.act(sourceAndFulfill(this.w, Number(b.dataset.source)))) this.quoting = null;
      }),
    );
    p.querySelectorAll<HTMLButtonElement>('[data-quote]').forEach(b =>
      b.addEventListener('click', () => {
        this.quoting = b.dataset.quote ? Number(b.dataset.quote) : null;
        this.renderPanel();
      }),
    );
    p.querySelector('#u-launch')?.addEventListener('click', () =>
      this.ev.onLaunch(this.w.sectors.find(x => x.id === n.sector)!),
    );
    p.querySelector('#u-open-obs')?.addEventListener('click', () => this.toggleObservatory());
  }

  // ---------- modales ----------

  private closeModal() {
    this.stopPanel?.();
    this.stopPanel = null;
    const m = this.$('#u-modal');
    m.classList.remove('on');
    m.innerHTML = '';
    if (this.fundsAt) void this.readFunds(); // apostar, construir o traer USDC mueve los fondos
    this.ev.setFrozen(false);
  }

  private openModal(html: string) {
    const m = this.$('#u-modal');
    m.innerHTML = `<div class="u-card"><div class="sh-bar"><button class="u-x" aria-label="${tr('Cerrar')}">×</button></div>${html}</div>`;
    m.classList.add('on');
    m.querySelector('.u-x')!.addEventListener('click', () => this.closeModal());
    m.onpointerdown = e => {
      if (e.target === m) this.closeModal();
    };
    // deslizar la hoja hacia abajo la cierra
    const card = m.querySelector<HTMLElement>('.u-card')!,
      bar = m.querySelector<HTMLElement>('.sh-bar')!;
    bar.addEventListener('pointerdown', e => {
      if ((e.target as HTMLElement).closest('button')) return;
      const y0 = e.clientY;
      let dy = 0;
      bar.setPointerCapture(e.pointerId);
      card.classList.add('drag');
      const move = (q: PointerEvent) => {
        dy = Math.max(0, q.clientY - y0);
        card.style.transform = `translateY(${dy}px)`;
      };
      const end = () => {
        bar.removeEventListener('pointermove', move);
        card.classList.remove('drag');
        card.style.transform = '';
        if (dy > 110) this.closeModal();
      };
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', end, { once: true });
      bar.addEventListener('pointercancel', end, { once: true });
    });
    this.ev.setFrozen(true);
    return m;
  }

  private toggleInventory() {
    if (this.$('#u-modal').classList.contains('on')) {
      this.closeModal();
      return;
    }
    this.renderInventory();
  }

  private renderInventory() {
    const owned = Object.entries(this.w.inventory).filter(([, n]) => n > 0);
    const slots = Array.from({ length: MAX_LOADOUT }, (_, i) => {
      const id = this.w.loadout[i];
      return `<div class="u-slot ${id ? 'full' : ''}">${id ? `${esc(itemDef(id).name)}<button data-unload="${i}">×</button>` : tr('vacío')}</div>`;
    }).join('');
    const m = this.openModal(`<h2>${tr('Inventario')}</h2>${amounts(this.purse)}
      <h4>${tr('Tu nave')}</h4><div class="u-row"><div><b>${shipDef(this.w.ship).name}</b><small>${shipDef(this.w.ship).desc}</small></div><button data-ships>${tr('Ver naves')}</button></div>
      <h4>${tr('Carga de la próxima partida')} <small>${tr('(se quema al despegar, como Vault.open)')}</small></h4><div class="u-slots">${slots}</div>
      <h4>${tr('Tus ítems')}</h4>${
        owned.length
          ? owned
              .map(([id, n]) => {
                const d = itemDef(id);
                const action =
                  d.category === 'skin'
                    ? `<button data-equip="${id}">${this.w.skin === id ? tr('Quitar') : tr('Equipar')}</button>`
                    : `<button data-load="${id}">${tr('Cargar')}</button>`;
                return `<div class="u-row"><div><b>${d.color ? `<i class="u-sw" style="background:${d.color}"></i>` : ''}${esc(d.name)} ×${n}</b><small>${esc(d.desc)}</small></div>${action}</div>`;
              })
              .join('')
          : `<p class="u-note">${tr('Aún no tienes ítems. Fabrícalos con tus recursos en «Monedas» o cómpralos con STAR en el Mercado de la Armería.')}</p>`
      }
      <h4>${tr('Economía')}</h4><p class="u-note">${tr('Swaps: {0} · Encargos: {1} · Victorias: {2} · Derrotas: {3} · STAR quemados: {4}', this.w.stats.swaps, this.w.stats.orders, this.w.stats.wins, this.w.stats.losses, fmt(this.w.stats.burned))}</p>`);
    const rerender = (r: Result) => {
      this.toast(r.msg, r.ok ? 'good' : 'bad');
      if (r.ok) this.ev.onChange();
      this.update();
      this.renderInventory();
    };
    m.querySelector('[data-ships]')?.addEventListener('click', () => this.openShips());
    m.querySelectorAll<HTMLButtonElement>('[data-equip]').forEach(b =>
      b.addEventListener('click', () =>
        rerender(equipSkin(this.w, this.w.skin === b.dataset.equip ? null : b.dataset.equip!)),
      ),
    );
    m.querySelectorAll<HTMLButtonElement>('[data-load]').forEach(b =>
      b.addEventListener('click', () => rerender(addToLoadout(this.w, b.dataset.load!))),
    );
    m.querySelectorAll<HTMLButtonElement>('[data-unload]').forEach(b =>
      b.addEventListener('click', () => rerender(removeFromLoadout(this.w, Number(b.dataset.unload)))),
    );
  }

  private toggleHelp() {
    if (this.$('#u-modal').classList.contains('on')) {
      this.closeModal();
      return;
    }
    const m = this.openModal(`<h2>${tr('Cómo se juega')}</h2>
      <div class="u-help">
        <div><b>${tr('Vuela')}</b><p>${tr('Pulsa un planeta y la nave va sola. También puedes pilotarla: W avanza, A y D giran, con dos dedos en el trackpad o arrastrando el ratón miras y apuntas, Espacio sube, C baja, Shift es el turbo y V cambia entre cabina, detrás de la nave y mapa. Con la tecla E sueltas exploradores que encuentran planetas por conquistar.')}</p></div>
        <div><b>${tr('Conquista')}</b><p>${tr('En la ficha del planeta pulsa «Conquistar este planeta». La batalla dura de 3 a 5 minutos; si ganas, pasa a tu bando.')}</p></div>
        <div><b>${tr('Descubre')}</b><p>${tr('Las estaciones explican cómo funciona Stellar. Responde su pregunta y cobra la recompensa.')}</p></div>
        <div><b>${tr('Apuesta, si quieres')}</b><p>${tr('En las batallas cortas puedes jugarte XLM o USDC de prueba a que ganas, o pronosticar las de otros en «Pronósticos». No hace falta para jugar.')}</p></div>
        <div><b>${tr('Explora el ecosistema')}</b><p>${tr('Busca cualquier proyecto con la tecla / y abre el Observatorio Raven con la O: financiación, auditorías, stablecoins y hackathons de Stellar.')}</p></div>
        <div><b>${tr('Comercia')}</b><p>${tr('Con la tecla X abres el DEX y con la M ves tus monedas y fabricas escuadras. En el Puerto Comercial, del Cúmulo de Pagos, las estaciones pagan de más por tus recursos.')}</p></div>
      </div>
      <p class="u-note">${tr('Las conquistas y sus premios, los duelos, el DEX, las compras con tu wallet y los recursos de tus planetas viven en Stellar testnet. Los ítems, los encargos y la Guerra total se juegan en este navegador. Nada tiene valor real.')}</p>
      ${soundSwitches()}
      <div class="u-foot"><button class="u-cta" id="u-go">${tr('A volar')}</button><button class="u-btn" id="u-tour">${tr('Repetir tutorial')}</button>${MARKET ? `<button class="u-btn" id="u-route-go">${tr('Ruta de prueba')}</button>` : ''}<button class="u-btn" id="u-side">${tr('Cambiar de bando')}</button>${langButton('u-btn')}</div>`);
    wireLang(m);
    m.querySelector('#u-go')!.addEventListener('click', () => this.closeModal());
    m.querySelector('#u-tour')!.addEventListener('click', () => {
      this.closeModal();
      resetGuides();
      this.ev.onLesson();
      this.startGuide();
    });
    m.querySelector('#u-side')!.addEventListener('click', () => this.chooseSide());
    m.querySelector('#u-route-go')?.addEventListener('click', () => this.openRoute());
  }

  destroy() {
    clearTimeout(this.arrival);
    window.removeEventListener('keydown', this.keyHandler);
    window.removeEventListener('pointerdown', this.outside);
    this.guide?.destroy();
    this.root.remove();
  }
}
