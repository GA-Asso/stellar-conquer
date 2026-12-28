// HUD: recursos, ledger, panel de selección, botonera de órdenes, minimapa y avisos.
import { soundButton } from './audio';
import { LOCALE, tr } from '../i18n';
import { Vector3 } from 'three';
import {
  BEACON_LEDGERS_TO_WIN,
  DEPOSITS,
  ERA_UP,
  ERAS,
  LEDGER_TICKS,
  MAP_HALF,
  MARKET,
  MODULES,
  QUEUE_MAX,
  TICK_HZ,
  UNITS,
} from '../sim/defs';
import {
  canAfford,
  cometHead,
  coreOf,
  hasBuilt,
  hiddenFrom,
  ledgerIncome,
  marketAccess,
  marketQuote,
  popCap,
  popUsed,
} from '../sim/sim';
import type {
  Command,
  Entity,
  Era,
  Module,
  ModuleType,
  Owner,
  Res,
  ResKey,
  Side,
  SimState,
  Unit,
  UnitType,
} from '../sim/types';
import { notice } from './notice';
import './war.css';
import { SIDE_COLORS } from '../render/forge';
import type { GameView } from '../render/view';
import type { SpaceScene } from '../render/scene';
import type { Input } from './input';
import { MODULE_GLYPH, MODULE_ROLE, ROLE_INFO, svgIcon, UNIT_GLYPH } from '../render/icons';
import { WORMHOLE_COLORS } from '../render/wormhole';
import { ERA_COLOR } from '../render/eras';
import { COMPACT, FINGER, QuickBar } from './quick';
import { WonderBoard, wonderName } from './wonder';
import './war-touch.css';
import { moduleThumb, planetThumb, rockThumb, unitThumb } from '../render/thumbs';
import { eraNow, groupHtml, paintTimes, ProductionBoard, queueHtml, wireCancel } from './production';
import { Tutorial } from './tutorial';

// explicación larga de cada botón: para qué sirve y cuándo conviene
const MODULE_HELP: Record<ModuleType, string> = {
  core: '',
  habitat: tr(
    'Aumenta tu población máxima en 8. Constrúyelo cuando el contador de población (arriba) esté cerca del límite.',
  ),
  solar: tr(
    'Produce energía sin parar. La energía se gasta en Fragatas, Titanes, Acorazados, torretas y eras avanzadas.',
  ),
  anchor: tr(
    'Puesto avanzado: se puede colocar LEJOS de tu estación, junto a un campo de asteroides. Los drones descargan ahí y viajan menos. Se le pueden acoplar módulos.',
  ),
  hangar: tr(
    'Fabrica naves: Interceptores (rápidos), Fragatas (era Consenso, artillería) y el Acorazado (era Galáctica).',
  ),
  factory: tr(
    'Fabrica robots de abordaje: Mechas y Titanes. Son los únicos que conquistan planetas y hacen doble daño a módulos.',
  ),
  lab: tr(
    'Laboratorio de Eras: necesario para avanzar de era desde el Núcleo. Además, tus drones minan un 20 % más rápido.',
  ),
  turret: tr('Defensa automática que dispara a las unidades enemigas cercanas. Ponla en el lado que mira al rival.'),
  beacon: tr(
    'Cada bando levanta la suya. Terminada, empieza la cuenta: si aguanta 30 ledgers (2,5 min) ganas la partida. El rival intentará destruirla.',
  ),
  seti: tr(
    'Inspirada en la búsqueda de señales extraterrestres: cada ledger capta una señal que suma 10 STAR y 6 de energía. Barata y útil desde el principio.',
  ),
  replicator: tr(
    'Una sonda de Von Neumann: máquina que se fabrica a sí misma. Cada 30 s sale un dron gratis que se pone a minar (si tienes población libre).',
  ),
  shield: tr(
    'Proyecta una cúpula de fuerza: todo lo tuyo en un radio de 42 recibe 35 % menos daño. Ponlo en el centro de la estación.',
  ),
  dyson: tr(
    'Enjambre de colectores alrededor de una estrella artificial, la megaestructura más famosa de las tecnofirmas. Genera +3 de energía por segundo.',
  ),
  matrioshka: tr(
    'Capas de computadoras que rodean un sol y aprovechan su calor. +30 % de minería y todas tus fábricas producen 30 % más rápido.',
  ),
};
const UNIT_HELP: Record<UnitType, string> = {
  drone: tr('Trabajador: mina asteroides (clic derecho sobre uno) y ensambla o repara módulos. No combate bien.'),
  interceptor: tr('Caza barato y veloz. Bueno para cazar drones y robots, débil contra estaciones.'),
  mecha: tr('Robot de abordaje: hace doble daño a módulos. Llévalo a la órbita de un planeta para conquistarlo.'),
  frigate: tr('Artillería de plasma de largo alcance. Destroza otras naves.'),
  titan: tr('Robot pesado que demuele estaciones y conquista planetas rápido.'),
  dreadnought: tr('Nave insignia, enorme y muy resistente. Ideal para el asalto final.'),
};

interface Button {
  key: string;
  label: string;
  sub: string;
  cost?: Res;
  enabled: boolean;
  why?: string;
  run: () => void;
  glyph?: string;
  tint?: string;
  help?: string;
  module?: ModuleType;
  img?: string;
  /** cuántas se fabrican con un clic */ count?: number;
}

/** mandos de la partida que viven fuera del tablero */
export interface HudActions {
  leave: () => void;
  pause: () => void;
  paused: () => boolean;
}

// cada recurso con su forma: cristal, lingote, rayo y casco; se distinguen aunque no se vea el color
const RES_ICON = {
  l: '<path fill="#ffe96b" d="M12 1.500 18 8l-6 14.500z"/><path fill="#f0b400" d="M12 1.500 6 8l6 14.500z"/><path fill="#fff6c4" d="M12 1.500 15 8l-3 3-3-3z"/>',
  m: '<path fill="#f0b48c" d="M7.500 6h9l4 5h-17z"/><path fill="#b56f45" d="M3.500 11h17l-2.500 7.500H6z"/><path fill="#8a4f2e" d="M14 11h6.500L18 18.500h-3z"/>',
  e: '<path fill="#8fdcff" d="M13.500 1.500 5 13.500h5.500L9 22.500 19 9.500h-6z"/><path fill="#3a9fe0" d="M10.500 13.500 9 22.500 19 9.500h-6l-1 4z"/>',
  p: '<path fill="#dfe6f8" d="M12 3a7.500 7.500 0 0 0-7.500 7.500V15l3 5h9l3-5v-4.500A7.500 7.500 0 0 0 12 3z"/><path fill="#1a2338" d="M7 10.500h10v3.500l-2 1.500H9L7 14z"/>',
};
const resIcon = (k: keyof typeof RES_ICON) => `<svg viewBox="0 0 24 24" aria-hidden="true">${RES_ICON[k]}</svg>`;
const line = (d: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  pause: line('M8 5v14M16 5v14'),
  play: line('M7 4.500 19 12 7 19.500z'),
  help: line('M9 9a3 3 0 1 1 4 2.800c-.7.300-1 .8-1 1.700M12 17v.1'),
  leave: line('M10 4H5v16h5M14 8l4 4-4 4M18 12H9'),
  make: line(
    'M12 8.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7zM12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100',
  ),
  goals: line('M10 6h10M10 12h10M10 18h10M4 6l1.200 1.200L7.500 5M4 12l1.200 1.200L7.500 11M4 18l1.200 1.200L7.500 17'),
  trade: line('M4 8h14l-3.500-3.500M20 16H6l3.500 3.500'),
  peace: line('M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5'),
  war: line('M4 4l12 12M20 4 8 16M13.500 18.500l5-5M5.500 13.500l5 5M4 20l3-3M20 20l-3-3'),
};

const fmt = (n: number) => Math.floor(n).toLocaleString(LOCALE);
/** en el teléfono no caben las cifras largas */
const short = (n: number) => (n < 10_000 ? fmt(n) : `${(Math.floor(n / 100) / 10).toLocaleString(LOCALE)}k`);
/** costo con su ícono; lo que no te alcanza sale en rojo */
const costText = (c: Res, have?: Res) =>
  (['lumens', 'metal', 'energy'] as const)
    .filter(k => c[k])
    .map(k => `<span class="c-${k[0]}${have && have[k] < c[k] ? ' lack' : ''}">${c[k]}</span>`)
    .join(' ');

const BUILD_ORDER: ModuleType[] = [
  'habitat',
  'solar',
  'anchor',
  'hangar',
  'factory',
  'lab',
  'seti',
  'turret',
  'replicator',
  'shield',
  'dyson',
  'matrioshka',
  'beacon',
];

export class Hud {
  private root: HTMLDivElement;
  private overlay: HTMLCanvasElement;
  private octx: CanvasRenderingContext2D;
  private mini: HTMLCanvasElement;
  private mctx: CanvasRenderingContext2D;
  private el: Record<string, HTMLElement> = {};
  private buttons: Button[] = [];
  private buttonsKey = '';
  private toasts: HTMLDivElement;
  private lastAlert = 0;
  readonly tutorial: Tutorial;
  private production: ProductionBoard;
  private idle = document.createElement('button');
  private tip: HTMLDivElement;
  private hoverLabel: HTMLDivElement;
  private highlight: string | undefined;
  private era: Era = 1;
  private wonders: WonderBoard;
  private quick: QuickBar;
  private chips = document.createElement('div');

  constructor(
    host: HTMLElement,
    private space: SpaceScene,
    private view: GameView,
    private input: Input,
    private side: Side,
    private send: (c: Command) => void,
    private actions: HudActions,
  ) {
    this.overlay = document.createElement('canvas');
    this.overlay.className = 'overlay';
    host.appendChild(this.overlay);
    this.octx = this.overlay.getContext('2d')!;

    this.root = document.createElement('div');
    this.root.className = 'hud war-hud';
    this.root.innerHTML = `
      <div class="wb-top">
        <div class="slab wb-res"><span class="logo"></span>
          <div class="rs" data-tip="${tr('STAR: se mina en asteroides con cristales dorados. Es la moneda del juego, no dinero real. Al terminar, guardas 1 de cada 100')}">${resIcon('l')}<b id="r-l"></b><small id="i-l"></small></div>
          <div class="rs" data-tip="${tr('Metal: se mina en asteroides cobrizos')}">${resIcon('m')}<b id="r-m"></b><small id="i-m"></small></div>
          <div class="rs" data-tip="${tr('Energía: la generan los paneles solares y se mina en cristales violetas')}">${resIcon('e')}<b id="r-e"></b><small id="i-e"></small></div>
          <div class="rs" data-tip="${tr('Población: tus unidades y el máximo que caben. Construye Hábitats para subirlo')}">${resIcon('p')}<b id="r-p"></b><small>${tr('Población')}</small></div>
        </div>
        <div class="slab wb-state">
          <div class="wb-era"><b id="era"></b><span id="pips"></span></div>
          <div class="wb-stance" id="stance"></div>
          <div class="wb-time" id="time"><i class="wb-ring" id="ring"></i><div><b id="clock"></b><small id="ledger"></small></div></div>
          <div class="wb-btns">
            ${soundButton('')}
            <button id="b-pause" aria-label="${tr('Pausar')}"></button>
            <details class="wb-help"><summary aria-label="${tr('Controles')}" title="${tr('Controles')}">${ICON.help}</summary><dl class="slab">
              <dt>${tr('Clic izquierdo')}</dt><dd>${tr('Seleccionar (arrastra para un recuadro, doble clic: todos los del mismo tipo)')}</dd>
              <dt>${tr('Clic derecho')}</dt><dd>${tr('Orden: mover, minar un asteroide, atacar al enemigo, reparar un módulo')}</dd>
              <dt>${tr('Ctrl + clic derecho')}</dt><dd>${tr('Avanzar atacando lo que haya en el camino')}</dd>
              <dt>${tr('Rueda / pellizco')}</dt><dd>${tr('Acercar y alejar')}</dd>
              <dt>${tr('Clic central o Alt + arrastrar')}</dt><dd>${tr('Girar e inclinar la galaxia en 3D (también Z / X / C / V)')}</dd>
              <dt>${tr('Flechas o bordes')}</dt><dd>${tr('Desplazar la cámara · clic en el minimapa para saltar')}</dd>
              <dt>${tr('Espacio')}</dt><dd>${tr('Volver al Núcleo ·')} <b>.</b> ${tr('busca un dron ocioso ·')} <b>,</b> ${tr('todo el ejército')}</dd>
              <dt>${tr('Ctrl + 1…9')}</dt><dd>${tr('Guardar grupo · Shift + número lo amplía · 1…9 lo recupera (dos veces: centra la cámara)')}</dd>
              <dt>P · + / −</dt><dd>${tr('Pausa · velocidad del juego (×0,5 a ×2)')}</dd>
              <dt>${tr('El mapa')}</dt><dd><b>${tr('Agujero negro')}</b>${tr(': frena a quien lo cruza ·')} <b>${tr('Agujero de gusano')}</b>${tr(': manda tropas a una boca y salen por la del mismo color ·')} <b>${tr('Nebulosa')}</b>${tr(': dentro no te ven desde lejos ·')} <b>${tr('Cometa')}</b>${tr(': aparta tus tropas de la franja; deja cristales ·')} <b>${tr('Planeta')}</b>${tr(': conquístalo o bombardéalo para romperlo')}</dd>
            </dl></details>
            <button id="b-leave" aria-label="${tr('Guardar o salir')}" title="${tr('Guardar o salir')}">${ICON.leave}</button>
          </div>
        </div>
      </div>
      <div class="wb-left"></div>
      <button class="slab wb-paused" id="paused" hidden>${tr('En pausa')}<span>${tr('Reanudar')}</span></button>
      <div class="wb-low">
        <div class="slab wb-map"><canvas width="400" height="400" title="${tr('Clic: mover la cámara · clic derecho: enviar la selección')}"></canvas></div>
        <div class="slab wb-sel" id="sel"></div>
        <div class="wb-right"><div class="slab market-panel" id="market" hidden></div><div class="slab commands" id="cmds"></div></div>
      </div>
      <div class="tip" id="tip"></div>
      <div class="hover-label" id="hover"></div>
      <div class="toasts"></div>
      <div class="slab placing" id="placing"></div>
    `;
    host.appendChild(this.root);
    for (const id of [
      'r-l',
      'r-m',
      'r-e',
      'r-p',
      'i-l',
      'i-m',
      'i-e',
      'era',
      'pips',
      'ledger',
      'ring',
      'time',
      'stance',
      'clock',
      'sel',
      'cmds',
      'placing',
      'paused',
      'b-pause',
      'b-leave',
    ]) {
      this.el[id] = this.root.querySelector('#' + id)!;
    }
    this.toasts = this.root.querySelector('.toasts')!;
    this.tip = this.root.querySelector('#tip')!;
    this.hoverLabel = this.root.querySelector('#hover')!;
    const left = this.root.querySelector<HTMLElement>('.wb-left')!;
    // en el teléfono, producción, objetivos y mercado son fichas que se abren de una en una
    this.chips.className = 'wb-chips';
    this.chips.innerHTML = `<button class="slab" data-open="make" aria-label="${tr('En producción')}" hidden>${ICON.make}<span></span></button><button class="slab" data-open="goals" aria-label="${tr('Objetivos')}">${ICON.goals}</button><button class="slab" data-open="market" aria-label="${tr('Mercado Central')}" hidden>${ICON.trade}</button>`;
    left.appendChild(this.chips);
    this.chips.addEventListener('click', e => {
      const name = (e.target as HTMLElement).closest('button')?.dataset.open;
      if (name) this.open(this.opened === name ? null : name);
    });
    space.renderer.domElement.addEventListener('pointerdown', () => {
      if (COMPACT.matches) this.open(null);
    });
    this.idle.className = 'wb-idle slab';
    this.idle.hidden = true;
    this.idle.addEventListener('click', () => {
      this.input.selectIdleDrones();
      this.idle.blur();
    });
    left.appendChild(this.idle);
    this.production = new ProductionBoard(left, side, send);
    this.tutorial = new Tutorial(left);
    this.wonders = new WonderBoard(
      this.root,
      side,
      p => space.rig.lookAt(p.x, p.z),
      (t, k) => this.toast(t, k),
    );
    this.quick = new QuickBar(this.root, input);
    this.el.placing.addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('button')) this.input.ui.buildMode = null;
    });
    wireCancel(this.el.sel, send);
    for (const id of ['b-pause', 'paused'])
      this.el[id].addEventListener('click', () => {
        this.actions.pause();
        (document.activeElement as HTMLElement | null)?.blur();
      });
    this.el['b-leave'].addEventListener('click', () => this.actions.leave());
    // con pointerdown: la ficha se redibuja con cada golpe y un clic podría perderse a la mitad
    this.el.sel.addEventListener('pointerdown', e => {
      const type = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]')?.dataset.pick;
      if (type) this.picked = type as UnitType;
    });
    this.el.cmds.addEventListener('mouseover', e => {
      const b = (e.target as HTMLElement).closest('button');
      const btn = b ? this.buttons[Number(b.dataset.i)] : null;
      if (!b || !btn) {
        this.tip.classList.remove('show');
        return;
      }
      // edificio: vista previa del modelo, su función y sus beneficios antes de construirlo
      const m = btn.module;
      const role = m ? ROLE_INFO[MODULE_ROLE[m]] : null;
      const preview =
        m && role
          ? `<div class="tip-preview" style="--role:${role.color}">
          <img src="${moduleThumb(m, this.side, this.era)}" alt="${btn.label}"><span class="tip-role">${role.label}</span></div>
          <div class="tip-benefits">${MODULES[m].benefits.map(b => `<span>${b}</span>`).join('')}</div>`
          : '';
      this.tip.innerHTML = `${preview}<h4>${btn.glyph ? `<i${role ? ` style="color:${role.color}"` : ''}>${btn.glyph}</i>` : ''}${btn.label} <kbd>${btn.key === 'Backspace' ? '⌫' : btn.key}</kbd></h4>
        ${btn.help ? `<p>${btn.help}</p>` : ''}<div class="tip-cost">${btn.sub}</div>${btn.why ? `<em>${btn.why}</em>` : ''}`;
      const r = b.getBoundingClientRect();
      this.tip.style.left = `${Math.min(window.innerWidth - 310, r.left)}px`;
      this.tip.style.bottom = `${window.innerHeight - r.top + 8}px`;
      this.tip.classList.add('show');
    });
    this.el.cmds.addEventListener('mouseleave', () => this.tip.classList.remove('show'));
    this.mini = this.root.querySelector('.wb-map canvas')!;
    this.mctx = this.mini.getContext('2d')!;
    this.mini.addEventListener('pointerdown', e => this.onMinimap(e));
    this.mini.addEventListener('pointermove', e => {
      if (e.buttons & 1) this.onMinimap(e);
    });
    this.mini.addEventListener('contextmenu', e => e.preventDefault());
    this.el.cmds.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      const btn = this.buttons[Number(b.dataset.i)];
      if (btn?.enabled) btn.run();
    });
    const resize = () => {
      this.overlay.width = host.clientWidth * devicePixelRatio;
      this.overlay.height = host.clientHeight * devicePixelRatio;
    };
    resize();
    window.addEventListener('resize', resize);
  }

  private opened: string | null = null;
  private open(name: string | null) {
    this.opened = name;
    for (const b of this.chips.querySelectorAll('button')) b.classList.toggle('on', b.dataset.open === name);
    const left = this.chips.parentElement!;
    left.classList.toggle('show-make', name === 'make');
    left.classList.toggle('show-goals', name === 'goals');
    this.root.classList.toggle('show-market', name === 'market');
  }

  /** título de la era nueva y lo que desbloquea */
  private announceEra(era: Era) {
    this.root.querySelector('.era-up')?.remove();
    const d = document.createElement('div'),
      news = [
        ...BUILD_ORDER.filter(t => MODULES[t].era === era).map(t => [moduleThumb(t, this.side, era), MODULES[t].name]),
        ...(Object.keys(UNITS) as UnitType[])
          .filter(t => UNITS[t].era === era)
          .map(t => [unitThumb(t, this.side), UNITS[t].name]),
      ];
    d.className = 'era-up';
    d.style.setProperty('--e', ERA_COLOR[era]);
    d.innerHTML = `<b>${tr('Era {0}', ERAS[era].name)}</b><span>${ERAS[era].lema}</span><div>${news.map(([img, name]) => `<span><img src="${img}" alt="">${name}</span>`).join('')}</div>`;
    d.addEventListener('animationend', e => {
      if (e.target === d) d.remove();
    });
    this.root.appendChild(d);
  }

  hotkey(key: string): boolean {
    const b = this.buttons.find(x => x.key === key);
    if (!b) return false;
    if (b.enabled) b.run();
    return true;
  }

  private savedAt = -1e9;
  private paused: boolean | null = null;
  private picked: UnitType | null = null;
  /** la partida se acaba de guardar: se dice un momento junto al reloj */
  saved() {
    this.savedAt = performance.now();
  }

  // ingresos: lo que entró en los últimos 30 segundos de juego, llevado a un minuto
  private had: Res | null = null;
  private gained: Res = { lumens: 0, metal: 0, energy: 0 };
  private marks: { tick: number; sum: Res }[] = [];
  private updateIncome(s: SimState, res: Res) {
    const keys = ['lumens', 'metal', 'energy'] as const;
    if (this.had) for (const k of keys) this.gained[k] += Math.max(0, res[k] - this.had[k]);
    this.had = { ...res };
    const lastMark = this.marks.at(-1);
    if (lastMark && s.tick - lastMark.tick < TICK_HZ) return;
    this.marks.push({ tick: s.tick, sum: { ...this.gained } });
    if (this.marks.length > 31) this.marks.shift();
    const from = this.marks[0],
      mins = (s.tick - from.tick) / TICK_HZ / 60;
    for (const k of keys) {
      const rate = mins > 0.05 ? Math.round((this.gained[k] - from.sum[k]) / mins) : 0,
        el = this.el['i-' + k[0]];
      el.textContent = tr('+{0}/min', fmt(rate));
      el.classList.toggle('up', rate > 0);
    }
  }

  toast(text: string, kind: 'info' | 'good' | 'bad' = 'info') {
    notice(this.toasts, text, kind);
  }

  onEvents(s: SimState) {
    for (const ev of s.events) {
      if (ev.kind === 'era') {
        if (ev.side === this.side) this.announceEra(ev.era);
        else
          this.toast(tr('{0} avanza a la Era {1}: {2}', tr('El rival'), ERAS[ev.era].name, ERAS[ev.era].lema), 'bad');
      } else if (ev.kind === 'anomaly') {
        // las anomalías llegan en pareja (campo y espejo): un solo aviso
        if (ev === s.events.find(x => x.kind === 'anomaly'))
          this.toast(
            `${tr('Anomalía detectada: apareció un campo de {0} en zona neutral (mira el minimapa)', DEPOSITS[ev.res].short)}`,
            'good',
          );
      } else if (ev.kind === 'comet') {
        this.toast(
          ev.phase === 'warn'
            ? tr('¡Cometa a la vista! Aparta tus tropas de la franja marcada: daña lo que toca')
            : tr('El cometa dejó cristales de energía helada en su estela (mira el minimapa)'),
          ev.phase === 'warn' ? 'bad' : 'good',
        );
      } else if (ev.kind === 'planetDestroyed') {
        const loot = `${tr('+{0} STAR, +{1} metal, +{2} energía', ev.loot.lumens, ev.loot.metal, ev.loot.energy)}`;
        this.toast(
          ev.side === this.side
            ? `${tr('¡Rompiste {0}! Botín: {1}. Sus escombros son ricos en recursos', ev.name, loot)}`
            : ev.side === -1
              ? `${tr('{0} se ha roto', ev.name)}`
              : `${tr('El rival rompió {0} y se llevó su botín', ev.name)}`,
          ev.side === this.side ? 'good' : 'bad',
        );
      } else if (ev.kind === 'captured') {
        const p = s.entities.get(ev.planet);
        const name = p && p.kind === 'planet' ? p.name : tr('un planeta');
        this.toast(
          ev.side === this.side
            ? `${tr('Conquistaste {0}: te da STAR en cada ledger', name)}`
            : `${tr('El rival conquistó {0}', name)}`,
          ev.side === this.side ? 'good' : 'bad',
        );
      } else if (ev.kind === 'built' && ev.side === this.side) {
        const m = s.entities.get(ev.id);
        if (m && m.kind === 'module') this.toast(`${tr('{0} acoplado', MODULES[m.type].name)}`, 'info');
      } else if (ev.kind === 'shot' && ev.side !== this.side) {
        const now = performance.now();
        const target = [...s.entities.values()].find(
          e => e.kind === 'module' && e.side === this.side && Math.hypot(e.pos.x - ev.to.x, e.pos.z - ev.to.z) < 1,
        );
        if (target && now - this.lastAlert > 12000) {
          this.lastAlert = now;
          this.toast(tr('¡Tu estación está bajo ataque!'), 'bad');
        }
      }
    }
  }

  // ---------- por cuadro ----------

  update(s: SimState) {
    const pl = s.players[this.side];
    this.era = pl.era;
    for (const p of s.players) eraNow[p.side] = p.era;
    this.updateMarket(s);
    const num = COMPACT.matches ? short : fmt;
    this.el['r-l'].textContent = num(pl.res.lumens);
    this.el['r-m'].textContent = num(pl.res.metal);
    this.el['r-e'].textContent = num(pl.res.energy);
    const used = popUsed(s, this.side),
      cap = popCap(s, this.side);
    this.el['r-p'].textContent = `${used}/${cap}`;
    this.el['r-p'].parentElement!.classList.toggle('full', used >= cap);
    this.updateIncome(s, pl.res);
    this.el.era.textContent = `${tr('Era {0}', ERAS[pl.era].name)}`;
    if (this.el.pips.dataset.era !== String(pl.era)) {
      this.el.pips.dataset.era = String(pl.era);
      this.el.pips.parentElement!.style.setProperty('--e', ERA_COLOR[pl.era]);
      this.el.pips.innerHTML = [1, 2, 3, 4].map(n => `<i${n <= pl.era ? ' class="on"' : ''}></i>`).join('');
    }
    // postura del rival: en paz hasta que le disparas
    const war = s.tick > 10 && !s.players[this.side === 0 ? 1 : 0].holdFire; // el rival fija su postura en sus primeros ticks
    if (this.el.stance.dataset.war !== String(war)) {
      if (this.el.stance.dataset.war === 'false' && war && this.had && s.tick > 30)
        this.toast(tr('Atacaste al rival: ahora responderá con oleadas'), 'bad');
      this.el.stance.dataset.war = String(war);
      this.el.stance.className = 'wb-stance' + (war ? ' war' : '');
      this.el.stance.innerHTML = `${war ? ICON.war : ICON.peace}<span>${war ? tr('Rival en guerra') : tr('Rival en paz')}</span>`;
      this.el.stance.title = war
        ? tr('El rival fue atacado y contraataca con oleadas.')
        : tr('El rival no atacará hasta que le dispares. Crece a tu ritmo.');
    }
    const fresh = performance.now() - this.savedAt < 1800;
    this.el.ledger.textContent = fresh ? tr('Guardada') : this.ledgerText(s);
    this.el.ledger.classList.toggle('ok', fresh);
    this.el.ring.style.setProperty('--k', String((s.tick % LEDGER_TICKS) / LEDGER_TICKS));
    const secs = Math.floor(s.tick / TICK_HZ);
    this.el.clock.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    const paused = this.actions.paused();
    if (paused !== this.paused) {
      this.paused = paused;
      this.el.paused.hidden = !paused;
      this.el['b-pause'].innerHTML = paused ? ICON.play : ICON.pause;
      this.el['b-pause'].title = paused ? tr('Reanudar') : tr('Pausar');
    }
    const plan = this.input.ui.buildMode;
    const note = !plan
      ? ''
      : FINGER.matches
        ? `<span>${tr('{0}: {1}', MODULES[plan].name, this.input.placeReason() || tr('toca un hexágono verde'))}</span><button>${tr('Cancelar')}</button>`
        : tr(
            '{0}: {1} · Shift: colocar varios · Esc / clic derecho: cancelar',
            MODULES[plan].name,
            this.input.placeReason() || tr('clic para acoplar'),
          );
    if (this.note !== note) {
      this.note = note;
      this.el.placing.innerHTML = note;
    }
    this.el.placing.classList.toggle('show', !!this.input.ui.buildMode);
    this.highlight = this.tutorial.update(s, this.side, this.input.ui.selected);
    this.updateIdle();
    this.production.update(s);
    this.wonders.update(s);
    this.quick.update(s);
    const make = this.chips.children[0] as HTMLButtonElement,
      trade = this.chips.children[2] as HTMLButtonElement,
      n = String(this.production.busy);
    if (make.dataset.n !== n) {
      make.dataset.n = n;
      make.hidden = n === '0';
      make.lastElementChild!.textContent = n;
    }
    if (trade.hidden === this.hadAccess) {
      trade.hidden = !this.hadAccess;
      if (trade.hidden && this.opened === 'market') this.open(null);
    }
    this.updateSelection(s);
    this.updateButtons(s);
    this.updateHover(s);
    this.drawMinimap(s);
    this.drawOverlay(s);
  }

  private note = '';
  private idleList: Unit[] = [];
  /** aviso de drones sin trabajo: cuántos son; al pulsarlo los elige a todos */
  private updateIdle() {
    this.idleList = this.input.idleDrones();
    const n = this.idleList.length;
    if (this.idle.dataset.n === String(n)) return;
    this.idle.dataset.n = String(n);
    this.idle.hidden = !n;
    if (n)
      this.idle.innerHTML = `<img src="${unitThumb('drone', this.side)}" alt=""><span><b>${n === 1 ? tr('1 dron sin trabajo') : tr('{0} drones sin trabajo', n)}</b><small>${tr('Clic: elegirlos todos')} · ${tr('Tecla . : uno por uno')}</small></span>`;
  }

  /** el ledger es el día de paga: cuánto falta y qué entra cuando se cierre */
  private ledgerText(s: SimState): string {
    const inc = ledgerIncome(s, this.side),
      left = Math.ceil((LEDGER_TICKS - (s.tick % LEDGER_TICKS)) / TICK_HZ);
    const pay = [
      inc.lumens ? tr('{0} STAR', inc.lumens) : '',
      inc.metal ? tr('{0} de metal', inc.metal) : '',
      inc.energy ? tr('{0} de energía', inc.energy) : '',
    ]
      .filter(Boolean)
      .join(' + ');
    const tip = `${tr('Ledger {0}. Se cierra uno cada 5 segundos, como en Stellar.', s.ledger.toLocaleString(LOCALE))} ${pay ? tr('En cada cierre tu base recibe {0}: recursos de esta partida, no dinero real.', pay) : tr('Conquista planetas o construye una Antena de Señales para recibir recursos en cada cierre.')}`;
    if (this.el.time.dataset.tip !== tip) this.el.time.dataset.tip = tip;
    return pay ? tr('Ingreso en {0} s', left) : tr('Ledger en {0} s', left);
  }

  private selection(s: SimState): Entity[] {
    const out: Entity[] = [];
    for (const id of this.input.ui.selected) {
      const e = s.entities.get(id);
      if (e) out.push(e);
    }
    return out;
  }

  private selHtml = '';
  private updateSelection(s: SimState) {
    if (this.picked) {
      for (const e of this.selection(s))
        if (e.kind !== 'unit' || e.type !== this.picked) this.input.ui.selected.delete(e.id);
      this.picked = null;
    }
    const sel = this.selection(s);
    let html = '';
    if (sel.length === 0) {
      html = `<div class="wb-empty"><b>${tr('Nada seleccionado')}</b>${tr('Arrastra un recuadro sobre tus drones (cian) o haz clic en un módulo de tu estación para ver qué puede hacer.')}</div>`;
    } else if (sel.length === 1) {
      const e = sel[0];
      if (e.kind === 'unit') {
        const d = UNITS[e.type];
        const task =
          e.order.kind === 'gather'
            ? e.carry
              ? `${tr('Minando {0} ({1})', DEPOSITS[e.carry.res].short, Math.floor(e.carry.amount))}`
              : tr('Minando')
            : e.order.kind === 'build'
              ? tr('Ensamblando')
              : e.order.kind === 'attack'
                ? tr('Atacando')
                : e.order.kind === 'move'
                  ? tr('En ruta')
                  : e.order.kind === 'orbit'
                    ? tr('En órbita')
                    : tr('En espera');
        const hint =
          e.side !== this.side
            ? tr('Unidad enemiga: selecciona tus tropas y haz clic derecho sobre ella para atacarla.')
            : e.type === 'drone'
              ? tr(
                  'Clic derecho en un asteroide para minar · elige un módulo a la derecha para construir · clic derecho en un módulo dañado para repararlo.',
                )
              : UNITS[e.type].cls === 'robot'
                ? tr(
                    'Clic derecho sobre un planeta para conquistarlo (Ctrl para bombardearlo), o sobre un enemigo para atacarlo.',
                  )
                : tr(
                    'Clic derecho sobre un enemigo o un planeta ajeno para atacarlo · Ctrl+clic derecho para avanzar atacando.',
                  );
        html = this.card(
          d.name,
          d.desc,
          e.hp,
          e.maxHp,
          e.side,
          `
          <div class="stats"><span>${tr('Ataque')}<b>${d.damage}</b></span><span>${tr('Alcance')}<b>${d.range}</b></span><span>${tr('Velocidad')}<b>${d.speed}</b></span><span class="task">${task}</span></div>`,
          hint,
          unitThumb(e.type, e.side),
        );
      } else if (e.kind === 'module') {
        const d = MODULES[e.type];
        let extra = '';
        if (e.built < 1)
          extra = `<div class="progress"><i style="width:${e.built * 100}%"></i><span>${tr('Ensamblaje {0} %', Math.floor(e.built * 100))}</span></div>`;
        else if (e.side === this.side) extra = queueHtml(e);
        if (e.type === 'beacon' && e.built >= 1)
          extra += `<div class="stats"><span>${tr('Quórum: {0}/30 ledgers', s.players[e.side].beaconLedgers)}</span></div>`;
        const hint =
          e.queue.length && e.side === this.side
            ? '' // la cola ocupa su lugar: el panel no debe tener scroll
            : e.side !== this.side
              ? tr('Módulo enemigo: los robots le hacen el doble de daño.')
              : e.built < 1
                ? tr('En ensamblaje: selecciona drones y haz clic derecho aquí para acelerarlo.')
                : MODULES[e.type].trains.length
                  ? tr(
                      'Doble clic: elegir todos los edificios de este tipo. Clic derecho en el mapa: a dónde irán las unidades nuevas.',
                    )
                  : e.type === 'lab'
                    ? tr('Ya puedes avanzar de era: selecciona el Núcleo y pulsa «Avanzar».')
                    : MODULE_HELP[e.type];
        extra =
          `<div class="gains" style="--role:${ROLE_INFO[MODULE_ROLE[e.type]].color}">${d.benefits.map(b => `<span>${b}</span>`).join('')}</div>` +
          extra;
        html = this.card(
          e.type === 'beacon' ? wonderName(e.side) : d.name,
          d.desc,
          e.hp,
          e.maxHp,
          e.side,
          extra,
          hint,
          moduleThumb(e.type, e.side, s.players[e.side].era),
        );
      } else if (e.kind === 'asteroid') {
        html = this.card(
          DEPOSITS[e.res].name,
          `${tr('Quedan {0} unidades.', Math.floor(e.amount))}`,
          0,
          0,
          -1,
          '',
          tr('Selecciona drones y haz clic derecho sobre él para minarlo.'),
          rockThumb(e.res),
        );
      } else {
        html = this.card(
          `${tr('Planeta {0}', e.name)}`,
          tr(
            'Conquístalo con robots en su órbita (da STAR en cada ledger) o bombardéalo: al romperse da botín y deja escombros ricos.',
          ),
          e.hp,
          e.maxHp,
          e.owner,
          `
          <div class="progress cap"><i style="width:${Math.abs(e.capture) * 100}%; background:${e.capture >= 0 ? 'var(--ally)' : 'var(--enemy)'}"></i><span>${tr('Control {0} %', Math.round(Math.abs(e.capture) * 100))}</span></div>`,
          '',
          planetThumb(e.slot),
        );
      }
    } else if (sel.every(e => e.kind === 'module')) {
      const ms = sel as Module[],
        d = MODULES[ms[0].type],
        sum = (f: (m: Module) => number) => ms.reduce((n, m) => n + f(m), 0);
      html = this.card(
        `${d.name} ×${ms.length}`,
        d.trains.length
          ? tr(
              'Cada clic fabrica una en cada edificio, empezando por el que tiene menos cola. Clic derecho en el mapa: todas irán ahí.',
            )
          : d.desc,
        sum(m => m.hp),
        sum(m => m.maxHp),
        ms[0].side,
        d.trains.length ? groupHtml(ms) : '',
        '',
        moduleThumb(ms[0].type, ms[0].side, s.players[ms[0].side].era),
      );
    } else {
      const groups = new Map<UnitType, { n: number; hp: number; max: number }>();
      for (const e of sel)
        if (e.kind === 'unit') {
          const g = groups.get(e.type) ?? { n: 0, hp: 0, max: 0 };
          g.n++;
          g.hp += e.hp;
          g.max += e.maxHp;
          groups.set(e.type, g);
        }
      html = `<div class="multi"><div>${[...groups].map(([t, g]) => `<button data-pick="${t}" title="${tr('Quedarte solo con este tipo')}"><img src="${unitThumb(t, this.side)}" alt=""><b>${g.n}</b><span>${UNITS[t].name}</span><i style="width:${Math.round((g.hp / g.max) * 100)}%"></i></button>`).join('')}</div>
        <div class="hint">${
          sel.every(e => e.kind === 'unit' && e.type === 'drone')
            ? tr(
                'Clic derecho en un asteroide para minar · elige un módulo a la derecha y colócalo en un hexágono verde para construir.',
              )
            : tr('Clic derecho: mover o atacar · Ctrl+clic derecho: avanzar atacando · Ctrl+1…9: guardar este grupo.')
        }</div></div>`;
    }
    if (this.selHtml !== html) {
      this.selHtml = html;
      this.el.sel.innerHTML = html;
    }
    paintTimes(this.el.sel, s);
  }

  // ---------- Mercado Central ----------

  private marketKey = '';
  private marketWired = false;
  private hadAccess = false;

  /** panel de comercio: se abre solo cuando tienes flota junto al Mercado Central */
  private updateMarket(s: SimState) {
    const el = this.root.querySelector('#market') as HTMLDivElement;
    if (!this.marketWired) {
      this.marketWired = true;
      el.addEventListener('click', e => {
        const b = (e.target as HTMLElement).closest('button[data-give]') as HTMLButtonElement | null;
        if (b && !b.disabled)
          this.send({ kind: 'trade', give: b.dataset.give as ResKey, get: b.dataset.get as ResKey });
      });
    }
    const access = marketAccess(s, this.side);
    if (access && !this.hadAccess)
      this.toast(
        COMPACT.matches
          ? tr('Llegaste al Mercado Central: toca su botón para cambiar recursos')
          : tr('Llegaste al Mercado Central: cambia recursos en el panel de la derecha'),
        'good',
      );
    this.hadAccess = access;
    const pl = s.players[this.side];
    const keys: ResKey[] = ['lumens', 'metal', 'energy'];
    const NAME: Record<ResKey, string> = { lumens: 'STAR', metal: 'metal', energy: tr('energía') };
    const CLS: Record<ResKey, string> = { lumens: 'c-l', metal: 'c-m', energy: 'c-e' };
    const pairs = keys.flatMap(g => keys.filter(x => x !== g).map(x => [g, x] as const));
    const quotes = pairs.map(([g, x]) => marketQuote(s, g, x));
    // sin acceso, la pista solo aparece cuando tienes seleccionado a alguien que puede ir
    const hint = !access && this.input.selectedUnits().some(u => u.type !== 'drone');
    const key = `${access}|${hint}|${quotes.join(',')}|${keys.map(k => (pl.res[k] >= MARKET.lot ? 1 : 0)).join('')}`;
    if (key === this.marketKey) return;
    this.marketKey = key;
    el.hidden = !access && !hint;
    el.classList.toggle('open', access);
    if (!access) {
      el.innerHTML = `<b>${tr('Mercado Central')}</b><span>${tr('Lleva una nave o un robot al centro del mapa para cambiar recursos')}</span>`;
      return;
    }
    el.innerHTML = `<header><b>${tr('Mercado Central')}</b><span>${tr('lote de {0} · comisión {1} %', MARKET.lot, Math.round(MARKET.fee * 100))}</span></header>
      <div class="mk-grid">${pairs
        .map(
          ([g, x], i) => `<button data-give="${g}" data-get="${x}" ${pl.res[g] < MARKET.lot ? 'disabled' : ''}
        title="${tr('Das {0} de {1} y recibes {2} de {3}', MARKET.lot, NAME[g], quotes[i], NAME[x])}"><span class="${CLS[g]}">${MARKET.lot}</span><i>→</i><span class="${CLS[x]}">${quotes[i]}</span></button>`,
        )
        .join('')}</div>
      <footer>${tr('Vender abarata lo que vendes y encarece lo que compras; los precios se recuperan con cada ledger.')}</footer>`;
  }

  private card(
    name: string,
    desc: string,
    hp: number,
    max: number,
    side: number,
    extra: string,
    hint: string,
    img: string,
  ) {
    const k = max > 0 ? hp / max : 1;
    const hpBar =
      max > 0
        ? `<div class="hp-row" title="${tr('Integridad')}"><div class="hp ${k > 0.6 ? '' : k > 0.3 ? 'mid' : 'low'}"><i style="width:${(k * 100).toFixed(1)}%"></i></div><b>${fmt(Math.ceil(hp))} <span>/ ${fmt(max)}</span></b></div>`
        : '';
    const tag = side === this.side ? tr('Tuyo') : side === -1 ? tr('Neutral') : tr('Rival');
    return `<div class="card side-${side === this.side ? 0 : side === -1 ? -1 : 1}"><div class="card-art"><img src="${img}" alt=""></div>
      <div class="card-body"><div class="card-head"><h3>${name}</h3><span class="card-tag">${tag}</span></div><p>${desc}</p>${hpBar}${extra}${hint ? `<div class="hint">${hint}</div>` : ''}</div></div>`;
  }

  private updateButtons(s: SimState) {
    const pl = s.players[this.side];
    const sel = this.selection(s);
    const buttons: Button[] = [];
    const units = sel.filter((e): e is Unit => e.kind === 'unit' && e.side === this.side);
    const mod = sel.length === 1 && sel[0].kind === 'module' && sel[0].side === this.side ? (sel[0] as Module) : null;

    if (units.some(u => u.type === 'drone')) {
      for (const t of BUILD_ORDER) {
        const d = MODULES[t];
        const eraOk = pl.era >= d.era;
        const afford = canAfford(pl.res, d.cost);
        buttons.push({
          key: d.hotkey,
          label: d.name,
          sub: costText(d.cost, pl.res),
          cost: d.cost,
          enabled: eraOk && afford,
          glyph: MODULE_GLYPH[t],
          tint: ROLE_INFO[MODULE_ROLE[t]].color,
          help: MODULE_HELP[t],
          module: t,
          img: moduleThumb(t, this.side, pl.era),
          why: !eraOk ? `${tr('Era {0}', ERAS[d.era].name)}` : !afford ? tr('Faltan recursos') : '',
          run: () => this.input.startBuild(t),
        });
      }
    }
    // varios edificios del mismo tipo: cada orden se reparte, una por edificio
    const mods = this.input
      .selectedModules()
      .filter(m => m.built >= 1)
      .sort((a, b) => a.queue.length - b.queue.length);
    if ((mods.length && mods.length === sel.length) || (mod && mod.built >= 1)) {
      const mod = mods[0];
      for (const t of MODULES[mod.type].trains) {
        const d = UNITS[t as UnitType];
        const eraOk = pl.era >= d.era;
        const afford = canAfford(pl.res, d.cost);
        const open = mods.filter(m => m.queue.length < QUEUE_MAX),
          n = Math.max(1, open.length);
        const all = { lumens: d.cost.lumens * n, metal: d.cost.metal * n, energy: d.cost.energy * n };
        buttons.push({
          key: d.hotkey,
          label: d.name,
          count: n,
          sub: costText(all, pl.res),
          enabled: eraOk && afford && open.length > 0,
          glyph: UNIT_GLYPH[t as UnitType],
          help: UNIT_HELP[t as UnitType],
          img: unitThumb(t as UnitType, this.side),
          why: !eraOk
            ? `${tr('Era {0}', ERAS[d.era].name)}`
            : !open.length
              ? `${tr('Cola llena ({0})', QUEUE_MAX)}`
              : !afford
                ? tr('Faltan recursos')
                : '',
          run: () => {
            for (const m of open) this.send({ kind: 'train', module: m.id, unit: t });
          },
        });
      }
      if (mod.type === 'core' && pl.era < 4) {
        const next = (pl.era + 1) as 2 | 3 | 4;
        const up = ERA_UP[next];
        const lab = hasBuilt(s, this.side, 'lab');
        const busy = mod.queue.some(q => q.item === 'era');
        buttons.push({
          key: 'U',
          label: `${tr('Avanzar a {0}', ERAS[next].name)}`,
          sub: costText(up.cost, pl.res),
          glyph: svgIcon('era'),
          help: `${tr('Investiga la era {0} ({1} s): «{2}». Desbloquea módulos y unidades nuevas.', ERAS[next].name, up.time, ERAS[next].lema)}`,
          enabled: lab && !busy && canAfford(pl.res, up.cost),
          why: !lab
            ? tr('Requiere Laboratorio de Eras')
            : busy
              ? tr('Investigando')
              : !canAfford(pl.res, up.cost)
                ? tr('Faltan recursos')
                : '',
          run: () => this.send({ kind: 'era', module: mod.id }),
        });
      }
      const queued = mods.filter(m => m.queue.length);
      if (queued.length)
        buttons.push({
          key: 'Backspace',
          label: tr('Cancelar'),
          sub: mods.length > 1 ? tr('uno por edificio') : tr('último en cola'),
          enabled: true,
          run: () => {
            for (const m of queued) this.send({ kind: 'cancel', module: m.id });
          },
        });
    }
    if (mod && mod.built < 1)
      buttons.push({
        key: 'Backspace',
        label: tr('Cancelar ensamblaje'),
        sub: tr('devuelve 75 %'),
        enabled: true,
        run: () => this.send({ kind: 'cancel', module: mod.id }),
      });

    this.buttons = buttons;
    const key =
      buttons.map(b => `${b.key}${b.label}${b.count}${b.enabled}${b.why}${b.sub}`).join('|') + (this.highlight ?? '');
    if (key === this.buttonsKey) return;
    this.buttonsKey = key;
    this.el.cmds.style.setProperty(
      '--cols',
      String(buttons.length > 7 ? Math.ceil(buttons.length / 2) : buttons.length),
    );
    // lo que impide pulsarlo va en lugar del costo, salvo la falta de recursos: ahí basta el costo en rojo
    this.el.cmds.innerHTML = buttons
      .map((b, i) => {
        const block = b.why && b.why !== tr('Faltan recursos') ? `<em>${b.why}</em>` : `<small>${b.sub}</small>`;
        return `<button data-i="${i}" class="${b.enabled ? '' : 'off'} ${b.key === this.highlight ? 'hl' : ''}"><kbd>${b.key === 'Backspace' ? '⌫' : b.key}</kbd>${b.count && b.count > 1 ? `<u>×${b.count}</u>` : ''}${b.img ? `<img class="c-img" src="${b.img}" alt=""${b.tint ? ` style="--role:${b.tint}"` : ''}>` : b.glyph ? `<i class="g">${b.glyph}</i>` : ''}<b>${b.label}</b>${block}</button>`;
      })
      .join('');
  }

  // etiqueta junto al cursor: qué es lo que hay debajo y qué hacer con ello
  private updateHover(s: SimState) {
    const m = this.input.mousePos;
    // solo cuando el cursor está sobre el espacio 3D, no sobre paneles ni el minimapa
    const overWorld = document.elementFromPoint(m.x, m.y) === this.space.renderer.domElement;
    const e = !overWorld || this.input.ui.buildMode || this.input.ui.dragRect ? null : this.input.pick(m.x, m.y);
    if (!e) {
      this.hoverLabel.classList.remove('show');
      return;
    }
    const hasDrones = this.input.selectedUnits().some(u => u.type === 'drone');
    const hasArmy = this.input.selectedUnits().some(u => u.type !== 'drone');
    let name = '',
      act = '',
      cls = '';
    if (e.kind === 'asteroid') {
      name = DEPOSITS[e.res].name;
      act = hasDrones ? tr('Clic derecho: minar') : tr('Selecciona drones para minarlo');
      cls = e.res;
    } else if (e.kind === 'planet') {
      name =
        `${tr('Planeta {0}', e.name)}` +
        (e.owner === this.side ? ' ' + tr('(tuyo)') : e.owner === -1 ? ' ' + tr('(neutral)') : ' ' + tr('(rival)'));
      const hasRobots = this.input.selectedUnits().some(u => UNITS[u.type].cls === 'robot');
      const pct = Math.ceil((e.hp / e.maxHp) * 100);
      name += pct < 100 ? ` ${tr('· {0} % de integridad', pct)}` : '';
      act =
        e.owner === this.side
          ? tr('Te da STAR en cada ledger')
          : !hasArmy
            ? tr('Conquístalo con robots o bombardéalo hasta romperlo')
            : hasRobots
              ? tr('Clic derecho: conquistar · Ctrl + clic derecho: bombardear')
              : tr('Clic derecho: bombardear (al romperse suelta botín y escombros ricos)');
      cls = e.owner === this.side ? 'ally' : e.owner === -1 ? '' : 'enemy';
    } else if (e.kind === 'unit') {
      name = UNITS[e.type].name;
      cls = e.side === this.side ? 'ally' : 'enemy';
      act = e.side !== this.side && (hasArmy || hasDrones) ? tr('Clic derecho: atacar') : '';
    } else {
      name = MODULES[e.type].name + (e.built < 1 ? ` (${Math.floor(e.built * 100)} %)` : '');
      cls = e.side === this.side ? 'ally' : 'enemy';
      act =
        e.side !== this.side
          ? hasArmy || hasDrones
            ? tr('Clic derecho: atacar')
            : ''
          : hasDrones && (e.built < 1 || e.hp < e.maxHp)
            ? tr('Clic derecho: ensamblar / reparar')
            : '';
    }
    this.hoverLabel.className = `hover-label show ${cls}`;
    this.hoverLabel.innerHTML = `<b>${name}</b>${act ? `<span>${act}</span>` : ''}`;
    this.hoverLabel.style.left = `${m.x + 16}px`;
    this.hoverLabel.style.top = `${m.y + 14}px`;
  }

  // ---------- minimapa ----------

  private toMini(x: number, z: number) {
    const W = this.mini.width;
    return { x: (x / (MAP_HALF * 2) + 0.5) * W, y: (z / (MAP_HALF * 2) + 0.5) * W };
  }

  private onMinimap(e: PointerEvent) {
    const r = this.mini.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width - 0.5) * MAP_HALF * 2;
    const z = ((e.clientY - r.top) / r.height - 0.5) * MAP_HALF * 2;
    if (e.button === 2) {
      const ids = [...this.input.ui.selected];
      if (!this.input.rally({ x, z }) && ids.length) this.send({ kind: 'move', units: ids, to: { x, z } });
      return;
    }
    this.space.rig.lookAt(x, z);
  }

  private drawMinimap(s: SimState) {
    // el lienzo es de 400 px y se muestra a ~200: todo se dibuja a doble resolución para que sea nítido
    const c = this.mctx,
      W = this.mini.width,
      k = W / (MAP_HALF * 2);
    c.fillStyle = '#060811';
    c.fillRect(0, 0, W, W);
    // cuadrícula táctica y anillos de radar desde el centro
    c.strokeStyle = 'rgba(120,140,190,0.09)';
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 1; i < 8; i++) {
      const v = Math.round((i / 8) * W) + 0.5;
      c.moveTo(v, 0);
      c.lineTo(v, W);
      c.moveTo(0, v);
      c.lineTo(W, v);
    }
    c.stroke();
    c.strokeStyle = 'rgba(120,140,190,0.12)';
    for (const r of [0.18, 0.34]) {
      c.beginPath();
      c.arc(W / 2, W / 2, r * W, 0, Math.PI * 2);
      c.stroke();
    }
    // barrido del radar
    const sweep = ((performance.now() / 2600) % 1) * Math.PI * 2;
    const grad = c.createConicGradient(sweep, W / 2, W / 2);
    grad.addColorStop(0, 'rgba(46,230,255,0.10)');
    grad.addColorStop(0.08, 'rgba(46,230,255,0)');
    grad.addColorStop(1, 'rgba(46,230,255,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, W, W);

    // Mercado Central: octógono dorado y su zona de acceso
    {
      const p = this.toMini(MARKET.pos.x, MARKET.pos.z),
        r = Math.max(6, MARKET.radius * k);
      c.strokeStyle = 'rgba(253,218,36,0.35)';
      c.setLineDash([3, 4]);
      c.beginPath();
      c.arc(p.x, p.y, MARKET.reach * k, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        c.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
      }
      c.closePath();
      c.fillStyle = 'rgba(253,218,36,0.85)';
      c.fill();
      c.fillStyle = '#06070d';
      c.font = `700 ${Math.round(r * 1.2)}px system-ui`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('$', p.x, p.y + 1);
    }
    // cometa: su trayectoria (aviso) y la cabeza mientras cruza
    if (s.comet) {
      const a = this.toMini(s.comet.from.x, s.comet.from.z),
        b = this.toMini(s.comet.to.x, s.comet.to.z);
      c.strokeStyle = 'rgba(170,230,255,0.55)';
      c.setLineDash([5, 5]);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
      c.setLineDash([]);
      c.lineWidth = 1;
      const h = cometHead(s.comet, s.tick);
      if (h) {
        const p = this.toMini(h.x, h.z);
        c.fillStyle = '#e8fbff';
        c.beginPath();
        c.arc(p.x, p.y, 5, 0, Math.PI * 2);
        c.fill();
      }
    }
    // nebulosas: nubes azules donde el rival puede esconderse
    for (const n of s.nebulae) {
      const p = this.toMini(n.pos.x, n.pos.z),
        r = n.radius * k;
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, 'rgba(70,150,255,0.35)');
      g.addColorStop(1, 'rgba(110,90,255,0.04)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(p.x, p.y, r, 0, Math.PI * 2);
      c.fill();
    }
    // agujeros de gusano: las dos bocas de cada pareja con su color, unidas por una línea punteada
    s.wormholes.forEach((w, i) => {
      const col = WORMHOLE_COLORS[i % WORMHOLE_COLORS.length];
      const a = this.toMini(w.a.x, w.a.z),
        b = this.toMini(w.b.x, w.b.z);
      c.strokeStyle = col;
      c.globalAlpha = 0.25;
      c.setLineDash([3, 6]);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
      c.setLineDash([]);
      c.globalAlpha = 1;
      for (const p of [a, b]) {
        c.beginPath();
        c.arc(p.x, p.y, Math.max(5, w.radius * k), 0, Math.PI * 2);
        c.fillStyle = 'rgba(0,0,0,0.6)';
        c.fill();
        c.lineWidth = 2.5;
        c.strokeStyle = col;
        c.stroke();
        c.lineWidth = 1;
      }
    });
    // agujeros negros: zona de frenado en violeta con el centro negro
    for (const h of s.holes) {
      const p = this.toMini(h.pos.x, h.pos.z),
        r = h.radius * k;
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.22, 'rgba(0,0,0,1)');
      g.addColorStop(0.3, 'rgba(255,170,80,0.75)');
      g.addColorStop(0.5, 'rgba(140,90,255,0.3)');
      g.addColorStop(1, 'rgba(140,90,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(p.x, p.y, r, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(170,120,255,0.45)';
      c.setLineDash([4, 4]);
      c.stroke();
      c.setLineDash([]);
    }
    const col = (side: number) =>
      '#' + SIDE_COLORS[(side === -1 ? -1 : side === this.side ? 0 : 1) as Owner].getHexString();
    // primero planetas y recursos (fondo), luego módulos y unidades (encima)
    for (const e of s.entities.values()) {
      const p = this.toMini(e.pos.x, e.pos.z);
      if (e.kind === 'asteroid') {
        c.fillStyle = DEPOSITS[e.res].color;
        c.globalAlpha = 0.55;
        c.beginPath();
        c.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha = 1;
      } else if (e.kind === 'planet') {
        const r = Math.max(6, e.radius * k);
        c.beginPath();
        c.arc(p.x, p.y, r, 0, Math.PI * 2);
        c.fillStyle =
          e.owner === -1
            ? 'rgba(90,98,140,0.35)'
            : e.owner === this.side
              ? 'rgba(46,230,255,0.22)'
              : 'rgba(255,61,139,0.22)';
        c.fill();
        c.strokeStyle = e.owner === -1 ? 'rgba(154,163,199,0.6)' : col(e.owner);
        c.lineWidth = 1.5;
        c.stroke();
        // arco de captura en curso
        if (e.capture && Math.abs(e.capture) < 1) {
          c.beginPath();
          c.arc(p.x, p.y, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.abs(e.capture) * Math.PI * 2);
          c.strokeStyle = col(e.capture >= 0 ? this.side : 1 - this.side);
          c.lineWidth = 2;
          c.stroke();
        }
      }
    }
    for (const e of s.entities.values()) {
      if (e.kind !== 'module' && e.kind !== 'unit') continue;
      if (hiddenFrom(s, e, this.side)) continue;
      const p = this.toMini(e.pos.x, e.pos.z);
      c.fillStyle = col(e.side);
      if (e.kind === 'module') {
        const r = e.type === 'core' ? 7 : 4.5;
        if (e.type === 'beacon') {
          const k = this.calm ? 0.5 : (performance.now() / 1300) % 1;
          c.strokeStyle = col(e.side);
          c.globalAlpha = 1 - k;
          c.lineWidth = 3;
          c.beginPath();
          c.arc(p.x, p.y, 8 + k * 22, 0, Math.PI * 2);
          c.stroke();
          c.globalAlpha = 1;
          this.star(c, p.x, p.y, 13, 0);
          continue;
        }
        c.fillRect(p.x - r, p.y - r, r * 2, r * 2);
        c.strokeStyle = 'rgba(5,6,12,0.9)';
        c.lineWidth = 1.5;
        c.strokeRect(p.x - r, p.y - r, r * 2, r * 2);
        if (this.input.ui.selected.has(e.id)) {
          c.strokeStyle = '#fdda24';
          c.lineWidth = 2.5;
          c.strokeRect(p.x - r - 3, p.y - r - 3, r * 2 + 6, r * 2 + 6);
        }
      } else {
        const r = UNITS[e.type].cls === 'robot' ? 3.2 : e.type === 'drone' ? 2 : 2.6;
        c.beginPath();
        c.arc(p.x, p.y, r, 0, Math.PI * 2);
        c.fill();
        if (this.input.ui.selected.has(e.id)) {
          c.strokeStyle = '#ffffff';
          c.lineWidth = 1.2;
          c.stroke();
        }
      }
    }
    for (const to of this.rallies()) {
      const p = this.toMini(to.x, to.z);
      c.fillStyle = '#fdda24';
      this.star(c, p.x, p.y, 11, 0);
    }
    // vista de la cámara: trapecio según el giro
    const rig = this.space.rig;
    const t = this.toMini(rig.target.x, rig.target.z);
    const r = rig.framing * 0.45 * k;
    c.save();
    c.translate(t.x, t.y);
    c.rotate(-rig.yaw);
    c.strokeStyle = 'rgba(253,218,36,0.85)';
    c.fillStyle = 'rgba(253,218,36,0.05)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-r * 0.6, -r * 0.5);
    c.lineTo(r * 0.6, -r * 0.5);
    c.lineTo(r, r * 0.5);
    c.lineTo(-r, r * 0.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }

  // ---------- capa 2D sobre el 3D: barras de vida, recuadro y marcador de orden ----------

  /** puntos de reunión de los edificios seleccionados, sin repetir */
  private rallies() {
    const out = new Map<string, { x: number; z: number; from: Module[] }>();
    for (const m of this.input.selectedModules())
      if (m.rally) {
        const key = `${m.rally.x}|${m.rally.z}`,
          r = out.get(key) ?? { ...m.rally, from: [] };
        r.from.push(m);
        out.set(key, r);
      }
    return [...out.values()];
  }
  private star(c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, flat = 1) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + turn + (i * Math.PI) / 5,
        k = i % 2 ? r * 0.44 : r;
      c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k * flat);
    }
    c.closePath();
    c.fill();
  }
  /** edificios seleccionados: hexágono dorado en el suelo y flecha encima, para ver de un vistazo cuáles son */
  private drawPicked(c: CanvasRenderingContext2D) {
    const t = performance.now() / 1000;
    for (const m of this.input.selectedModules()) {
      const r = MODULES[m.type].radius * 1.32,
        pts = Array.from({ length: 6 }, (_, i) =>
          this.input.toScreen(
            new Vector3(
              m.pos.x + Math.cos((i * Math.PI) / 3 + Math.PI / 6) * r,
              0.6,
              m.pos.z + Math.sin((i * Math.PI) / 3 + Math.PI / 6) * r,
            ),
          ),
        );
      if (pts.some(p => !p.visible)) continue;
      c.beginPath();
      for (const p of pts) c.lineTo(p.x, p.y);
      c.closePath();
      c.fillStyle = 'rgba(253,218,36,0.16)';
      c.fill();
      c.strokeStyle = 'rgba(5,8,18,0.7)';
      c.lineWidth = 6;
      c.stroke();
      c.strokeStyle = '#fdda24';
      c.lineWidth = 3;
      c.stroke();
      const top = this.input.toScreen(new Vector3(m.pos.x, 23, m.pos.z)),
        y = top.y + (this.calm ? 0 : Math.sin(t * 4) * 3);
      c.beginPath();
      c.moveTo(top.x - 10, y - 13);
      c.lineTo(top.x + 10, y - 13);
      c.lineTo(top.x, y);
      c.closePath();
      c.strokeStyle = 'rgba(5,8,18,0.8)';
      c.lineWidth = 4;
      c.stroke();
      c.fillStyle = '#fdda24';
      c.fill();
    }
  }
  /** signo sobre cada dron sin trabajo */
  private drawIdle(c: CanvasRenderingContext2D) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = "800 14px 'Inter Tight', sans-serif";
    for (const u of this.idleList) {
      const w = this.view.worldPoint(u);
      w.y += 6;
      const p = this.input.toScreen(w);
      if (!p.visible) continue;
      const y = p.y - 10;
      c.beginPath();
      c.arc(p.x, y, 9, 0, Math.PI * 2);
      c.fillStyle = '#ffb238';
      c.fill();
      c.strokeStyle = 'rgba(5,8,18,0.8)';
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = '#1b1000';
      c.fillText('!', p.x, y + 0.5);
    }
  }
  /** estrella que marca a dónde irán las unidades nuevas, unida a sus edificios */
  private drawRally(c: CanvasRenderingContext2D) {
    const t = performance.now() / 1000,
      still = this.calm;
    for (const to of this.rallies()) {
      const p = this.input.toScreen(new Vector3(to.x, 0.5, to.z));
      if (!p.visible) continue;
      c.strokeStyle = 'rgba(253,218,36,0.6)';
      c.lineWidth = 2;
      c.setLineDash([9, 8]);
      c.lineDashOffset = still ? 0 : -t * 26;
      for (const m of to.from) {
        const a = this.input.toScreen(new Vector3(m.pos.x, 0.5, m.pos.z));
        if (a.visible) {
          c.beginPath();
          c.moveTo(a.x, a.y);
          c.lineTo(p.x, p.y);
          c.stroke();
        }
      }
      c.setLineDash([]);
      // onda en el suelo y estrella flotando encima
      const k = still ? 0.4 : (t * 0.7) % 1;
      c.strokeStyle = `rgba(253,218,36,${0.8 * (1 - k)})`;
      c.beginPath();
      c.ellipse(p.x, p.y, 8 + k * 24, (8 + k * 24) * 0.5, 0, 0, Math.PI * 2);
      c.stroke();
      const y = p.y - 24 - (still ? 0 : Math.sin(t * 3) * 3);
      c.fillStyle = 'rgba(5,8,18,0.75)';
      this.star(c, p.x, y + 1.5, 18, 0);
      c.fillStyle = '#fdda24';
      this.star(c, p.x, y, 14, 0);
      c.font = "650 13px 'Inter Tight', sans-serif";
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(5,8,18,0.85)';
      c.strokeText(tr('Punto de reunión'), p.x, p.y + 12);
      c.fillStyle = '#fff';
      c.fillText(tr('Punto de reunión'), p.x, p.y + 12);
    }
  }
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  private drawOverlay(s: SimState) {
    const c = this.octx,
      dpr = devicePixelRatio;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, this.overlay.width, this.overlay.height);
    const sel = this.input.ui.selected;
    for (const e of s.entities.values()) {
      if (e.kind !== 'unit' && e.kind !== 'module') continue;
      if (hiddenFrom(s, e, this.side)) continue;
      const damaged = e.hp < e.maxHp;
      if (!sel.has(e.id) && !damaged && !(e.kind === 'module' && e.built < 1)) continue;
      const wp = this.view.worldPoint(e);
      wp.y += e.kind === 'unit' ? UNITS[e.type].radius + 2 : 16;
      const sp = this.input.toScreen(wp);
      if (!sp.visible) continue;
      const w = Math.max(
        18,
        Math.min(60, (e.kind === 'unit' ? UNITS[e.type].radius : MODULES[e.type].radius) * sp.scale * 2),
      );
      const k = Math.max(0, e.hp / e.maxHp);
      c.fillStyle = 'rgba(0,0,0,0.6)';
      c.fillRect(sp.x - w / 2 - 1, sp.y - 1, w + 2, 5);
      c.fillStyle = k > 0.6 ? '#4ade80' : k > 0.3 ? '#fdda24' : '#ff5468';
      c.fillRect(sp.x - w / 2, sp.y, w * k, 3);
    }
    this.drawPicked(c);
    this.drawIdle(c);
    this.drawRally(c);
    const r = this.input.ui.dragRect;
    if (r) {
      c.strokeStyle = 'rgba(253,218,36,0.9)';
      c.fillStyle = 'rgba(253,218,36,0.08)';
      c.lineWidth = 1;
      c.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
      c.strokeRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
    }
    const ping = this.input.ui.ping;
    if (ping) {
      const sp = this.input.toScreen(new Vector3(ping.pos.x, 0.5, ping.pos.z));
      const k = ping.age / 0.8;
      c.strokeStyle = ping.kind === 'attack' ? `rgba(255,84,104,${1 - k})` : `rgba(74,222,128,${1 - k})`;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(sp.x, sp.y, 6 + k * 14, (6 + k * 14) * 0.5, 0, 0, Math.PI * 2);
      c.stroke();
    }
  }

  showEnd(s: SimState, onRestart: () => void, opts: { label?: string; extra?: string } = {}) {
    const win = s.winner === this.side;
    const d = document.createElement('div');
    d.className = 'endscreen';
    const champ: Side = s.winner === 1 ? 1 : 0,
      core = coreOf(s, this.side),
      wonder = s.players[champ].beaconLedgers >= BEACON_LEDGERS_TO_WIN;
    d.innerHTML = `<div class="panel ${win ? 'win' : 'lose'}">
      <h1>${win ? tr('Victoria') : tr('Derrota')}</h1>
      <p>${wonder ? (win ? tr('{0} aguantó hasta el quórum', wonderName(this.side)) : tr('El rival mantuvo en pie su Maravilla, {0}, durante 2,5 minutos', wonderName(champ))) : s.winReason}</p>
      ${wonder && !win ? `<p class="muted">${tr('La próxima vez: cuando salga su aviso arriba, tócalo para verla y ataca con todo.')}</p>` : ''}
      <p class="muted">${tr('Ledger #{0} · {1} min · Núcleo {2}', s.ledger, Math.floor(s.tick / TICK_HZ / 60), core ? tr('en pie') : tr('destruido'))}</p>
      ${opts.extra ? `<p class="settle">${opts.extra}</p>` : ''}
      <button>${opts.label ?? tr('Jugar de nuevo')}</button></div>`;
    d.querySelector('button')!.addEventListener('click', () => {
      d.remove();
      onRestart();
    });
    this.root.appendChild(d);
  }

  destroy() {
    this.root.remove();
    this.overlay.remove();
  }
}
