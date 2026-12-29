// Controlador de Conquista: arrastrar para mandar flotas, panel de mejoras, tutorial del comandante y final.
import { esc } from '../ui/esc';
import { soundButton } from '../ui/audio';
import { LOCALE, tr } from '../i18n';
import { COMMANDERS, Guide, guideDone } from '../ui/guide';
import { FACTIONS, type FactionId } from '../world/factions';
import './conquest.css';
import type { SpaceScene } from '../render/scene';
import { think, type Level } from './ai';
import { assignProjects, type Place, type Project } from './projects';
import { LAYOUTS, TRAIT_INFO } from './maps';
import {
  apply,
  attackPower,
  canAfford,
  capOf,
  COST,
  createState,
  defensePower,
  ENERGY,
  LEDGER_TICKS,
  MATCH_LEDGERS,
  NEUTRAL,
  step,
  TICK_HZ,
  total,
  type Building,
  type Command,
  type LoggedCommand,
  type Planet,
  type Special,
  type State,
} from './sim';
import { setTeamColors } from './models';
import type { World } from './planet';
import { Finale, type Ending } from './finale';
import { Opening } from './opening';
import { falls, outlook, type Outlook } from './outlook';
import { ConquestView, progress, type Shot } from './view';

const ME = 0;
const money = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${n}`);
/** proyectos cuya web ya abrió el jugador; se guardan en este navegador */
const MET = 'stellar-conquer.met',
  visit = new Set<string>();
const met = (): Set<string> => {
  try {
    return new Set([...visit, ...(JSON.parse(localStorage.getItem(MET) ?? '[]') as string[])]);
  } catch {
    return visit;
  }
};
const meet = (slug: string) => {
  visit.add(slug);
  try {
    localStorage.setItem(MET, JSON.stringify([...met()]));
  } catch {
    /* sin almacenamiento: vale mientras dure la visita */
  }
};
/** la web del proyecto, si respondió la última vez que se comprobó */
const linkOf = (p: Project) => (p.web && !p.down ? p.web : null);
const OPTIONS: { id: Building | Special; key: string; name: string; what: string }[] = [
  { id: 'mine', key: '1', name: tr('Mina'), what: tr('Mucha más energía') },
  { id: 'yard', key: '2', name: tr('Astillero'), what: tr('Naves casi al doble de rápido') },
  { id: 'shield', key: '3', name: tr('Escudo'), what: tr('Resiste el doble a los cazas') },
  { id: 'bomber', key: '4', name: tr('Bombardero'), what: tr('Atraviesa escudos') },
  { id: 'flagship', key: '5', name: tr('Nave insignia'), what: tr('Vale por 20 cazas') },
];
const isBuilding = (id: string): id is Building => id === 'mine' || id === 'yard' || id === 'shield';

/** batalla por un planeta del Universo: qué proyecto está en juego, los bandos y qué pasa al ganar */
export interface Siege {
  project: Project;
  world: World;
  me: { id: FactionId; name: string; color: string };
  foe: { name: string; color: string };
  /** true si la batalla está abierta en el contrato; false = práctica, sin conexión con Stellar */
  onChain: boolean;
  /** hay monedas apostadas: se juega sin ayuda */
  staked?: boolean;
  /** guarda la conquista. En la red tarda unos segundos: el contrato repite la batalla con las órdenes del jugador */
  onWin(
    log: LoggedCommand[],
    seed: number,
    /** el contrato ya dio la victoria; falta cobrar y extraer */ confirmed: (ledger: number) => void,
  ): Promise<{ text: string; url?: string }>;
}

const PINCH = 'stellar-conquer.pinch',
  JOINT = 'stellar-conquer.joint';
/** golpe final: ticks antes de llegar al Núcleo rival en que empieza, y a qué velocidad se ve */
const STRIKE_TICKS = 12,
  STRIKE_RATE = 0.36;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class ConquestGame {
  readonly state: State;
  private view: ConquestView;
  private places: Place[];
  private el: HTMLDivElement;
  private labels: HTMLDivElement[] = [];
  private tags: HTMLDivElement[] = [];
  private selected: number | null = null;
  /** `also`: planetas propios por los que pasó el dedo; atacan juntos */
  private drag: { from: Planet; also: Planet[]; x: number; y: number; moved: boolean } | null = null;
  /** planeta bajo el ratón, para enseñar qué pasaría */
  private hover: Planet | null = null;
  private opening: Opening | null = null;
  private strike: { fleet: number; from: Shot; t: number } | null = null;
  /** dedos sobre la escena: con dos se acerca y se mueve el mapa */
  private fingers = new Map<number, { x: number; y: number }>();
  /** toque pendiente: la orden se da al levantar el dedo, por si era el primero de un pellizco */
  private tap: { target: Planet | null; x: number; y: number; moved: boolean } | null = null;
  private percent: 50 | 100 = 50;
  private acc = 0;
  private paused = false;
  private ended = false;
  private finale: Finale | null = null;
  private panelKey = '';
  private abort = new AbortController();
  private canvas: HTMLCanvasElement;

  constructor(
    private host: HTMLElement,
    space: SpaceScene,
    private level: Level,
    projects: Project[],
    seed: number,
    private onExit: (again: boolean, won: boolean) => void,
    private siege: Siege | null = null,
    private side?: FactionId,
    resume: State | null = null,
    map = 0,
  ) {
    this.state = resume ?? createState(seed, map);
    this.helper = COMMANDERS[siege?.me.id ?? side ?? 'nova'].name;
    if (siege) setTeamColors(siege.me.color, siege.foe.color);
    this.places = assignProjects(this.state, projects, siege ?? undefined);
    this.view = new ConquestView(
      space,
      this.state,
      this.places.map(p => p.world),
    );
    this.canvas = space.renderer.domElement;
    const thumbs = ConquestView.thumbnails();
    this.el = document.createElement('div');
    this.el.className = 'cq';
    if (siege) {
      this.el.style.setProperty('--me', siege.me.color);
      this.el.style.setProperty('--foe', siege.foe.color);
    }
    this.el.innerHTML = `
      <div class="cq-tags"></div>
      <header class="cq-top">
        <div class="cq-energy" title="${tr('Energía: paga edificios y naves especiales')}"><i></i><b id="cq-energy">0</b><span>${tr('energía')}</span></div>
        <div class="cq-score"><b class="me" id="cq-me">1</b><div class="cq-bar"><i id="cq-bar-me"></i><i id="cq-bar-foe"></i></div><b class="foe" id="cq-foe">1</b></div>
        <div class="cq-right"><div class="cq-time"><b id="cq-time">5:00</b><span id="cq-ledger">${tr('ledger 0/{0}', MATCH_LEDGERS)}</span></div>
          ${siege?.staked ? '' : `<button class="cq-aid" id="cq-aid" aria-pressed="false" title="${tr('Tu comandante da las órdenes por ti. Puedes seguir jugando a la vez o quitarlo cuando quieras')}"><i></i>${tr('Ayuda de {0}', this.helper)}</button>`}${soundButton('cq-icon')}<button class="cq-icon" id="cq-pause" aria-label="${tr('Pausar')}">❚❚</button><button class="cq-icon" id="cq-exit" aria-label="${tr('Salir')}">✕</button></div>
      </header>
      <button class="cq-all" id="cq-all" hidden>${tr('Ver todo el mapa')}</button>
      <div class="cq-odds" id="cq-odds" hidden></div>
      <div class="cq-strike" aria-hidden="true"><i class="fn-bar top"></i><i class="fn-bar low"></i><b>${tr('Golpe final')}</b></div>
      <div class="cq-toast" id="cq-toast" role="status"></div>
      <footer class="cq-panel" id="cq-panel" hidden>
        <div class="cq-info" id="cq-info"></div>
        <div class="cq-actions">${OPTIONS.map(o => `<button data-id="${o.id}"><img src="${thumbs[o.id]}" alt=""><kbd>${o.key}</kbd><strong>${o.name}</strong><small>${o.what}</small><em>${COST[o.id]}</em></button>`).join('')}</div>
        <div class="cq-send" role="group" aria-label="${tr('Cuántas naves mandar')}"><span>${tr('Mandar')}</span><button data-p="50" class="on">${tr('Mitad')}</button><button data-p="100">${tr('Todas')}</button></div>
      </footer>`;
    if (siege && !siege.onChain)
      this.el.insertAdjacentHTML(
        'beforeend',
        `<div class="cq-practice">${tr('Práctica: el planeta solo cambia en este navegador')}</div>`,
      );
    host.appendChild(this.el);
    const tags = this.$('.cq-tags');
    for (const p of this.state.planets) {
      const l = document.createElement('div');
      l.className = 'cq-label';
      l.innerHTML = `<b></b><u hidden></u><span>${p.trait ? `<i class="cq-t ${p.trait}">${TRAIT_INFO[p.trait].name}</i> ` : ''}${esc(this.places[p.id].name)}</span>`;
      tags.appendChild(l);
      this.labels.push(l);
    }
    this.bind();
    const begin = () => {
      this.opening = null;
      if (!resume)
        this.el.insertAdjacentHTML(
          'beforeend',
          `<div class="cq-map"><b>${LAYOUTS[map].name}</b><span>${LAYOUTS[map].hint}</span></div>`,
        );
      if (!guideDone('battle')) this.startGuide(siege?.me.id ?? side);
      else this.tellPinch();
    };
    if (resume || calm()) begin();
    else
      this.opening = new Opening(
        this.el,
        this.view,
        this.state,
        {
          me: siege?.me.name ?? FACTIONS.find(f => f.id === side)?.name ?? tr('Tu bando'),
          foe: siege?.foe.name ?? tr('El rival'),
        },
        begin,
      );
  }

  private $<T extends HTMLElement = HTMLElement>(q: string) {
    return this.el.querySelector<T>(q)!;
  }

  /** dos dedos acercan y mueven el mapa; uno solo, desde un hueco, lo mueve si ya está de cerca */
  private slide(e: PointerEvent) {
    const was = this.fingers.get(e.pointerId);
    if (!was || this.ended) return;
    const now = { x: e.offsetX, y: e.offsetY },
      other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const mid = (a: typeof now) => ({ x: (a.x + other.x) / 2, y: (a.y + other.y) / 2 }),
        far = (a: typeof now) => Math.max(20, Math.hypot(a.x - other.x, a.y - other.y));
      this.view.grab(mid(was), mid(now), far(now) / far(was));
    } else if (this.tap) {
      const t = this.tap;
      if (Math.hypot(now.x - t.x, now.y - t.y) > 9) t.moved = true;
      if (t.moved && this.view.closeness > 1.02) this.view.grab(was, now);
    }
    this.fingers.set(e.pointerId, now);
  }

  private bind() {
    const o = { signal: this.abort.signal };
    this.canvas.style.touchAction = 'none';
    this.canvas.addEventListener(
      'pointerdown',
      e => {
        if (this.ended || this.opening || this.strike || e.button > 0) return;
        this.fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
        this.canvas.setPointerCapture(e.pointerId);
        if (this.fingers.size > 1) {
          this.drag = this.tap = null;
          return;
        }
        const p = this.view.pick(e.offsetX, e.offsetY, this.state);
        if (p?.owner === ME) this.drag = { from: p, also: [], x: e.offsetX, y: e.offsetY, moved: false };
        else this.tap = { target: p, x: e.offsetX, y: e.offsetY, moved: false };
      },
      o,
    );
    this.canvas.addEventListener(
      'pointermove',
      e => {
        const over = this.view.pick(e.offsetX, e.offsetY, this.state);
        this.canvas.style.cursor = over ? 'pointer' : 'default';
        this.hover = e.pointerType === 'mouse' ? over : null;
        this.slide(e);
        const d = this.drag;
        if (!d) return;
        if (Math.hypot(e.offsetX - d.x, e.offsetY - d.y) > 9) d.moved = true;
        d.x = d.moved ? e.offsetX : d.x;
        d.y = d.moved ? e.offsetY : d.y;
        // hay que pasar por encima, no cerca: así nadie se suma sin querer
        const join = d.moved && this.view.pick(e.offsetX, e.offsetY, this.state, 1);
        if (join && join !== d.from && join.owner === ME && !d.also.includes(join)) {
          d.also.push(join);
          navigator.vibrate?.(12);
        }
      },
      o,
    );
    this.canvas.addEventListener(
      'pointerup',
      e => {
        const d = this.drag,
          t = this.tap;
        this.fingers.delete(e.pointerId);
        this.drag = this.tap = null;
        if (t && !t.moved && !this.ended) {
          const p = t.target;
          if (p && this.selected !== null && this.state.planets[this.selected].owner === ME)
            this.send(this.selected, p);
          else this.selected = p?.id ?? null;
        }
        if (!d || this.ended) return;
        const p = this.view.pick(e.offsetX, e.offsetY, this.state);
        if (d.moved) {
          if (p) this.sendAll([d.from, ...d.also], p);
        } else this.selected = d.from.id;
      },
      o,
    );
    this.canvas.addEventListener(
      'pointercancel',
      e => {
        this.fingers.delete(e.pointerId);
        this.drag = this.tap = null;
      },
      o,
    );
    this.el.addEventListener(
      'click',
      e => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
        if (!b) return;
        if (b.dataset.id) this.buy(b.dataset.id as Building | Special);
        if (b.dataset.p) this.setPercent(Number(b.dataset.p) as 50 | 100);
        if (b.id === 'cq-pause') this.togglePause();
        if (b.id === 'cq-all') this.view.showAll();
        if (b.id === 'cq-aid') this.toggleAid(b);
        if (b.id === 'cq-exit') this.onExit(false, this.state.winner === ME && (!this.siege || this.settled));
        if (b.id === 'cq-again') this.onExit(true, false);
      },
      o,
    );
    addEventListener(
      'keydown',
      e => {
        const opt = OPTIONS.find(x => x.key === e.key);
        if (opt) this.buy(opt.id);
        else if (e.key === 'q' || e.key === 'Q') this.setPercent(this.percent === 50 ? 100 : 50);
        else if (e.key === 'p' || e.key === 'P') this.togglePause();
        else if (e.key === 'Escape') this.selected = null;
      },
      o,
    );
  }

  /** en pausa o terminada: no hace falta dibujar a toda velocidad */
  get resting() {
    return this.halted || !!this.finale?.resting;
  }
  private togglePause() {
    if (this.ended) return;
    this.paused = !this.paused;
    this.$('#cq-pause').textContent = this.paused ? '▶' : '❚❚';
    this.toast(this.paused ? tr('En pausa') : tr('Sigue la partida'));
  }
  private helper: string;
  /** el comandante juega por el piloto: órdenes normales, iguales a las suyas, que el contrato repite como cualquier otra */
  private aided = false;
  private toggleAid(b: HTMLElement) {
    if (this.ended) return;
    this.aided = !this.aided;
    b.setAttribute('aria-pressed', String(this.aided));
    this.toast(this.aided ? tr('{0} da las órdenes. Tú puedes seguir jugando', this.helper) : tr('Ahora mandas tú'));
  }
  private setPercent(p: 50 | 100) {
    this.percent = p;
    this.el.querySelectorAll<HTMLElement>('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === String(p)));
  }
  private order(cmd: Command) {
    return !this.halted && !this.ended && apply(this.state, ME, cmd);
  }

  private send(from: number, to: Planet) {
    if (this.halted) {
      this.toast(this.paused ? tr('La partida está en pausa') : tr('Pulsa «Siguiente» para seguir'));
      return;
    }
    if (this.order({ kind: 'send', from, to: to.id, percent: this.percent })) this.selected = from;
    else this.toast(tr('Ese planeta no tiene naves para mandar'));
  }
  /** ataque conjunto: cada planeta manda su flota; si se suelta sobre uno propio, los demás lo refuerzan */
  private sendAll(from: Planet[], to: Planet) {
    const all = from.filter(p => p !== to && p.owner === ME);
    if (all.length < 2) {
      if (all.length) this.send(all[0].id, to);
      return;
    }
    if (this.halted) return this.send(all[0].id, to);
    const sent = all.filter(p => this.order({ kind: 'send', from: p.id, to: to.id, percent: this.percent }));
    if (!sent.length) return this.toast(tr('Esos planetas no tienen naves para mandar'));
    this.selected = null;
    if (sent.length > 1) {
      this.tellOnce(JOINT);
      this.toast(tr('Ataque conjunto: {0} flotas', sent.length));
    }
  }
  private buy(id: Building | Special) {
    if (this.selected === null || this.ended) return;
    const p = this.state.planets[this.selected];
    if (p.owner !== ME) return;
    if (this.halted) {
      this.toast(this.paused ? tr('La partida está en pausa') : tr('Pulsa «Siguiente» para seguir'));
      return;
    }
    if (isBuilding(id) && p.building === id) {
      this.toast(tr('Ya está construido aquí'));
      return;
    }
    if (!canAfford(this.state, ME, id)) {
      this.toast(`${tr('Faltan {0} de energía', COST[id] - Math.floor(this.state.energy[ME] / ENERGY))}`);
      return;
    }
    this.order(
      isBuilding(id) ? { kind: 'build', planet: p.id, building: id } : { kind: 'train', planet: p.id, unit: id },
    );
  }

  private guide: Guide | null = null;
  /** detenida mientras el jugador decide si sale */
  waiting = false;
  /** ya hay resultado: no queda nada que guardar */
  get over() {
    return this.ended;
  }
  /** la partida está detenida: por el jugador o porque el comandante está explicando */
  private get halted() {
    return this.paused || this.waiting || !!this.opening || !!this.guide?.holding;
  }
  private startGuide(side: FactionId | undefined) {
    const s = this.state,
      core = (side: number) => s.planets.find(p => p.owner === side) ?? s.planets[0];
    const at = (p: Planet) => {
        const { x, z } = this.view.spot(p);
        return this.view.screen(x, 0, z);
      },
      around = (p: Planet) => {
        const c = at(p),
          l = this.view.labelAt(p);
        return { x: c.x, y: c.y, r: Math.hypot(l.x - c.x, l.y - c.y) * 1.5 };
      };
    const mine = (kind: 'send' | 'build') => s.log.some(l => l.side === ME && l.cmd.kind === kind);
    // el planeta libre más cercano que caería con lo que hay ahora
    const easy = () => {
      const c = core(ME);
      return s.planets
        .filter(p => p.owner === NEUTRAL && this.forecast(c, p))
        .sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
    };
    this.guide = new Guide(this.host, 'battle', side, [
      {
        say: tr('Este es tu Núcleo. Fabrica naves solo, y el número dice cuántas tienes.'),
        hold: true,
        target: () => around(core(ME)),
      },
      {
        say: tr(
          'Arrastra desde tu Núcleo hasta un planeta libre. Necesitas más naves que su número: te marco uno fácil.',
        ),
        done: () => mine('send'),
        drag: () => {
          const p = this.drag ? null : easy();
          return p ? [at(core(ME)), at(p)] : null;
        },
      },
      {
        say: tr('¡Van en camino! Ahora toca un planeta tuyo y construye una Mina, para ganar energía más rápido.'),
        done: () => mine('build'),
        target: () =>
          this.selected !== null && s.planets[this.selected].owner === ME
            ? this.$('[data-id="mine"]')
            : around(core(ME)),
      },
      {
        say: tr(
          'Abajo eliges si mandas la mitad de tus naves o todas. Con más energía, los bombarderos atraviesan escudos.',
        ),
        hold: true,
        target: () => this.el.querySelector('.cq-send'),
      },
      {
        say: tr('Junta tu flota y conquista el Núcleo rival antes de que se acabe el tiempo. ¡Así ganas!'),
        hold: true,
        enter: () => {
          this.selected = null;
        },
        target: () => around(core(1)),
      },
    ]);
  }
  /** en el teléfono, una sola vez: se puede acercar el mapa */
  private tellPinch() {
    if (!matchMedia('(pointer: coarse)').matches || !this.tellOnce(PINCH)) return;
    const t = window.setTimeout(() => this.toast(tr('Pellizca con dos dedos para acercarte')), 6000);
    this.abort.signal.addEventListener('abort', () => clearTimeout(t));
  }
  /** true solo la primera vez en este navegador */
  private tellOnce(key: string) {
    try {
      if (localStorage.getItem(key)) return false;
      localStorage.setItem(key, '1');
      return true;
    } catch {
      return false;
    }
  }
  /** con tres planetas propios ya sirve atacar en grupo: se cuenta una vez, si no se ha descubierto */
  private tellJoint() {
    if (!guideDone('battle') || this.state.tick % 20 || this.state.planets.filter(p => p.owner === ME).length < 3)
      return;
    if (this.tellOnce(JOINT)) this.toast(tr('Arrastra por varios planetas tuyos y atacarán juntos'), 5200);
  }
  private toastTimer = 0;
  private toast(msg: string, ms = 2200) {
    const t = this.$('#cq-toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('on'), ms);
  }

  update(dt: number) {
    const s = this.state;
    this.opening?.update(dt);
    if (this.strike) this.follow(dt);
    const pace = this.strike ? dt * STRIKE_RATE : dt;
    if (!this.halted && !this.ended) {
      this.acc += pace;
      while (this.acc >= 1 / TICK_HZ && s.winner === null) {
        this.acc -= 1 / TICK_HZ;
        // los avisos de comandos (lanzar, construir) se muestran antes de avanzar, porque `step` los limpia
        if (this.aided) think(s, ME, 'dificil');
        think(s, 1, this.level);
        this.view.events(s);
        step(s);
        this.news();
        this.view.events(s);
        s.events = [];
        this.lookAhead();
      }
      if (s.winner !== null) {
        this.ended = true;
        this.selected = null;
        this.finish();
      }
    }
    this.finale?.update(dt);
    this.aim();
    const again = this.finale?.shown;
    this.view.update(
      again?.state ?? s,
      again?.alpha ?? (this.ended ? 0 : this.acc * TICK_HZ),
      this.paused || this.waiting ? 0 : pace,
      this.drag?.from.id ?? this.selected,
    );
    this.hud();
  }

  /** ticks que faltan para perder cada planeta propio, si nadie lo refuerza */
  private risk = new Map<number, number>();
  /** dos veces por segundo mira qué va a caer: avisa de lo tuyo y prepara la cámara del golpe final */
  private lookAhead() {
    const s = this.state;
    this.tellJoint();
    const blow = s.fleets.find(
      f => f.side === ME && s.planets[f.to].core && s.planets[f.to].owner !== ME && f.arrive - s.tick <= STRIKE_TICKS,
    );
    if (blow && !this.strike && !calm() && falls(s, blow.arrive).some(f => f.side === ME && s.planets[f.planet].core)) {
      this.strike = { fleet: blow.id, from: this.view.shot, t: 0 };
      this.drag = this.tap = null;
      this.selected = null;
      this.el.classList.add('strike');
    }
    if (s.tick % 5) return;
    const theirs = s.fleets.filter(f => f.side !== ME && s.planets[f.to].owner === ME);
    const before = this.risk;
    this.risk = new Map();
    if (theirs.length)
      for (const f of falls(s, Math.max(...theirs.map(f => f.arrive))))
        if (f.side !== ME && f.from === ME && !this.risk.has(f.planet)) this.risk.set(f.planet, f.tick);
    if ([...this.risk.keys()].some(id => !before.has(id))) navigator.vibrate?.([25, 40, 25]);
  }
  /** golpe final: la cámara baja detrás de la flota que va a tomar el Núcleo rival */
  private follow(dt: number) {
    const s = this.state,
      k = this.strike!,
      f = s.fleets.find(x => x.id === k.fleet);
    if (!f) {
      this.strike = null;
      this.el.classList.remove('strike');
      if (s.winner === null) this.view.showAll();
      return;
    }
    k.t += dt;
    const a = this.view.spot(s.planets[f.from]),
      b = this.view.spot(s.planets[f.to]),
      r = this.view.radius(s.planets[f.to]),
      e = 1 - (1 - Math.min(1, k.t / 1.1)) ** 3,
      mix = (x: number, y: number) => x + (y - x) * e,
      yaw = Math.atan2(a.x - b.x, a.z - b.z) + 0.55 - k.t * 0.06,
      turn = Math.atan2(Math.sin(yaw - k.from.yaw), Math.cos(yaw - k.from.yaw)),
      far = innerWidth < innerHeight ? 1.45 : 1;
    this.view.shoot({
      x: mix(k.from.x, b.x),
      z: mix(k.from.z, b.z),
      yaw: k.from.yaw + turn * e,
      pitch: mix(k.from.pitch, 0.3),
      distance: mix(k.from.distance, r * (9.5 - k.t * 0.7) * far),
    });
  }

  private news() {
    for (const e of this.state.events) {
      if (e.kind !== 'captured') continue;
      const place = this.places[e.planet];
      if (e.side === ME || e.previous === ME) this.pop(e.planet, e.side === ME);
      if (e.side === ME) {
        const p = place.project;
        if (p)
          this.toast(
            `${tr('Conquistaste {0}', p.n)}${p.tvl ? ` ${tr('· {0} de TVL', money(p.tvl))}` : p.scf ? ` ${tr('· {0} del SCF', money(p.scf))}` : ''}`,
          );
      } else if (e.previous === ME) this.toast(`${tr('Perdiste {0}', place.name)}`);
    }
  }

  /** el número del planeta salta al cambiar de dueño, y el teléfono vibra si puede */
  private pop(id: number, won: boolean) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.labels[id].firstElementChild!.animate(
      [{ transform: 'scale(1)' }, { transform: `scale(${won ? 1.9 : 1.4})` }, { transform: 'scale(1)' }],
      { duration: 520, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
    );
    navigator.vibrate?.(won ? 35 : [40, 50, 40]);
  }

  private aim() {
    const d = this.drag;
    if (!d?.moved || d.from.owner !== ME) {
      this.view.showAim([]);
      return;
    }
    const over = this.view.pick(d.x, d.y, this.state),
      from = [d.from, ...d.also].filter(p => p !== over && p.owner === ME);
    this.view.showAim(from, over && over !== d.from ? this.view.spot(over) : this.view.ground(d.x, d.y));
  }

  private odds: { key: string; result: Outlook | null } = { key: '', result: null };
  /** a qué se apunta y qué pasaría: al arrastrar, o con el ratón sobre un planeta ajeno teniendo uno propio elegido */
  private aimed(): { to: Planet; result: Outlook } | null {
    const s = this.state,
      d = this.drag?.moved ? this.drag : null;
    if (this.ended || this.opening || this.strike) return null;
    const to = d ? this.view.pick(d.x, d.y, s) : this.hover,
      chosen = this.selected === null ? null : s.planets[this.selected],
      from = d ? [d.from, ...d.also] : chosen ? [chosen] : [],
      ours = from.filter(p => p.owner === ME && p !== to).map(p => p.id);
    if (!to || to.owner === ME || !ours.length) return null;
    const key = [s.tick, to.id, this.percent, ...ours].join();
    if (key !== this.odds.key) this.odds = { key, result: outlook(s, ME, ours, to.id, this.percent) };
    return this.odds.result && { to, result: this.odds.result };
  }

  /** ¿alcanza lo que mandarías desde `from` para tomar `to`? */
  private forecast(from: Planet, to: Planet) {
    const n = this.percent === 100 ? from.fighters : Math.floor((from.fighters + 1) / 2);
    return (
      attackPower({ fighters: n, bombers: from.bombers, flagships: from.flagships }, to.building === 'shield') >
      defensePower(to)
    );
  }

  private hud() {
    const again = this.finale?.shown,
      s = again?.state ?? this.state,
      set = (q: string, v: string) => {
        const e = this.$(q);
        if (e.textContent !== v) e.textContent = v;
      };
    const mine = s.planets.filter(p => p.owner === ME).length,
      foe = s.planets.filter(p => p.owner === 1).length;
    set('#cq-energy', String(Math.floor(s.energy[ME] / ENERGY)));
    set('#cq-me', String(mine));
    set('#cq-foe', String(foe));
    this.$('#cq-bar-me').style.width = `${(mine / s.planets.length) * 100}%`;
    this.$('#cq-bar-foe').style.width = `${(foe / s.planets.length) * 100}%`;
    const left = Math.max(0, Math.ceil((MATCH_LEDGERS * LEDGER_TICKS - s.tick) / TICK_HZ));
    set('#cq-time', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    set('#cq-ledger', `${tr('ledger {0}/{1}', Math.floor(s.tick / LEDGER_TICKS), MATCH_LEDGERS)}`);

    const aimed = again ? null : this.aimed(),
      odds = this.$('#cq-odds'),
      joined = this.drag?.moved ? this.drag.also : [];
    odds.hidden = !aimed;
    if (aimed) {
      const { to, result: o } = aimed,
        { x, z } = this.view.spot(to),
        at = this.view.screen(x, this.view.radius(to) * 1.5, z),
        text = !o.won
          ? o.short === 1
            ? tr('Te falta 1 nave')
            : tr('Te faltan {0} naves', o.short)
          : to.core
            ? tr('¡Cae el Núcleo!')
            : o.left === 1
              ? tr('Ganas: te queda 1 nave')
              : tr('Ganas: te quedan {0} naves', o.left);
      if (odds.textContent !== text) odds.textContent = text;
      odds.classList.toggle('win', o.won);
      const half = odds.offsetWidth / 2 + 8;
      odds.style.transform = `translate(${Math.max(half, Math.min(innerWidth - half, at.x)).toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -120%)`;
    }
    for (const p of s.planets) {
      const l = this.labels[p.id],
        at = this.view.labelAt(p);
      l.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -20%)`;
      const due = again || this.ended ? undefined : this.risk.get(p.id),
        alarm = l.children[1] as HTMLElement;
      alarm.hidden = due === undefined || p.owner !== ME;
      if (!alarm.hidden) {
        const say = tr('Cae en {0} s', Math.max(1, Math.ceil((due! - s.tick) / TICK_HZ)));
        if (alarm.textContent !== say) alarm.textContent = say;
      }
      l.className = `cq-label ${p.core ? 'core' : ''} o${p.owner} ${this.selected === p.id || joined.includes(p) ? 'sel' : ''} ${aimed?.to === p ? (aimed.result.won ? 'win' : 'lose') : ''} ${alarm.hidden ? '' : 'risk'}`;
      const n =
        String(Math.ceil(p.owner === NEUTRAL ? total(p) : p.fighters)) +
        (p.bombers ? ` ◆${p.bombers}` : '') +
        (p.flagships ? ` ★${p.flagships}` : '');
      const b = l.firstElementChild as HTMLElement;
      if (b.textContent !== n) b.textContent = n;
    }
    // cuántas naves lleva cada flota
    while (this.tags.length < s.fleets.length) {
      const t = document.createElement('div');
      this.$('.cq-tags').appendChild(t);
      this.tags.push(t);
    }
    this.tags.forEach((t, i) => {
      const f = s.fleets[i];
      t.hidden = !f;
      if (!f) return;
      const a = s.planets[f.from],
        b = s.planets[f.to],
        k = progress(a, b, f, s.tick + (again?.alpha ?? this.acc * TICK_HZ));
      const u = this.view.spot(a),
        v = this.view.spot(b),
        at = this.view.screen(u.x + (v.x - u.x) * k, 5 + Math.sin(k * Math.PI) * 13, u.z + (v.z - u.z) * k);
      t.className = `cq-fleet o${f.side}`;
      t.textContent = String(total(f));
      t.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -150%)`;
    });
    this.$('#cq-all').hidden = this.view.closeness < 1.06;
    this.panel();
  }

  private panel() {
    const el = this.$('#cq-panel'),
      s = this.state,
      p = this.selected === null ? null : s.planets[this.selected];
    el.hidden = !p;
    if (!p) {
      this.panelKey = '';
      return;
    }
    const pl = this.places[p.id],
      pr = pl.project,
      own = p.owner === ME;
    const key = [p.id, p.owner, p.building, p.fighters, p.bombers, p.flagships].join();
    if (key !== this.panelKey) {
      this.panelKey = key;
      el.classList.toggle('own', own);
      const facts = pr
        ? [
            pr.t[0] ?? pr.c,
            pr.tvl ? `${tr('{0} de TVL', money(pr.tvl))}` : '',
            pr.scf ? `${tr('{0} del SCF', money(pr.scf))}` : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : own
          ? tr('Si lo pierdes, se acaba la partida')
          : tr('Conquístalo para ganar');
      const status = own
        ? `${tr('{0}/{1} cazas', p.fighters, capOf(p))}`
        : `${tr('{0} · defensa {1}{2}', p.owner === NEUTRAL ? tr('Neutral') : tr('Del rival'), Math.ceil(defensePower(p) / 10), p.building === 'shield' ? ' ' + tr('· con escudo') : '')}`;
      this.$('#cq-info').innerHTML =
        `<strong>${esc(pl.name)}</strong><span>${p.trait ? `<i class="cq-t ${p.trait}">${TRAIT_INFO[p.trait].name}</i> ${TRAIT_INFO[p.trait].what}` : esc(facts)}</span><em>${status}</em>`;
    }
    this.el.querySelectorAll<HTMLButtonElement>('[data-id]').forEach(b => {
      const id = b.dataset.id as Building | Special,
        built = p.building === id;
      b.classList.toggle('built', built);
      b.classList.toggle('poor', !built && !canAfford(s, ME, id));
    });
  }

  /** la batalla terminó: arranca la cinemática y, si se ganó un planeta, el envío a la red a la vez */
  private finish() {
    const s = this.state,
      end: Ending = s.winner === ME ? 'won' : s.winner === NEUTRAL ? 'tie' : 'lost',
      me = this.siege?.me.id ?? this.side ?? 'nova';
    this.guide?.destroy();
    this.strike = null;
    this.el.classList.remove('strike');
    this.el.classList.add('fin');
    const css = getComputedStyle(this.el),
      core = s.planets.find(p => p.core && (end === 'lost' ? p.id === 0 : p.id === 1)) ?? s.planets[0];
    this.finale = new Finale(
      this.el,
      this.view,
      s,
      core,
      end,
      me,
      { me: css.getPropertyValue('--me').trim(), foe: css.getPropertyValue('--foe').trim() },
      end === 'won' && !!this.siege?.onChain,
      () => this.results(),
    );
    if (end === 'won' && this.siege) void this.settle(this.siege);
  }

  private results() {
    const s = this.state,
      won = s.winner === ME,
      tie = s.winner === NEUTRAL;
    // solo se enseña el planeta por el que se peleó
    const goal = this.siege?.project,
      link = goal && linkOf(goal);
    const secs = Math.floor(s.tick / TICK_HZ),
      mine = s.planets.filter(p => p.owner === ME).length;
    const d = document.createElement('div');
    d.className = `cq-end ${won ? 'won' : tie ? 'tie' : ''}`;
    d.innerHTML = `<section><small>${s.reason === 'core' ? (won ? tr('Núcleo rival conquistado') : tr('Perdiste tu Núcleo')) : tr('Se cerró el último ledger')}</small>
      <h2>${tie ? tr('Empate') : won ? tr('Victoria') : tr('Derrota')}</h2>
      ${this.siege ? `<p class="cq-news" id="cq-news" role="status">${won ? '' : esc(`${tr('{0} sigue en manos de {1}.', this.siege.project.n, this.siege.foe.name)}`)}</p>` : ''}
      <div class="cq-stats"><div><b>${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}</b><span>${tr('duración')}</span></div><div><b>${mine}</b><span>${tr('planetas')}</span></div><div><b>${s.log.filter(l => l.side === ME).length}</b><span>${tr('órdenes')}</span></div></div>
      ${link ? `<a class="cq-goal" href="${esc(link)}" target="_blank" rel="noopener" data-meet="${esc(goal.s)}"><b>${esc(goal.n)}</b><em></em><span>${esc(goal.d)}</span></a><p class="cq-todo" id="cq-todo" role="status"></p>` : ''}
      <div class="cq-cta">${this.siege && won ? '' : `<button id="cq-again">${this.siege ? tr('Intentar de nuevo') : tr('Jugar otra vez')}</button>`}<button id="cq-exit"${this.siege && won ? '' : ' class="alt"'}>${this.siege ? tr('Volver al universo') : tr('Volver al menú')}</button></div></section>`;
    this.el.appendChild(d);
    this.report();
    // «click» no salta con el botón central, que también abre la web
    for (const kind of ['click', 'auxclick'])
      d.addEventListener(kind, e => {
        const a = (e.target as HTMLElement).closest<HTMLElement>('[data-meet]');
        if (a) {
          meet(a.dataset.meet!);
          this.toMeet();
        }
      });
    this.toMeet();
  }

  /** al conquistar un planeta hay que abrir su web antes de seguir; las demás son opcionales. Cuenta si ya se abrió otro día */
  private toMeet() {
    const links = [...this.el.querySelectorAll<HTMLElement>('[data-meet]')],
      known = met();
    for (const a of links) {
      const ok = known.has(a.dataset.meet!);
      a.classList.toggle('ok', ok);
      a.querySelector('em')!.textContent = ok ? tr('Visto') : tr('Abrir su web');
    }
    const prize = this.siege && this.state.winner === ME ? this.siege.project : null;
    this.unmet = !!prize && links.some(a => a.dataset.meet === prize.s) && !known.has(prize.s);
    const note = this.el.querySelector('#cq-todo');
    if (note) note.textContent = this.unmet ? tr('Abre {0}, el planeta que conquistaste, para seguir.', prize!.n) : '';
    this.lock();
  }
  private unmet = false;
  private lock() {
    this.el.querySelectorAll<HTMLButtonElement>('.cq-cta button').forEach(b => {
      b.disabled = this.unmet || (b.id === 'cq-exit' && this.news$?.kind === 'busy');
    });
  }

  /** cómo va el registro en la red; se puede escribir antes de que existan los resultados */
  private news$: { kind: 'busy' | 'ok' | 'bad'; html: string } | null = null;
  private report(kind = this.news$?.kind, html = this.news$?.html ?? '') {
    if (!kind) return;
    this.news$ = { kind, html };
    const el = this.el.querySelector('#cq-news'),
      leave = this.el.querySelector<HTMLButtonElement>('.cq-cta #cq-exit');
    if (!el || !leave) return;
    el.className = `cq-news ${kind}`;
    el.innerHTML = html;
    this.lock();
    el.querySelector('#cq-resend')?.addEventListener('click', () => void this.settle(this.siege!));
  }

  /** registra la victoria y cuenta cómo va; si la red falla se puede volver a enviar sin repetir la batalla */
  private async settle(siege: Siege) {
    this.report('busy', siege.onChain ? tr('Stellar está comprobando tu victoria…') : tr('Guardando…'));
    try {
      const r = await siege.onWin(this.state.log, this.state.seed, ledger => {
        this.report(
          'busy',
          tr('Victoria confirmada en el ledger {0}. Recogiendo el botín…', ledger.toLocaleString(LOCALE)),
        );
        this.finale?.answer(ledger);
      });
      this.settled = true;
      this.report(
        'ok',
        `${esc(r.text)}${r.url ? ` <a href="${esc(r.url)}" target="_blank" rel="noopener">${tr('Ver la transacción')}</a>` : ''}`,
      );
    } catch (e) {
      this.report(
        'bad',
        `${esc(e instanceof Error ? e.message : tr('No se pudo enviar la batalla'))}. <button id="cq-resend">${tr('Volver a enviar')}</button>`,
      );
      this.finale?.answer(null);
    }
  }
  private settled = false;

  dispose() {
    this.guide?.destroy();
    this.opening?.destroy();
    this.finale?.destroy();
    this.abort.abort();
    this.view.dispose();
    this.el.remove();
    this.host.style.cursor = '';
  }
}
