import { LOCALE, tr } from './i18n';
import './style.css';
import { aiThink, createAi, type AiMemory, type Difficulty } from './sim/ai';
import { DT, ERAS, LEDGER_TICKS, TICK_HZ } from './sim/defs';
import { addUnit, applyCommand, coreOf, createSim, freePorts, modules, step, units, type SideCommand } from './sim/sim';
import type { Command, Side, SimState } from './sim/types';
import { createSpaceScene } from './render/scene';
import { canPlayOnChain, loadWallet, saveWallet } from './chain/session';
import type { Coin } from './chain/duel';
import { showLoader } from './ui/loader';
import { setSideColors } from './render/forge';
import { GameView } from './render/view';
import { Hud } from './ui/hud';
import { Guide, guideDone } from './ui/guide';
import { ask, type Choice } from './ui/dialog';
import { setMusic, warmMusic } from './ui/audio';
import { guardExit, PLAY, releaseExit } from './ui/exit';
import { beforeRefresh } from './ui/fresh';
import {
  loadBattle,
  loadWar,
  packWar,
  storeBattle,
  storeWar,
  unpackWar,
  type BattleSave,
  type WarSave,
} from './sim/save';
import { Input } from './ui/input';
import { kindOf, RESOURCES } from './world/resources';
import {
  consumeLoadout,
  discover,
  loadWorld,
  savedWorld,
  saveWorld,
  settleMatch,
  tickLedger,
  type MatchLoadout,
  type Sector,
  type WorldState,
} from './world/economy';
import { WorldHud } from './world/hud';
import { WORLD_PATH, wonIn } from './world/missions';
import { seeStop } from './world/route';
import { galaxyForProject, starSize, type RavenSnapshot } from './world/atlas';
import { showMenu } from './world/menu';
import { Universe } from './world/universe';
import type { ConquestGame, Siege } from './conquest/game';
import { encodeOrders, mapOf, TICK_HZ as BATTLE_HZ, type State as BattleState } from './conquest/sim';
import {
  catalogEntry,
  claimPlanet,
  factionIndex,
  factionOf,
  FACTIONS,
  leaning,
  ownerOf,
  SIEGE_STAR,
  siegeLevel,
  syncOwners,
  walletSide,
  type FactionId,
  type SiegeLevel,
} from './world/factions';
import { worldOfGalaxy } from './world/planets';
import type { Project } from './conquest/projects';
import { nodeSlug, NODES } from './world/ecosystem';
import type { SurfaceGame } from './surface/game';
import { surfaceOf, WORLDS as SURFACES } from './surface/worlds';

const LOCAL: Side = 0;
const app = document.getElementById('app')!;
const space = createSpaceScene(app);
if (import.meta.env.DEV) (window as unknown as { __space: typeof space }).__space = space; // para medir cuánto cuesta un cuadro

interface Game {
  sim: SimState;
  ai: AiMemory;
  view: GameView;
  input: Input;
  hud: Hud;
  guide: Guide | null;
  pending: Command[];
  ended: boolean;
  /** escaparate de diseños: no se guarda */ demo: boolean;
}
let game: Game | null = null;
let paused = false;
let speed = 1;

// Universo Stellar: el mundo abierto donde se descubre el ecosistema y desde el que se lanzan las partidas
interface Cosmos {
  world: WorldState;
  universe: Universe;
  hud: WorldHud;
  ledgerAcc: number;
}
let cosmos: Cosmos | null = null;
const LEDGER_SECONDS = 5;
const RETURN_KEY = 'stellar-conquer.return';
/** partida en curso en esta pestaña: si la página se recarga, se retoma sin pasar por el menú */
const LIVE_KEY = 'stellar-conquer.live';
function setLive(what: 'war' | 'battle' | null) {
  try {
    if (what) sessionStorage.setItem(LIVE_KEY, JSON.stringify(what));
    else sessionStorage.removeItem(LIVE_KEY);
  } catch {
    /* sin almacenamiento */
  }
}
/** recarga por decisión del juego: ni aviso del navegador ni retomar */
function reload() {
  releaseExit();
  setLive(null);
  location.reload();
}
/** igual, pero sin ?conquista en la dirección: si no, abriría otra batalla */
function home() {
  history.replaceState(null, '', `${location.pathname}${PLAY}`);
  reload();
}
/** hay una versión nueva publicada: se guarda y se vuelve al mismo sitio. Con la batalla ya terminada no: se cobra primero */
beforeRefresh(() => {
  if (conquest?.over || game?.ended) return false;
  flush();
  if (cosmos)
    try {
      sessionStorage.setItem(RETURN_KEY, '1');
    } catch {
      /* sin almacenamiento: vuelve al menú */
    }
  releaseExit();
  showLoader(app, tr('Hay una versión nueva'), tr('Actualizando el juego. Tu avance está guardado.'));
  return true;
});
/** trae en segundo plano lo que se usa bajo demanda: nada tarda al pulsarlo ni falla si se publica otra versión */
function warmUp() {
  const parts = [
    () => import('./conquest/game'),
    () => import('./surface/game'),
    () => import('./chain/galaxy'),
    () => import('./chain/wallet'),
    () => import('./chain/mine'),
    () => import('./chain/rewards'),
    () => import('./chain/duel'),
    () => import('./chain/market'),
    () => import('./chain/dex'),
    () => import('./chain/anchor'),
    () => import('./chain/supply'),
    () => import('./chain/profile'),
    () => import('./chain/bridge'),
  ];
  void (async () => {
    for (const load of parts) {
      await new Promise(ok => setTimeout(ok, 250));
      await load().catch(() => {
        /* se vuelve a pedir al usarlo */
      });
    }
  })();
}
const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;

/** colores de los dos lados: el tuyo es el de tu bando en todos los modos */
function sideColors(): [string, string, [number, number]] {
  const me = factionOf(savedWorld()?.faction ?? leaning()) ?? FACTIONS[0];
  const foe = me.id === 'pulsar' ? FACTIONS[0] : FACTIONS[1];
  return [me.color, foe.color, [factionIndex(me.id), factionIndex(foe.id)]];
}

// Menú de entrada: un camino principal (el Universo), las partidas a medias y el entrenamiento suelto.
let closeMenu: (() => void) | null = null;
function showLobby() {
  setMusic('universe');
  const w = loadWar(),
    b = loadBattle<BattleState, SiegeTarget>();
  closeMenu = showMenu(app, {
    universe: () => void enterUniverse(),
    battle: level => void startConquest(level),
    war: async level => {
      const go = await overWar();
      if (go === 'resume') resumeWar(loadWar()!);
      else if (go) start(level);
    },
    date: loadAtlas().then(a => a?.generatedAt ?? null),
    saved: [
      ...(w
        ? [
            {
              id: 'war',
              name: w.sector ? tr('Guerra total en la Frontera') : tr('Guerra total'),
              note: `${clock(w.sim.tick / TICK_HZ)} · ${tr('Era {0}', ERAS[w.sim.players[LOCAL].era].name)}`,
              resume: () => resumeWar(w),
              drop: () => storeWar(null),
            },
          ]
        : []),
      ...(b
        ? [
            {
              id: 'battle',
              name: b.target ? tr('Batalla por un planeta') : tr('Batalla rápida'),
              note: tr('{0} jugados', clock(b.state.tick / BATTLE_HZ)),
              resume: () => void resumeBattle(b),
              drop: () => storeBattle(null),
            },
          ]
        : []),
    ],
  });
}

/** si hay una Guerra total a medias, empezar otra la borra: que lo decida el jugador */
async function overWar(): Promise<'new' | 'resume' | null> {
  const w = loadWar();
  if (!w) return 'new';
  const pick = await ask(
    app,
    tr('Tienes una Guerra total a medias'),
    tr('Llevas {0} de partida. Si empiezas otra, esa se borra.', clock(w.sim.tick / TICK_HZ)),
    [
      { id: 'resume', label: tr('Continuar la guardada'), kind: 'main' },
      { id: 'new', label: tr('Empezar una nueva'), kind: 'danger' },
    ],
  );
  return pick as 'new' | 'resume' | null;
}

let asking = false;
/** pregunta de salida: la partida se detiene mientras está abierta. Devuelve null si el jugador se queda */
async function askLeave(title: string, text: string, choices: Choice[]): Promise<string | null> {
  if (asking) return null;
  asking = true;
  if (conquest) conquest.waiting = true;
  const pick = await ask(app, title, text, [{ id: 'stay', label: tr('Seguir jugando'), kind: 'main' }, ...choices]);
  asking = false;
  if (conquest) conquest.waiting = false;
  return pick === 'stay' ? null : pick;
}

/** guarda la Guerra total en este navegador */
function saveWar(): boolean {
  if (!game || game.ended || game.demo) return false;
  return storeWar(
    packWar(game.sim, game.ai, {
      sector: matchCtx?.sector?.id ?? null,
      speed,
      camera: space.rig.aim,
      groups: [...game.input.ui.groups],
    }),
  );
}
async function leaveWar() {
  if (!game || game.ended) {
    reload();
    return;
  }
  const ok = saveWar(),
    fromUniverse = !!matchCtx;
  const pick = await askLeave(
    tr('¿Salir de la Guerra total?'),
    ok
      ? tr('Tu partida ya está guardada en este navegador. Puedes continuarla cuando quieras desde el menú.')
      : tr('Este navegador no deja guardar partidas: si sales, la pierdes.'),
    [
      ...(ok ? [{ id: 'save', label: tr('Guardar y salir') }] : []),
      { id: 'drop', label: tr('Abandonar la partida'), note: tr('Se borra lo que llevas'), kind: 'danger' },
    ],
  );
  if (!pick) return;
  if (pick === 'drop') storeWar(null);
  else saveWar();
  game.ended = true;
  if (fromUniverse)
    try {
      sessionStorage.setItem(RETURN_KEY, '1');
    } catch {
      /* sin almacenamiento: vuelve al menú */
    }
  reload();
}
async function leaveUniverseTo() {
  if (!cosmos) return;
  saveWorld(cosmos.world);
  const pick = await askLeave(tr('¿Salir del juego?'), tr('Tu avance ya está guardado en este navegador.'), [
    { id: 'menu', label: tr('Ir al menú') },
    { id: 'out', label: tr('Salir a la portada') },
  ]);
  if (pick === 'menu') reload();
  if (pick === 'out') {
    releaseExit();
    location.assign(location.pathname);
  }
}

// Conquista: el juego corto. Se carga aparte para no pesar en el menú
let conquest: ConquestGame | null = null;
const AGAIN_KEY = 'stellar-conquer.conquest';
/** batalla por un proyecto: su slug y el dueño con el que empezó el mapa */
interface SiegeTarget {
  slug: string;
  initial: FactionId | null;
  /** sin wallet: la batalla no toca la red */ practice?: boolean;
  /** número de duelo si el piloto apostó por sí mismo, y la semilla de esa batalla */ duel?: {
    coin: Coin;
    id: number;
    seed: number;
  };
}

/** prepara la batalla por un planeta del Universo; null si el proyecto ya no está en los datos o no hay bando */
function buildSiege(
  atlas: RavenSnapshot | null,
  t: SiegeTarget,
  onChain: boolean,
): { siege: Siege; level: SiegeLevel } | null {
  const project = atlas?.projects.find(p => p.s === t.slug),
    world = loadWorld(),
    me = factionOf(world.faction);
  if (!project || !me) return null;
  const owner = factionOf(ownerOf(world, t.slug, t.initial)),
    level = catalogEntry(t.slug, onChain)?.level ?? siegeLevel(starSize(project));
  // un planeta libre lo defienden sus guardianes, con el color de otro bando para que se distingan
  const foe =
    owner && owner !== me ? owner : { name: tr('sus guardianes'), color: FACTIONS.find(f => f !== me)!.color };
  return {
    level,
    siege: {
      project: project as unknown as Project,
      world: worldOfGalaxy(galaxyForProject(project)),
      me,
      foe,
      onChain,
      staked: !!t.duel,
      async onWin(log, seed, confirmed) {
        // el planeta solo cambia de dueño si el contrato, tras repetir la batalla, dice que ganaste
        const receipt = onChain ? await (await import('./chain/galaxy')).conquer(encodeOrders(log)) : null;
        if (receipt) confirmed(receipt.ledger);
        const paid = t.duel
          ? await import('./chain/duel')
              .then(c => c.claim(t.duel!.coin, loadWallet()!.id, t.duel!.id))
              .catch(() => null)
          : null;
        // el botín del planeta: si falla, queda esperando en «Mis planetas»
        const loot = receipt
          ? await import('./chain/mine')
              .then(c => (receipt.planet.player === loadWallet()?.id ? c.extract(t.slug) : null))
              .catch(() => null)
          : null;
        // el premio va directo a la wallet; si la red falla se cobra solo al volver al Universo
        const prize = receipt
          ? await import('./chain/rewards')
              .then(c => c.claimWin(seed))
              .then(
                p => p.paid,
                e => {
                  console.warn('Premio pendiente:', e);
                  return null;
                },
              )
          : null;
        // deja constancia en los mercados abiertos sobre este planeta; no hace esperar al jugador
        if (receipt) void import('./chain/market').then(c => c.observe(t.slug)).catch(e => console.warn('Mercado:', e));
        const w = loadWorld(),
          r = claimPlanet(w, t.slug, project.n, t.initial, !!receipt);
        if (r.ok || receipt) {
          wonIn(w, galaxyForProject(project));
          saveWorld(w);
        }
        let text = r.ok
          ? receipt
            ? tr('{0} ahora es de {1}.', project.n, me.name)
            : tr('{0} ahora es de {1}. Ganaste {2} STAR.', project.n, me.name, SIEGE_STAR)
          : r.msg;
        if (receipt && receipt.planet.player !== loadWallet()?.id)
          text = tr(
            'Ganaste, pero un aliado conquistó {0} antes que tú: ya es de {1} y lo conserva él.',
            project.n,
            me.name,
          );
        if (receipt)
          text += ` ${
            prize
              ? tr(
                  'Llegó a tu wallet: {0}.',
                  Object.entries(prize)
                    .map(([a, n]) => `${n} ${a}`)
                    .join(', '),
                )
              : tr('Tu premio llegará a la wallet cuando vuelvas al Universo.')
          }`;
        if (t.duel)
          text += ` ${paid === null ? tr('Cobra tu apuesta en «Pronósticos».') : tr('Cobraste {0} de tu apuesta.', `${paid.toLocaleString(LOCALE, { maximumFractionDigits: 2 })} ${t.duel.coin}`)}`;
        if (loot)
          text += ` ${tr('Extrajiste {0} de {1}.', loot.toLocaleString(LOCALE, { maximumFractionDigits: 2 }), RESOURCES[await kindOf(t.slug)].name)}`;
        return receipt
          ? {
              text: `${tr('{0} Confirmado en el ledger {1}.', text, receipt.ledger.toLocaleString(LOCALE))}`,
              url: `https://stellar.expert/explorer/testnet/tx/${receipt.hash}`,
            }
          : { text };
      },
    },
  };
}

/** abre la batalla en el contrato y devuelve la semilla que sacó la red; null si no hay conexión con Stellar */
async function openBattle(
  { slug, practice }: SiegeTarget,
  show: Promise<void> = Promise.resolve(),
): Promise<number | null> {
  if (practice || !canPlayOnChain(loadWallet())) return null;
  const me = loadWorld().faction;
  if (!me) return null;
  // con la animación de ataque en pantalla, la espera solo se enseña si la red tarda más que ella
  let wait: ReturnType<typeof showLoader> | null = null,
    now = 0,
    ready = false;
  void show.then(() => {
    if (ready) return;
    wait = showLoader(
      app,
      tr('Abriendo la batalla en Stellar'),
      tr('La red sortea el mapa para que nadie pueda elegirlo.'),
      [tr('Preparar tu wallet'), tr('Firmar y sortear el mapa en la red')],
    );
    wait.step(now);
  });
  const late = new Promise<never>((_, no) => setTimeout(() => no(new Error(tr('La red tardó demasiado'))), 40_000));
  try {
    return (
      await Promise.race([
        import('./chain/galaxy').then(c =>
          c.startBattle(slug, factionIndex(me), () => {
            now = 1;
            wait?.step(1);
          }),
        ),
        late,
      ])
    ).seed;
  } catch (e) {
    console.warn('Batalla sin red:', e);
    return null;
  } finally {
    ready = true;
    (wait as ReturnType<typeof showLoader> | null)?.remove();
  }
}

/** abre la batalla y apuesta por ti con la misma firma; si algo falla no se juega, para no apostar a ciegas */
async function openStake(slug: string, stake: number, coin: Coin): Promise<{ coin: Coin; id: number; seed: number }> {
  const wait = showLoader(
    app,
    tr('Apostando {0} por ti', `${stake} ${coin}`),
    tr('Tu passkey firma la apuesta y la batalla juntas.'),
    [tr('Preparar tu wallet'), tr('Firmar y sortear el mapa en la red')],
  );
  try {
    const { openDuel } = await import('./chain/duel');
    return { coin, ...(await openDuel(slug, factionIndex(loadWorld().faction!), stake, coin, () => wait.step(1))) };
  } finally {
    wait.remove();
  }
}

/** al irte sin ganar, avisa al contrato: quien apostó en tu contra puede cobrar ya */
async function giveUp() {
  const wait = showLoader(app, tr('Cerrando tu apuesta'), tr('Se registra que esta batalla no la ganaste.'));
  await Promise.race([
    import('./chain/galaxy').then(c => c.resign()).catch(e => console.warn('Sin registrar la derrota:', e)),
    new Promise(ok => setTimeout(ok, 20_000)),
  ]);
  wait.remove();
}

async function startConquest(
  level: Difficulty,
  seed = (Math.random() * 2 ** 31) >>> 0,
  target: SiegeTarget | null = null,
  saved: BattleSave<BattleState, SiegeTarget> | null = null,
  /** semilla si la batalla ya se abrió en la red */ ready?: number | null,
) {
  leaveLobby();
  setMusic('conquest');
  const [{ ConquestGame }, atlas, net] = await Promise.all([
    import('./conquest/game'),
    loadAtlas(),
    saved ? null : target?.duel ? target.duel.seed : ready !== undefined ? ready : target ? openBattle(target) : null,
  ]);
  // en la red manda el mapa que repetirá el contrato; sin él sale de la semilla
  let onChain = saved ? saved.onChain : net !== null,
    map = mapOf(seed);
  if (onChain && !saved)
    try {
      map = await import('./chain/galaxy').then(c => c.mapOnChain(net!));
    } catch (e) {
      console.warn('Sin saber el mapa de la red:', e);
      onChain = false;
    }
  if (import.meta.env.DEV && query.has('mapa')) map = Number(query.get('mapa'));
  const battle = target && buildSiege(atlas, target, onChain);
  // una batalla guardada conserva la defensa con la que empezó, que es la que recuerda el contrato
  const real = saved ? level : (battle?.level ?? level);
  const quit = async (again: boolean, won: boolean) => {
    saveBattle = () => false; // que el guardado de última hora no la reviva
    storeBattle(null);
    if (target?.duel && !won) await giveUp();
    try {
      // la revancha es una batalla normal: volver a apostar se decide otra vez en el universo
      if (again)
        sessionStorage.setItem(AGAIN_KEY, JSON.stringify({ level, target: target && { ...target, duel: undefined } }));
      else if (target) sessionStorage.setItem(RETURN_KEY, JSON.stringify({ slug: target.slug, won }));
    } catch {
      /* sin almacenamiento: vuelve al menú */
    }
    home();
  };
  const store = () =>
    !!conquest &&
    !conquest.over &&
    storeBattle({ v: 1, at: saved?.at ?? opened, state: conquest.state, level: real, target, onChain });
  const opened = Date.now();
  saveBattle = store;
  const leave = async () => {
    if (!conquest || conquest.over) {
      void quit(false, false);
      return;
    }
    const ok = store();
    const pick = await askLeave(
      tr('¿Salir de la batalla?'),
      onChain
        ? tr('Está guardada. Tienes una hora desde que empezó para terminarla y que cuente en Stellar.')
        : tr('Está guardada en este navegador. Puedes continuarla desde el menú.'),
      [
        ...(ok ? [{ id: 'save', label: tr('Guardar y salir') }] : []),
        {
          id: 'drop',
          label: tr('Abandonar la batalla'),
          note: target?.duel ? tr('Pierdes lo apostado si alguien fue en tu contra') : undefined,
          kind: 'danger',
        },
      ],
    );
    if (pick === 'drop') void quit(false, false);
    else if (pick === 'save') {
      store();
      if (target)
        try {
          sessionStorage.setItem(RETURN_KEY, '1');
        } catch {
          /* vuelve al menú */
        }
      home();
    }
  };
  conquest = new ConquestGame(
    app,
    space,
    real,
    (atlas?.projects ?? []) as unknown as Project[],
    net ?? seed,
    (again, won) => {
      if (conquest && !conquest.over) void leave();
      else void quit(again, won);
    },
    battle?.siege ?? null,
    savedWorld()?.faction,
    saved?.state ?? null,
    map,
  );
  setLive('battle');
  guardExit(
    () => void leave(),
    () => !!conquest && !conquest.over,
  );
  if (import.meta.env.DEV) (window as unknown as { __conquest: ConquestGame }).__conquest = conquest;
}
let saveBattle: () => boolean = () => false;
const BATTLE_HOUR = 55 * 60_000;
/** retoma una batalla; pasada la hora del contrato ya no puede contar en la red y sigue como práctica */
function resumeBattle(b: BattleSave<BattleState, SiegeTarget>) {
  const live = b.onChain && Date.now() - b.at < BATTLE_HOUR;
  return startConquest(
    b.level as Difficulty,
    b.state.seed,
    b.target && { ...b.target, duel: live ? b.target.duel : undefined },
    { ...b, onChain: live },
  );
}

function leaveLobby() {
  closeMenu?.();
  closeMenu = null;
}

async function loadAtlas(): Promise<RavenSnapshot | null> {
  try {
    return (await import('./world/data/raven.json')).default as unknown as RavenSnapshot;
  } catch {
    return null;
  }
}

// Mundos: se baja a pie a un proyecto grande. No recarga la página: el universo se guarda y se vuelve a montar al salir
let surface: SurfaceGame | null = null;
async function landOn(id: string) {
  const node = NODES.find(n => n.id === id),
    spot = surfaceOf(id);
  if (!node || !spot) return;
  const from = cosmos?.universe;
  let parts;
  // primero se descarga: sin el mundo no se abandona el universo
  try {
    parts = await Promise.all([import('./surface/game'), loadAtlas()]);
  } catch {
    cosmos?.hud.toast(tr('No se pudo cargar este mundo. Revisa tu conexión y vuelve a intentarlo.'), 'bad');
    return;
  }
  if (from !== cosmos?.universe) return;
  const [{ SurfaceGame }, atlas] = parts;
  await from?.dive(id);
  if (from !== cosmos?.universe) return;
  leaveLobby();
  leaveUniverse();
  surface?.dispose();
  setMusic('universe');
  const world = loadWorld(),
    slug = nodeSlug(id),
    open = WORLD_PATH.map(p => SURFACES.find(w => w.node === p)!).find(
      w => w.node !== id && !world.discovered.includes(w.node),
    );
  seeStop('land');
  const next = open && NODES.find(n => n.id === open.node);
  surface = new SurfaceGame(app, space, {
    world: spot,
    node,
    project: atlas?.projects.find(p => p.s === slug) ?? null,
    color: (factionOf(world.faction) ?? FACTIONS[0]).color,
    pilot: tr('Piloto de {0}', factionOf(world.faction)?.name ?? 'Stellar'),
    next: next ? { node: next.id, name: next.name } : null,
    known: world.discovered.includes(id),
    onSolved() {
      const w = loadWorld(),
        r = discover(w, id, node.reward!);
      if (r.ok) saveWorld(w);
      return r.ok ? r.msg : null;
    },
    onLeave(to) {
      if (to) {
        void landOn(to);
        return;
      }
      surface?.dispose();
      surface = null;
      void enterUniverse(null, id);
    },
  });
  guardExit(() => surface?.leave(null));
  if (import.meta.env.DEV) (window as unknown as { __surface: SurfaceGame }).__surface = surface;
}

/** `at`: nodo junto al que aparece la nave al salir de un mundo */
async function enterUniverse(back: { slug: string; won: boolean } | null = null, at: string | null = null) {
  leaveLobby();
  setMusic('universe');
  const wait = showLoader(app, tr('Entrando al universo'));
  const [atlas] = await Promise.all([loadAtlas(), new Promise(ok => setTimeout(ok, 60))]); // deja pintar el logo antes de construir
  const world = loadWorld(),
    sworn = walletSide(),
    turned = !!sworn && !!world.faction && world.faction !== sworn;
  const save = () => saveWorld(world);
  // se puede elegir otro bando en la portada o tras borrar el progreso, pero el de la wallet no cambia
  if (sworn && world.faction !== sworn) {
    world.faction = sworn;
    save();
  }
  // el universo se crea primero: el HUD puede abrir la ayuda (y congelar la nave) al construirse
  let hud: WorldHud | null = null;
  const universe = new Universe(
    space,
    world,
    app,
    {
      onNode: n => hud?.setNode(n),
      onObservatory: () => hud?.toggleObservatory(),
      onGalaxy: g => hud?.setGalaxy(g),
      onGate: g => hud?.openGate(g),
      onStar: st => hud?.setStar(st),
      onRoute: r => hud?.setRoute(r),
      onScout: s => hud?.scouted(s),
      onSeat: seat => hud?.setSeat(seat),
    },
    atlas,
  );
  wait.remove();
  hud = new WorldHud(
    app,
    world,
    {
      onChange: () => {
        save();
        universe.refresh();
      },
      onLaunch: sector => void launch(sector),
      onWar: () => universe.flyToWar(),
      onJump: id => universe.jump(id),
      onZoom: f => universe?.view(f),
      onSeat: s => universe?.seat(s),
      onLesson: () => universe?.lesson(),
      onNextTarget: async () => {
        // con el mapa compartido ya leído: si no, puede mandar a un planeta que tu bando acaba de ganar
        await Promise.race([mapRead, new Promise(ok => setTimeout(ok, 4000))]);
        const s = universe.nextTarget();
        if (s && cosmos?.universe === universe) universe.flyToStar(s.kind, s.index);
      },
      targetSlug: () => {
        const s = universe.nextTarget();
        return s ? (universe.siege(s)?.slug ?? null) : null;
      },
      onScouts: () => universe.deployScouts(),
      star: i => universe.projects.find(s => s.index === i) ?? null,
      siege: s => universe.siege(s),
      home: () => universe.home,
      control: g => universe.control(g),
      onWallet: () => void joinSide(world),
      onConquer: async (s, practice, stake, coin = 'XLM') => {
        const k = universe.siege(s);
        if (!k) return;
        const half = loadBattle<BattleState, SiegeTarget>();
        if (half?.target?.slug === k.slug) {
          const pick = await ask(
            app,
            tr('Esta batalla está a medias'),
            tr('Llevas {0}. ¿La continúas?', clock(half.state.tick / BATTLE_HZ)),
            [
              { id: 'yes', label: tr('Continuar la guardada'), kind: 'main' },
              { id: 'new', label: tr('Empezar de nuevo') },
            ],
          );
          if (!pick) return;
          if (pick === 'yes') {
            leaveUniverse();
            void resumeBattle(half);
            return;
          }
        }
        // sin el juego descargado no se apuesta ni se ataca
        warmMusic('conquest');
        try {
          await import('./conquest/game');
        } catch {
          hud?.warn(tr('No se pudo cargar la batalla. Revisa tu conexión y vuelve a intentarlo.'));
          return;
        }
        let duel;
        if (stake) {
          try {
            duel = await openStake(k.slug, stake, coin);
          } catch (e) {
            hud?.warn(e instanceof Error ? e.message : tr('No se pudo completar'));
            if ((e as { code?: number }).code === 8) void joinSide(world, true);
            return;
          }
        }
        // el ataque se ve mientras la red abre la batalla y se descarga el juego
        const target: SiegeTarget = { slug: k.slug, initial: k.initial, practice, duel },
          show = (setMusic('conquest', true), universe.assault(s));
        const [seed] = await Promise.all([duel ? duel.seed : openBattle(target, show), show]);
        if (cosmos?.universe !== universe) return;
        leaveUniverse();
        void startConquest(k.level, undefined, target, null, seed);
      },
      onMarks: (stops, color) => universe.mark(stops, color),
      onHunt: galaxy => {
        const s = universe.nextTarget(galaxy);
        if (s) universe.flyToStar(s.kind, s.index);
        return !!s;
      },
      onLand: id => void landOn(id),
      setFrozen: f => {
        universe.frozen = f;
      },
      onFlyToStar: (kind, index) => universe.flyToStar(kind, index),
      searchTargets: () => universe.targets(),
      onNavigate: t => universe.navigate(t),
      onSteer: (x, y, held) => universe.steer(x, y, held),
      onSheet: open => {
        universe.covered = open;
      },
    },
    atlas,
  );
  hud.setSeat(universe.seatNow);
  cosmos = { world, universe, hud, ledgerAcc: 0 };
  // solo en desarrollo: acceso desde la consola para probar (p. ej. __cosmos.universe.flyTo(...))
  if (import.meta.env.DEV) (window as unknown as { __cosmos: Cosmos }).__cosmos = cosmos;
  guardExit(() => void leaveUniverseTo());
  if (back) universe.arrive(back.slug, back.won);
  else if (at) universe.warpTo(at);
  else void universe.launch();
  save();
  if (turned) hud.toast(tr('Tu wallet ya juega con {0} en Stellar', factionOf(sworn)!.name), 'info');
  void joinSide(world);
  mapRead = syncMap(cosmos);
  void collectPrizes(cosmos);
  setTimeout(warmUp, 4000);
}

/** trae el mapa compartido de la red y lo repite cada minuto mientras se juega */
/** una wallet que ya jugó tiene bando fijo en el contrato: el universo se pone de su lado */
async function joinSide(world: WorldState, /** la red acaba de decir que su bando es otro */ again = false) {
  const w = loadWallet();
  if (!w || (w.faction !== undefined && !again)) return;
  const n = await import('./chain/galaxy').then(c => c.readPilot(w.id)).catch(() => null);
  if (n === null) return;
  saveWallet({ ...w, faction: n });
  if (world.faction === FACTIONS[n].id) return;
  world.faction = FACTIONS[n].id;
  saveWorld(world);
  reload();
}
/** primera lectura del mapa compartido */
let mapRead: Promise<void> = Promise.resolve();
async function syncMap(c: Cosmos) {
  try {
    const planets = await (await import('./chain/galaxy')).readMap();
    if (cosmos !== c) return;
    syncOwners(c.world, planets);
    c.universe.refresh();
    c.hud.setMap(planets);
  } catch (e) {
    console.warn('Sin mapa compartido:', e);
    if (cosmos === c) c.hud.setMap(null);
  }
  setTimeout(function again() {
    if (cosmos !== c) return;
    if (document.hidden) setTimeout(again, 10_000);
    else void syncMap(c);
  }, 60_000);
}

/** premios de victorias confirmadas que no llegaron porque la red falló en ese momento */
async function collectPrizes(c: Cosmos) {
  const got = await import('./chain/rewards').then(r => r.collectOwed()).catch(() => ({})),
    list = Object.entries(got);
  if (list.length && cosmos === c)
    c.hud.prized(tr('Llegó a tu wallet: {0}.', list.map(([a, n]) => `${n} ${a}`).join(', ')));
}

function leaveUniverse() {
  if (!cosmos) return;
  saveWorld(cosmos.world);
  cosmos.universe.dispose();
  cosmos.hud.destroy();
  cosmos = null;
}

/** sale del universo hacia una partida clásica por un sector de la Frontera */
async function launch(sector: Sector) {
  const go = await overWar();
  if (!go || !cosmos) return;
  if (go === 'resume') {
    leaveUniverse();
    resumeWar(loadWar()!);
    return;
  }
  const { world } = cosmos;
  const loadout = consumeLoadout(world);
  leaveUniverse();
  start(sector.difficulty, { sector, loadout, world });
}

interface MatchContext {
  sector: Sector | null;
  loadout: MatchLoadout | null;
  world: WorldState;
}
let matchCtx: MatchContext | null = null;

function resumeWar(w: WarSave) {
  const world = loadWorld(),
    sector = w.sector ? (world.sectors.find(x => x.id === w.sector) ?? null) : null;
  start(w.ai.difficulty, w.sector ? { sector, loadout: null, world } : null, w);
}

function start(diff: Difficulty, ctx: MatchContext | null = null, saved: WarSave | null = null) {
  leaveLobby();
  setMusic('war');
  setSideColors(...sideColors());
  matchCtx = ctx;
  const old = saved && unpackWar(saved);
  const sim = old?.sim ?? createSim((Math.random() * 2 ** 31) >>> 0);
  if (ctx?.loadout) applyLoadout(sim, ctx.loadout);
  speed = saved?.speed ?? 1;
  const view = new GameView(space, LOCAL);
  const pending: Command[] = [];
  const send = (c: Command) => pending.push(c);
  let hud: Hud;
  const input = new Input(
    space,
    view,
    () => game!.sim,
    LOCAL,
    send,
    k => {
      if (k === 'P') {
        paused = !paused;
        return true;
      }
      // velocidad de juego, como en los RTS clásicos
      if (k === '+' || k === '=' || k === '-') {
        const steps = [0.5, 1, 1.5, 2];
        const i = steps.indexOf(speed);
        speed = steps[Math.max(0, Math.min(steps.length - 1, (i < 0 ? 1 : i) + (k === '-' ? -1 : 1)))];
        hud.toast(`${tr('Velocidad ×{0}', speed.toLocaleString(LOCALE))}`);
        return true;
      }
      return hud.hotkey(k === 'BACKSPACE' ? 'Backspace' : k);
    },
  );
  window.addEventListener('keydown', e => {
    if (e.key === 'Backspace' && game) {
      hud.hotkey('Backspace');
      e.preventDefault();
    }
  });
  hud = new Hud(app, space, view, input, LOCAL, send, {
    leave: () => void leaveWar(),
    pause: () => {
      paused = !paused;
    },
    paused: () => paused,
  });
  const vitrina = new URLSearchParams(location.search).has('vitrina');
  const guide =
    vitrina || guideDone('war')
      ? null
      : new Guide(app, 'war', savedWorld()?.faction ?? leaning() ?? undefined, hud.tutorial.guideSteps());
  hud.tutorial.collapsed = !!guide || innerWidth <= 900; // en pantalla chica taparía el mapa
  game = { sim, ai: old?.ai ?? createAi(1, diff), view, input, hud, guide, pending, ended: false, demo: vitrina };
  if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
  if (vitrina) showcase(sim);
  if (!vitrina) {
    setLive('war');
    saveWar();
    guardExit(
      () => void leaveWar(),
      () => !!game && !game.ended,
    );
  }
  const core = coreOf(sim, LOCAL)!;
  if (saved) {
    const c = saved.camera;
    space.rig.lookAt(c.x, c.z);
    space.rig.frame(c.yaw, c.pitch, c.distance, true);
    for (const [n, ids] of saved.groups) input.ui.groups.set(n, ids);
    hud.toast(tr('Partida recuperada: sigues donde la dejaste'), 'good');
    return;
  }
  // con el comandante a la izquierda, la base queda en el centro para que no la tape
  const aside = guide ? 0 : 20;
  space.rig.lookAt(core.pos.x + aside, core.pos.z - aside);
  if (vitrina) {
    space.rig.lookAt(-70, 51);
    space.rig.zoom(0.5);
  }
  input.ui.selected.add(core.id);
  if (guide) return; // el comandante lo cuenta
  hud.toast(
    tr(
      'Selecciona tus drones y mina los asteroides dorados (STAR), cobrizos (metal) y los cristales violetas (energía).',
    ),
    'info',
  );
  hud.toast(tr('El rival está en paz: no atacará hasta que le dispares. Crece a tu ritmo.'), 'good');
}

// los ítems quemados al despegar aportan unidades y recursos iniciales
function applyLoadout(sim: SimState, l: MatchLoadout) {
  const core = coreOf(sim, LOCAL)!;
  for (let i = 0; i < l.interceptors; i++)
    addUnit(sim, 'interceptor', LOCAL, { x: core.pos.x + 14 + (i % 3) * 5, z: core.pos.z - 8 + Math.floor(i / 3) * 5 });
  for (let i = 0; i < l.mechas; i++) addUnit(sim, 'mecha', LOCAL, { x: core.pos.x + 14 + i * 6, z: core.pos.z + 10 });
  sim.players[LOCAL].res.lumens += l.bonus.lumens;
  sim.players[LOCAL].res.metal += l.bonus.metal;
}

function endMatch(g: Game) {
  storeWar(null);
  setLive(null);
  releaseExit();
  g.guide?.destroy();
  const ctx = matchCtx;
  if (!ctx) {
    g.hud.showEnd(g.sim, () => location.reload());
    return;
  }
  const won = g.sim.winner === LOCAL;
  const res = { ...g.sim.players[LOCAL].res };
  const msg = settleMatch(ctx.world, { sector: ctx.sector?.id ?? '', won, res });
  saveWorld(ctx.world);
  g.hud.showEnd(
    g.sim,
    () => {
      try {
        sessionStorage.setItem(RETURN_KEY, '1');
      } catch {
        /* sin almacenamiento: vuelve al lobby */
      }
      location.reload();
    },
    { label: tr('Volver al universo'), extra: msg },
  );
}

// ?vitrina: arma al instante una estación con todos los módulos y unidades, para revisar diseños
function showcase(sim: SimState) {
  const pl = sim.players[LOCAL];
  pl.era = 4;
  pl.res = { lumens: 1e5, metal: 1e5, energy: 1e5 };
  const drone = units(sim, LOCAL)[0].id;
  for (const t of [
    'habitat',
    'solar',
    'hangar',
    'factory',
    'lab',
    'turret',
    'beacon',
    'habitat',
    'solar',
    'seti',
    'replicator',
    'shield',
    'dyson',
    'matrioshka',
  ] as const) {
    const hex = freePorts(sim, LOCAL, t)[0];
    if (hex) applyCommand(sim, LOCAL, { kind: 'build', units: [drone], module: t, hex });
  }
  const core = coreOf(sim, LOCAL)!;
  applyCommand(sim, LOCAL, {
    kind: 'build',
    units: [drone],
    module: 'anchor',
    hex: { q: core.hex.q + 4, r: core.hex.r - 3 },
  });
  for (const m of modules(sim, LOCAL)) {
    m.built = 1;
    m.hp = m.maxHp;
  }
  // desfile de unidades de ambos equipos en espacio abierto
  const types = ['drone', 'interceptor', 'mecha', 'frigate', 'titan', 'dreadnought'] as const;
  types.forEach((t, i) => {
    addUnit(sim, t, 0, { x: -110 + i * 16, z: 40 });
    addUnit(sim, t, 1, { x: -110 + i * 16, z: 62 });
  });
  for (const m of modules(sim, LOCAL)) {
    if (m.type === 'hangar' || m.type === 'factory')
      m.rally = { x: core.pos.x + 55, z: core.pos.z + (m.type === 'hangar' ? -10 : 15) };
    if (m.type === 'hangar')
      for (const u of ['interceptor', 'frigate', 'dreadnought'] as const)
        m.queue.push({ item: u, progress: 99, total: 1 });
    if (m.type === 'factory')
      for (const u of ['mecha', 'titan'] as const) m.queue.push({ item: u, progress: 99, total: 1 });
  }
}

// lo último antes de cerrar o cambiar de pestaña: se guarda lo que esté en juego
const flush = () => {
  saveWar();
  saveBattle();
  if (cosmos) saveWorld(cosmos.world);
};
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flush();
});
let battleSave = 0;

let last = performance.now();
let acc = 0;
// Ritmo de dibujo: 60 cuadros por segundo jugando (aunque la pantalla dé 120), 30 cuando no pasa nada y 15 si
// la ventana no tiene el foco. Cada cuadro de más es batería y calor.
let touched = 0;
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const)
  addEventListener(
    type,
    () => {
      touched = performance.now();
    },
    { passive: true, capture: true },
  );
function targetFps(now: number): number {
  if (!document.hasFocus()) return 15;
  if (now - touched < 2500) return 60;
  const resting = conquest
    ? conquest.resting
    : surface
      ? surface.resting
      : cosmos
        ? cosmos.universe.resting
        : !game || paused || game.ended;
  return resting ? 30 : 60;
}

function frame(now: number) {
  requestAnimationFrame(frame);
  // margen de 2 ms: la pantalla no avisa siempre en el instante exacto
  if (now - last < 1000 / targetFps(now) - 2) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (game) {
    const g = game;
    const still = paused || asking || !!g.guide?.holding;
    if (!still && !g.ended) {
      acc += dt * speed;
      while (acc >= DT) {
        const cmds: SideCommand[] = g.pending.splice(0).map(cmd => ({ side: LOCAL, cmd }));
        if (g.sim.tick % 10 === 5) for (const cmd of aiThink(g.sim, g.ai)) cmds.push({ side: g.ai.side, cmd });
        g.view.snapshot(g.sim);
        step(g.sim, cmds);
        g.view.handleEvents(g.sim);
        g.hud.onEvents(g.sim);
        if (g.sim.tick % (LEDGER_TICKS * 2) === 0 && saveWar()) g.hud.saved();
        acc -= DT;
        if (g.sim.winner !== null) {
          g.ended = true;
          if (g.view.crown(g.sim)) {
            document.querySelector('.war-hud')?.classList.add('crowning');
            setTimeout(() => endMatch(g), 3600);
          } else endMatch(g);
          break;
        }
      }
    }
    g.input.prune();
    g.input.update(dt);
    g.view.sync(g.sim, still ? 1 : acc / DT, still ? 0 : dt, g.input.ui.selected);
    g.hud.update(g.sim);
  } else if (conquest) {
    conquest.update(dt);
    battleSave += dt;
    if (battleSave > 5) {
      battleSave = 0;
      if (conquest.over) storeBattle(null);
      else saveBattle();
    }
  } else if (surface) {
    surface.update(dt);
  } else if (cosmos) {
    cosmos.universe.update(dt);
    cosmos.ledgerAcc += dt;
    if (cosmos.ledgerAcc >= LEDGER_SECONDS) {
      cosmos.ledgerAcc -= LEDGER_SECONDS;
      tickLedger(cosmos.world);
      saveWorld(cosmos.world);
      cosmos.hud.onLedger();
    }
    cosmos.hud.update();
  } else if (closeMenu) {
    return; // el menú tapa la escena: no hay nada que dibujar
  } else {
    space.rig.rotate(dt * 0.05, 0);
  }
  space.render(dt);
}

/** lee y borra una nota que la página anterior dejó para esta */
function takeNote<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
// 1 = viene de una partida clásica; con datos, de la batalla por ese planeta
const back = takeNote<1 | { slug: string; won: boolean }>(RETURN_KEY);
const again = takeNote<{ level: Difficulty; target: SiegeTarget | null }>(AGAIN_KEY);
const live = takeNote<'war' | 'battle'>(LIVE_KEY);
const query = new URLSearchParams(location.search);
// enlace directo: ?conquista (y opcionalmente &nivel=normal&semilla=42)
const direct = query.has('conquista') ? (query.get('nivel') ?? 'facil') : null;
if (direct)
  void startConquest(
    (['facil', 'normal', 'dificil'].includes(direct) ? direct : 'facil') as Difficulty,
    Number(query.get('semilla')) || undefined,
  );
else if (surfaceOf(query.get('mundo') ?? '')) void landOn(query.get('mundo')!);
else if (again) void startConquest(again.level, undefined, again.target);
else if (back) void enterUniverse(typeof back === 'object' ? back : null);
else if (live === 'war' && loadWar()) resumeWar(loadWar()!);
else if (live === 'battle' && loadBattle()) void resumeBattle(loadBattle<BattleState, SiegeTarget>()!);
else showLobby();
requestAnimationFrame(frame);
