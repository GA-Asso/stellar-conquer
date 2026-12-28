// Astillero: la nave elegida gira en 3D (se arrastra para verla por todos lados) y se compra con lo ganado jugando.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { tr } from '../i18n';
import { coin } from './coinsPanel';
import { fmt, type Asset, type WorldState } from './economy';
import { buildMothership } from './mothership';
import { owns, shipDef, SHIPS, type ShipId } from './shipyard';

export interface ShipOptions {
  world: WorldState;
  color: string | null;
  trim: string | null;
  purse(a: Asset): number;
  buy(id: ShipId): Promise<boolean>;
  fly(id: ShipId): void;
}

/** las fotos de la lista se hacen una vez por color de bando */
const shots = new Map<string, string>();

export function shipPanel(el: HTMLElement, o: ShipOptions): () => void {
  let pick: ShipId = shipDef(o.world.ship).id,
    busy = false,
    raf = 0,
    spin = -0.7,
    tilt = 0.32,
    idle = 0,
    last = performance.now();
  el.innerHTML = `<h2>${tr('Astillero')}</h2><p class="u-lead">${tr('Estrena nave con lo que ganas conquistando planetas, en misiones y en la Guerra total.')}</p>
    <div class="sy"><div class="sy-stage"><canvas aria-label="${tr('Nave en 3D: arrastra para girarla')}"></canvas><div class="sy-info"></div></div><div class="sy-list" role="listbox" aria-label="${tr('Naves')}"></div></div>
    <p class="u-note">${tr('Las naves se guardan en este navegador. Si te falta saldo del juego, lo que falte se paga desde tu wallet en Stellar testnet.')}</p>`;
  const canvas = el.querySelector('canvas')!,
    info = el.querySelector<HTMLElement>('.sy-info')!,
    list = el.querySelector<HTMLElement>('.sy-list')!;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.2;
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(30, 1, 1, 300),
    gen = new THREE.PMREMGenerator(r),
    room = gen.fromScene(new RoomEnvironment(), 0.03);
  // fondo propio y opaco: los chorros suman luz, y sobre un lienzo transparente saldrían negros
  const paper = document.createElement('canvas');
  paper.width = 512;
  paper.height = 320;
  const g = paper.getContext('2d')!,
    glow = g.createRadialGradient(256, 150, 10, 256, 160, 330);
  glow.addColorStop(0, '#4d86ff');
  glow.addColorStop(0.5, '#1f49c4');
  glow.addColorStop(1, '#0d2470');
  g.fillStyle = glow;
  g.fillRect(0, 0, 512, 320);
  const sky = new THREE.CanvasTexture(paper);
  sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky;
  scene.environment = room.texture;
  scene.environmentIntensity = 0.55;
  gen.dispose();
  const key = new THREE.DirectionalLight(0xfff0d8, 3.2),
    rim = new THREE.DirectionalLight(0x6fb8ff, 2.4);
  key.position.set(-20, 40, 30);
  rim.position.set(30, 6, -40);
  scene.add(key, rim, new THREE.HemisphereLight(0xbfd4ff, 0x20264a, 0.8));
  const ship = buildMothership(pick),
    turn = new THREE.Group();
  ship.paint(o.color, o.trim);
  ship.group.position.z = -2.6;
  turn.add(ship.group);
  scene.add(turn);
  const frame = (w: number, h: number, far = 46) => {
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.position.set(0, 0, far * Math.max(1, 1.35 / cam.aspect));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
  };
  const pose = (a: number, b: number) => turn.rotation.set(b, a, 0);

  r.setPixelRatio(1);
  frame(300, 190, 44);
  for (const s of SHIPS) {
    const k = s.id + o.color + o.trim;
    if (shots.has(k)) continue;
    ship.wear(s.id);
    pose(-0.85, 0.42);
    ship.tick(1, 0.12);
    r.render(scene, cam);
    shots.set(k, canvas.toDataURL('image/webp', 0.85));
  }
  ship.wear(pick);

  const draw = () => {
    const w = o.world,
      s = shipDef(pick),
      mine = owns(w, pick),
      on = shipDef(w.ship).id === pick,
      cost = Object.entries(s.cost) as [Asset, number][],
      lack = cost.filter(([a, n]) => o.purse(a) < n);
    info.innerHTML = `<h3>${s.name}</h3><p>${s.desc}</p><div class="sy-speed"><span>${tr('Velocidad')}</span><i><u style="width:${Math.round((s.speed / 1.4) * 100)}%"></u></i><b>${s.speed > 1 ? `+${Math.round((s.speed - 1) * 100)} %` : tr('base')}</b></div>
      ${mine ? '' : `<div class="sy-cost">${cost.map(([a, n]) => `<span class="${o.purse(a) < n ? 'short' : ''}">${coin(a, 22)}<b>${fmt(n)}</b> ${a}<small>${tr('tienes {0}', fmt(o.purse(a)))}</small></span>`).join('')}</div>`}
      <button class="u-cta" ${on || lack.length || busy ? 'disabled' : ''}>${on ? tr('La estás pilotando') : mine ? tr('Pilotar esta nave') : lack.length ? tr('Te falta {0}', lack.map(([a, n]) => `${fmt(n - o.purse(a))} ${a}`).join(' + ')) : tr('Comprar')}</button>
      ${!mine && lack.length ? `<small class="sy-how">${tr('Cada planeta que conquistas da 10 STAR, 20 LMN, 20 MTL y 10 NRG. Las misiones dan más recursos todavía.')}</small>` : ''}`;
    info.querySelector('button')!.addEventListener('click', async () => {
      if (mine) {
        o.fly(pick);
        draw();
        return;
      }
      busy = true;
      draw();
      await o.buy(pick);
      busy = false;
      if (el.isConnected) draw();
    });
    list.innerHTML = SHIPS.map(
      q =>
        `<button role="option" aria-selected="${q.id === pick}" data-ship="${q.id}"><img src="${shots.get(q.id + o.color + o.trim)}" alt="" width="300" height="190"><b>${q.name}</b><small>${shipDef(w.ship).id === q.id ? tr('Pilotando') : owns(w, q.id) ? tr('Es tuya') : (Object.entries(q.cost) as [Asset, number][]).map(([a, n]) => `${fmt(n)} ${a}`).join(' · ')}</small></button>`,
    ).join('');
    list.querySelectorAll<HTMLElement>('[data-ship]').forEach(b =>
      b.addEventListener('click', () => {
        pick = b.dataset.ship as ShipId;
        ship.wear(pick);
        ship.paint(o.color, o.trim);
        idle = 0;
        draw();
        list.querySelector<HTMLElement>(`[data-ship='${pick}']`)?.focus();
      }),
    );
  };
  draw();

  let held: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', e => {
    held = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!held) return;
    spin += (e.clientX - held.x) * 0.01;
    tilt = THREE.MathUtils.clamp(tilt + (e.clientY - held.y) * 0.008, -1.2, 1.2);
    held = { x: e.clientX, y: e.clientY };
    idle = -2;
  });
  for (const n of ['pointerup', 'pointercancel'] as const)
    canvas.addEventListener(n, () => {
      held = null;
    });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
    fit = () => {
      r.setPixelRatio(Math.min(2, devicePixelRatio));
      frame(canvas.clientWidth || 600, canvas.clientHeight || 360);
    },
    watch = new ResizeObserver(fit);
  watch.observe(canvas);
  fit();
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    // 30 cuadros por segundo bastan para un modelo que gira despacio
    if (now - last < 30) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    idle += dt;
    if (!held && !calm && idle > 0) spin += dt * 0.35;
    pose(spin, tilt);
    ship.tick(now / 1000, 0.22);
    r.render(scene, cam);
  };
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    watch.disconnect();
    room.dispose();
    sky.dispose();
    r.dispose();
    r.forceContextLoss();
  };
}
