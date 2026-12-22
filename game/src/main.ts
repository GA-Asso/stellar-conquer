import './style.css';
import { aiThink, createAi, type AiMemory, type Difficulty } from './sim/ai';
import { DT } from './sim/defs';
import { addUnit, applyCommand, coreOf, createSim, freePorts, modules, step, units, type SideCommand } from './sim/sim';
import type { Command, Side, SimState } from './sim/types';
import { createSpaceScene } from './render/scene';
import { GameView } from './render/view';
import { Hud } from './ui/hud';
import { Input } from './ui/input';
import { consumeLoadout, fmt, loadWorld, resetWorld, savedWorld, saveWorld, settleMatch, tickLedger, type MatchLoadout, type Sector, type WorldState } from './world/economy';
import { WorldHud } from './world/hud';
import { galaxyForProject, starSize, usd, type RavenSnapshot } from './world/atlas';
import { DISCOVERABLE, GALAXIES } from './world/ecosystem';
import { LobbyScene } from './world/lobbyScene';
import TESTNET from './chain/deployment.testnet.json';
import { Universe } from './world/universe';
import type { ConquestGame, Siege } from './conquest/game';
import { encodeOrders } from './conquest/sim';
import { catalogEntry, claimPlanet, factionIndex, factionOf, FACTIONS, ownerOf, SIEGE_STAR, siegeLevel, syncOwners, type FactionId, type SiegeLevel } from './world/factions';
import { worldOfGalaxy } from './world/planets';
import type { Project } from './conquest/projects';

const LOCAL: Side = 0;
const app = document.getElementById('app')!;
const space = createSpaceScene(app);

interface Game { sim: SimState; ai: AiMemory; view: GameView; input: Input; hud: Hud; pending: Command[]; ended: boolean }
let game: Game | null = null;
let paused = false;
let speed = 1;

// Universo Stellar: el mundo abierto donde se descubre el ecosistema y desde el que se lanzan las partidas
interface Cosmos { world: WorldState; universe: Universe; hud: WorldHud; ledgerAcc: number }
let cosmos: Cosmos | null = null;
let lobbyScene: LobbyScene | null = null;
const LEDGER_SECONDS = 5;
const RETURN_KEY = 'stellar-conquer.return';

// Menú de entrada: lanzador a la izquierda sobre el diorama 3D, con los dos modos, el progreso guardado,
// las cifras del ecosistema y el estado de los contratos en testnet
function showLobby() {
  const saved = savedWorld();
  lobbyScene ??= new LobbyScene(space);
  const d = document.createElement('div');
  d.className = 'lobby lb2';
  const owned = saved ? saved.sectors.filter(x => x.owner === 'player').length : 0;
  const progress = saved ? `
        <div class="lb-meter">
          <div><b>${saved.discovered.length}<small>/${DISCOVERABLE.length}</small></b><span>nodos</span></div>
          <div><b>${saved.visited?.length ?? 0}</b><span>proyectos</span></div>
          <div><b>${owned}<small>/${saved.sectors.length}</small></b><span>sectores</span></div>
          <div><b>${fmt(saved.wallet.STAR)}</b><span>STAR</span></div>
        </div>` : '';
  d.innerHTML = `
    <section class="lb-side">
      <header class="lb-brand">
        <span class="logo big"></span>
        <h1><span>STELLAR</span><b>CONQUER</b></h1>
      </header>
      <p class="lb-tag">Explora el ecosistema Stellar, comercia en su DEX y conquista la Frontera.</p>
      <div class="lb-stats" id="lb-stats"><span class="lb-loading">Cargando el atlas del ecosistema…</span></div>

      <div class="lb-mode primary" id="lb-conquest">
        <span class="lb-art hexes" aria-hidden="true"></span>
        <span class="lb-body">
          <small>Partidas de 3 a 5 minutos</small>
          <strong>Conquista</strong>
          <em>Arrastra de planeta a planeta para mandar tu flota y toma el Núcleo rival.</em>
          <span class="lb-diff">
            <span class="opts"><button data-c="facil" class="on">Fácil</button><button data-c="normal">Normal</button><button data-c="dificil">Difícil</button></span>
          </span>
        </span>
        <button class="lb-cta" id="go-conquest">Jugar<i>→</i></button>
      </div>

      <button class="lb-mode" id="go-universe">
        <span class="lb-art galaxy" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="lb-body">
          <small>Mundo abierto</small>
          <strong>Universo Stellar</strong>
          <em>11 galaxias, 897 proyectos reales, el DEX, el mercado y la Frontera.</em>
          ${progress}
        </span>
        <span class="lb-cta">${saved ? 'Continuar' : 'Entrar'}<i>→</i></span>
      </button>

      <div class="lb-mode" id="lb-rts">
        <span class="lb-art hexes" aria-hidden="true"></span>
        <span class="lb-body">
          <small>Modo clásico</small>
          <strong>Estrategia completa</strong>
          <span class="lb-diff">
            <span class="opts"><button data-d="facil">Fácil</button><button data-d="normal" class="on">Normal</button><button data-d="dificil">Difícil</button></span>
          </span>
        </span>
        <button class="lb-cta" id="go-match">Jugar<i>→</i></button>
      </div>

      ${saved ? `<div class="lb-reset"><button class="lb-link" id="lb-reset">Empezar de cero</button>
        <span class="lb-confirm" hidden>¿Borrar tu progreso? <button class="lb-link danger" id="lb-reset-yes">Sí, borrar</button> <button class="lb-link" id="lb-reset-no">Cancelar</button></span></div>` : ''}

      <footer class="lb-foot">
        <a class="lb-net" href="https://stellar.expert/explorer/testnet/contract/${TESTNET.contracts.conquest}" target="_blank" rel="noopener">
          <i></i>Testnet · Conquest, Armory y Vault desplegados</a>
        <span id="lb-foot">Datos del ecosistema: Stellar Scout vía Raven</span>
      </footer>
    </section>
    <div class="lb-caption"><small>En pantalla</small>Estación del DEX nativo · Galaxia DeFi</div>`;
  let diff: Difficulty = 'normal';
  let level: Difficulty = 'facil';
  d.querySelectorAll<HTMLButtonElement>('.opts button').forEach(b => b.addEventListener('click', () => {
    b.parentElement!.querySelectorAll('button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    if (b.dataset.c) level = b.dataset.c as Difficulty; else diff = b.dataset.d as Difficulty;
  }));
  d.querySelector('#go-conquest')!.addEventListener('click', () => { d.remove(); void startConquest(level); });
  d.querySelector('#go-match')!.addEventListener('click', () => { d.remove(); start(diff); });
  d.querySelector('#go-universe')!.addEventListener('click', () => { d.remove(); void enterUniverse(); });
  const confirm = d.querySelector<HTMLElement>('.lb-confirm');
  d.querySelector('#lb-reset')?.addEventListener('click', e => { (e.target as HTMLElement).hidden = true; confirm!.hidden = false; });
  d.querySelector('#lb-reset-no')?.addEventListener('click', () => { confirm!.hidden = true; d.querySelector<HTMLElement>('#lb-reset')!.hidden = false; });
  d.querySelector('#lb-reset-yes')?.addEventListener('click', () => { resetWorld(); d.remove(); showLobby(); });
  app.appendChild(d);

  void loadAtlas().then(a => {
    const el = d.querySelector('#lb-stats');
    if (!el) return;
    if (!a) { el.innerHTML = ''; return; }
    const t = a.totals;
    el.innerHTML = [
      [t.projects.toLocaleString('es'), 'proyectos'],
      [String(GALAXIES.length), 'galaxias'],
      [usd(t.scfUSD), 'del SCF'],
      [usd(t.tvlUSD), 'de TVL'],
    ].map(([v, l], i) => `<div style="animation-delay:${i * 80}ms"><b>${v}</b><span>${l}</span></div>`).join('');
    const foot = d.querySelector('#lb-foot');
    if (foot) foot.textContent = `Datos del ecosistema: Stellar Scout vía Raven, ${new Date(a.generatedAt).toLocaleDateString('es')}`;
  });
}

// Conquista: el juego corto. Se carga aparte para no pesar en el menú
let conquest: ConquestGame | null = null;
const AGAIN_KEY = 'stellar-conquer.conquest';
/** batalla por un proyecto: su slug y el dueño con el que empezó el mapa */
interface SiegeTarget { slug: string; initial: FactionId | null }

/** prepara la batalla por un planeta del Universo; null si el proyecto ya no está en los datos o no hay bando */
function buildSiege(atlas: RavenSnapshot | null, t: SiegeTarget, onChain: boolean): { siege: Siege; level: SiegeLevel } | null {
  const project = atlas?.projects.find(p => p.s === t.slug), world = loadWorld(), me = factionOf(world.faction);
  if (!project || !me) return null;
  const owner = factionOf(ownerOf(world, t.slug, t.initial)), level = catalogEntry(t.slug)?.level ?? siegeLevel(starSize(project));
  // un planeta libre lo defienden sus guardianes, con el color de otro bando para que se distingan
  const foe = owner && owner !== me ? owner : { name: 'sus guardianes', color: FACTIONS.find(f => f !== me)!.color };
  return { level, siege: {
    project: project as unknown as Project, world: worldOfGalaxy(galaxyForProject(project)), me, foe,
    onChain,
    async onWin(log) {
      // el planeta solo cambia de dueño si el contrato, tras repetir la batalla, dice que ganaste
      const receipt = onChain ? await (await import('./chain/galaxy')).conquer(factionIndex(me.id), encodeOrders(log)) : null;
      const w = loadWorld(), r = claimPlanet(w, t.slug, project.n, level, t.initial);
      if (r.ok) saveWorld(w);
      const text = r.ok ? `${project.n} ahora es de ${me.name}. Ganaste ${SIEGE_STAR[level]} STAR.` : r.msg;
      return receipt ? { text: `${text} Confirmado en el ledger ${receipt.ledger.toLocaleString('es')}.`, url: `https://stellar.expert/explorer/testnet/tx/${receipt.hash}` } : { text };
    },
  } };
}

/** abre la batalla en el contrato y devuelve la semilla que sacó la red; null si no hay conexión con Stellar */
async function openBattle(slug: string): Promise<number | null> {
  const me = loadWorld().faction;
  if (!me) return null;
  const wait = document.createElement('div');
  wait.className = 'wait-net';
  wait.setAttribute('role', 'status');
  wait.innerHTML = '<strong>Abriendo la batalla en Stellar</strong><span>La red elige el mapa. Tarda unos segundos; la primera vez también crea tu cuenta de prueba.</span>';
  app.appendChild(wait);
  const late = new Promise<never>((_, no) => setTimeout(() => no(new Error('La red tardó demasiado')), 40_000));
  try {
    return (await Promise.race([import('./chain/galaxy').then(c => c.startBattle(slug, factionIndex(me))), late])).seed;
  } catch (e) {
    console.warn('Batalla sin red:', e);
    return null;
  } finally { wait.remove(); }
}

async function startConquest(level: Difficulty, seed = (Math.random() * 2 ** 31) >>> 0, target: SiegeTarget | null = null) {
  leaveLobby();
  const [{ ConquestGame }, atlas, net] = await Promise.all([import('./conquest/game'), loadAtlas(), target ? openBattle(target.slug) : null]);
  const battle = target && buildSiege(atlas, target, net !== null);
  seed = net ?? seed;
  conquest = new ConquestGame(app, space, battle?.level ?? level, (atlas?.projects ?? []) as unknown as Project[], seed, (again, won) => {
    try {
      if (again) sessionStorage.setItem(AGAIN_KEY, JSON.stringify({ level, target }));
      else if (target) sessionStorage.setItem(RETURN_KEY, JSON.stringify({ slug: target.slug, won }));
    } catch { /* sin almacenamiento: vuelve al menú */ }
    location.href = location.pathname;
  }, battle?.siege ?? null);
  if (import.meta.env.DEV) (window as unknown as { __conquest: ConquestGame }).__conquest = conquest;
}

function leaveLobby() {
  lobbyScene?.dispose();
  lobbyScene = null;
}

async function loadAtlas(): Promise<RavenSnapshot | null> {
  try { return (await import('./world/data/raven.json')).default as unknown as RavenSnapshot; } catch { return null; }
}

async function enterUniverse(back: { slug: string; won: boolean } | null = null) {
  leaveLobby();
  const atlas = await loadAtlas();
  const world = loadWorld();
  const save = () => saveWorld(world);
  // el universo se crea primero: el HUD puede abrir la ayuda (y congelar la nave) al construirse
  let hud: WorldHud | null = null;
  const universe = new Universe(space, world, app, {
    onNode: n => hud?.setNode(n),
    onGalaxy: g => hud?.setGalaxy(g),
    onStar: st => hud?.setStar(st),
    onRoute: r => hud?.setRoute(r),
  }, atlas);
  hud = new WorldHud(app, world, {
    onChange: () => { save(); universe.refresh(); },
    onLaunch: sector => launch(sector),
    onNextTarget: () => { const s = universe.nextTarget(); if (s) universe.flyToStar(s.kind, s.index); },
    siege: s => universe.siege(s),
    control: g => universe.control(g),
    onConquer: s => {
      const k = universe.siege(s);
      if (!k) return;
      leaveUniverse();
      void startConquest(k.level, undefined, { slug: k.slug, initial: k.initial });
    },
    setFrozen: f => { universe.frozen = f; },
    onFlyToStar: (kind, index) => universe.flyToStar(kind, index),
    searchTargets: () => universe.targets(),
    onNavigate: t => universe.navigate(t),
  }, atlas);
  cosmos = { world, universe, hud, ledgerAcc: 0 };
  // solo en desarrollo: acceso desde la consola para probar (p. ej. __cosmos.universe.flyTo(...))
  if (import.meta.env.DEV) (window as unknown as { __cosmos: Cosmos }).__cosmos = cosmos;
  if (back) universe.arrive(back.slug, back.won);
  save();
  void syncMap(cosmos);
}

/** trae el mapa compartido de la red y lo repite cada minuto mientras se juega */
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
  setTimeout(function again() { if (cosmos !== c) return; if (document.hidden) setTimeout(again, 10_000); else void syncMap(c); }, 60_000);
}

function leaveUniverse() {
  if (!cosmos) return;
  saveWorld(cosmos.world);
  cosmos.universe.dispose();
  cosmos.hud.destroy();
  cosmos = null;
}

/** sale del universo hacia una partida clásica por un sector de la Frontera */
function launch(sector: Sector) {
  if (!cosmos) return;
  const { world } = cosmos;
  const loadout = consumeLoadout(world);
  leaveUniverse();
  start(sector.difficulty, { sector, loadout, world });
}

interface MatchContext { sector: Sector | null; loadout: MatchLoadout; world: WorldState }
let matchCtx: MatchContext | null = null;

function start(diff: Difficulty, ctx: MatchContext | null = null) {
  leaveLobby();
  matchCtx = ctx;
  const seed = (Math.random() * 2 ** 31) >>> 0;
  const sim = createSim(seed);
  if (ctx) applyLoadout(sim, ctx.loadout);
  const view = new GameView(space, LOCAL);
  const pending: Command[] = [];
  const send = (c: Command) => pending.push(c);
  let hud: Hud;
  const input = new Input(space, view, () => game!.sim, LOCAL, send, k => {
    if (k === 'P') { paused = !paused; return true; }
    // velocidad de juego, como en los RTS clásicos
    if (k === '+' || k === '=' || k === '-') {
      const steps = [0.5, 1, 1.5, 2];
      const i = steps.indexOf(speed);
      speed = steps[Math.max(0, Math.min(steps.length - 1, (i < 0 ? 1 : i) + (k === '-' ? -1 : 1)))];
      hud.toast(`Velocidad ×${speed.toLocaleString('es')}`);
      return true;
    }
    return hud.hotkey(k === 'BACKSPACE' ? 'Backspace' : k);
  });
  window.addEventListener('keydown', e => { if (e.key === 'Backspace' && game) { hud.hotkey('Backspace'); e.preventDefault(); } });
  hud = new Hud(app, space, view, input, LOCAL, send);
  game = { sim, ai: createAi(1, diff), view, input, hud, pending, ended: false };
  if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
  const vitrina = new URLSearchParams(location.search).has('vitrina');
  if (vitrina) showcase(sim);
  const core = coreOf(sim, LOCAL)!;
  space.rig.lookAt(core.pos.x + 20, core.pos.z - 20);
  if (vitrina) { space.rig.lookAt(-70, 51); space.rig.zoom(0.5); }
  input.ui.selected.add(core.id);
  hud.toast('Selecciona tus drones y mina los asteroides dorados (Lumens), cobrizos (metal) y los cristales violetas (energía).', 'info');
  hud.toast('El rival está en paz: no atacará hasta que le dispares. Crece a tu ritmo.', 'good');
}

// los ítems quemados al despegar aportan unidades y recursos iniciales
function applyLoadout(sim: SimState, l: MatchLoadout) {
  const core = coreOf(sim, LOCAL)!;
  for (let i = 0; i < l.interceptors; i++) addUnit(sim, 'interceptor', LOCAL, { x: core.pos.x + 14 + (i % 3) * 5, z: core.pos.z - 8 + Math.floor(i / 3) * 5 });
  for (let i = 0; i < l.mechas; i++) addUnit(sim, 'mecha', LOCAL, { x: core.pos.x + 14 + i * 6, z: core.pos.z + 10 });
  sim.players[LOCAL].res.lumens += l.bonus.lumens;
  sim.players[LOCAL].res.metal += l.bonus.metal;
}

function endMatch(g: Game) {
  const ctx = matchCtx;
  if (!ctx) { g.hud.showEnd(g.sim, () => location.reload()); return; }
  const won = g.sim.winner === LOCAL;
  const res = { ...g.sim.players[LOCAL].res };
  const msg = settleMatch(ctx.world, { sector: ctx.sector?.id ?? '', won, res });
  saveWorld(ctx.world);
  g.hud.showEnd(g.sim, () => {
    try { sessionStorage.setItem(RETURN_KEY, '1'); } catch { /* sin almacenamiento: vuelve al lobby */ }
    location.reload();
  }, { label: 'Volver al universo', extra: msg });
}

// ?vitrina: arma al instante una estación con todos los módulos y unidades, para revisar diseños
function showcase(sim: SimState) {
  const pl = sim.players[LOCAL];
  pl.era = 4;
  pl.res = { lumens: 1e5, metal: 1e5, energy: 1e5 };
  const drone = units(sim, LOCAL)[0].id;
  for (const t of ['habitat', 'solar', 'hangar', 'factory', 'lab', 'turret', 'beacon', 'habitat', 'solar', 'seti', 'replicator', 'shield', 'dyson', 'matrioshka'] as const) {
    const hex = freePorts(sim, LOCAL, t)[0];
    if (hex) applyCommand(sim, LOCAL, { kind: 'build', units: [drone], module: t, hex });
  }
  const core = coreOf(sim, LOCAL)!;
  applyCommand(sim, LOCAL, { kind: 'build', units: [drone], module: 'anchor', hex: { q: core.hex.q + 4, r: core.hex.r - 3 } });
  for (const m of modules(sim, LOCAL)) { m.built = 1; m.hp = m.maxHp; }
  // desfile de unidades de ambos equipos en espacio abierto
  const types = ['drone', 'interceptor', 'mecha', 'frigate', 'titan', 'dreadnought'] as const;
  types.forEach((t, i) => {
    addUnit(sim, t, 0, { x: -110 + i * 16, z: 40 });
    addUnit(sim, t, 1, { x: -110 + i * 16, z: 62 });
  });
  for (const m of modules(sim, LOCAL)) {
    if (m.type === 'hangar' || m.type === 'factory') m.rally = { x: core.pos.x + 55, z: core.pos.z + (m.type === 'hangar' ? -10 : 15) };
    if (m.type === 'hangar') for (const u of ['interceptor', 'frigate', 'dreadnought'] as const) m.queue.push({ item: u, progress: 99, total: 1 });
    if (m.type === 'factory') for (const u of ['mecha', 'titan'] as const) m.queue.push({ item: u, progress: 99, total: 1 });
  }
}

let last = performance.now();
let acc = 0;
// Ritmo de dibujo: 60 cuadros por segundo jugando (aunque la pantalla dé 120), 30 cuando no pasa nada y 15 si
// la ventana no tiene el foco. Cada cuadro de más es batería y calor.
let touched = 0;
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const) addEventListener(type, () => { touched = performance.now(); }, { passive: true, capture: true });
function targetFps(now: number): number {
  if (!document.hasFocus()) return 15;
  if (now - touched < 2500) return 60;
  const resting = conquest ? conquest.resting : cosmos ? cosmos.universe.resting : !game || paused || game.ended;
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
    if (!paused && !g.ended) {
      acc += dt * speed;
      while (acc >= DT) {
        const cmds: SideCommand[] = g.pending.splice(0).map(cmd => ({ side: LOCAL, cmd }));
        if (g.sim.tick % 10 === 5) for (const cmd of aiThink(g.sim, g.ai)) cmds.push({ side: g.ai.side, cmd });
        g.view.snapshot(g.sim);
        step(g.sim, cmds);
        g.view.handleEvents(g.sim);
        g.hud.onEvents(g.sim);
        acc -= DT;
        if (g.sim.winner !== null) {
          g.ended = true;
          endMatch(g);
          break;
        }
      }
    }
    g.input.prune();
    g.input.update(dt);
    g.view.sync(g.sim, paused ? 1 : acc / DT, paused ? 0 : dt, g.input.ui.selected);
    g.hud.update(g.sim);
  } else if (conquest) {
    conquest.update(dt);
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
  } else if (lobbyScene) {
    lobbyScene.update(dt);
  } else {
    space.rig.rotate(dt * 0.05, 0);
  }
  space.render(dt);
}

/** lee y borra una nota que la página anterior dejó para esta */
function takeNote<T>(key: string): T | null {
  try { const raw = sessionStorage.getItem(key); sessionStorage.removeItem(key); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
}
// 1 = viene de una partida clásica; con datos, de la batalla por ese planeta
const back = takeNote<1 | { slug: string; won: boolean }>(RETURN_KEY);
const again = takeNote<{ level: Difficulty; target: SiegeTarget | null }>(AGAIN_KEY);
const query = new URLSearchParams(location.search);
// enlace directo: ?conquista (y opcionalmente &nivel=normal&semilla=42)
const direct = query.has('conquista') ? query.get('nivel') ?? 'facil' : null;
if (direct) void startConquest((['facil', 'normal', 'dificil'].includes(direct) ? direct : 'facil') as Difficulty, Number(query.get('semilla')) || undefined);
else if (again) void startConquest(again.level, undefined, again.target);
else if (back) void enterUniverse(typeof back === 'object' ? back : null); else showLobby();
requestAnimationFrame(frame);
