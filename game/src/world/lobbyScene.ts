// Escena del menú: la flota del bando del jugador delante de un planeta. Un coloso con un astro en la mano, la
// fortaleza rival al fondo, dos fragatas de anillos y una escuadra en órbita. La cámara se mece y el encuadre se
// corre a la derecha para dejar sitio al menú.
import * as THREE from 'three';
import { buildPlanet, type PlanetMesh } from '../conquest/planet';
import { pose } from '../render/army';
import { SIDE_COLORS, type Spin } from '../render/forge';
import { buildUnit } from '../render/models';
import type { SpaceScene } from '../render/scene';
import type { Side, UnitType } from '../sim/types';
import { jumpGate } from './spacecraft';

export class LobbyScene {
  readonly group = new THREE.Group();
  private spins: Spin[] = [];
  private engines: THREE.Object3D[] = [];
  private planet: PlanetMesh;
  private gate = jumpGate(new THREE.Color('#fdda24'));
  private titan: THREE.Group;
  private squad: THREE.Group[] = [];
  private cruisers: { obj: THREE.Group; at: THREE.Vector3; phase: number }[] = [];
  private t = 0;
  private view = '';
  private distance = 175;
  private before: { env: number; aim: { yaw: number; pitch: number; distance: number } };

  constructor(private space: SpaceScene) {
    this.before = { env: space.scene.environmentIntensity, aim: space.rig.aim };
    space.scene.environmentIntensity = 0.55;
    this.planet = buildPlanet('violet', 120, 11, new THREE.Vector3(-0.55, 0.5, 0.65).normalize());
    this.planet.group.position.set(80, -40, -210);
    this.planet.setOwner(SIDE_COLORS[0], true);
    this.gate.obj.position.set(-150, 30, -230);
    this.gate.obj.scale.setScalar(1.6);
    this.gate.obj.lookAt(0, 20, 60);
    this.group.add(this.planet.group, this.gate.obj);

    this.titan = this.ship('titan', 0, 4.4, [-4, 6, 0], 0.12);
    this.cruiser('dreadnought', 1, 2.7, [54, 48, -55], -0.95, 0);
    this.cruiser('frigate', 0, 2.9, [-58, 40, -14], 0.85, 1.7);
    this.cruiser('frigate', 0, 2.1, [46, -6, 38], -0.9, 3.1);
    for (let i = 0; i < 5; i++) this.squad.push(this.ship('interceptor', 0, 2, [0, 0, 0], 0));

    // luz de contra con el color del bando: separa al coloso del fondo
    const rim = new THREE.PointLight(SIDE_COLORS[0], 15000, 400, 2);
    rim.position.set(-50, 60, -60);
    const key = new THREE.PointLight(0xfff0d0, 9000, 400, 2);
    key.position.set(-50, 70, 90);
    this.group.add(rim, key);

    space.scene.add(this.group);
    space.rig.lookAt(0, 0);
    space.rig.frame(0, 0.25, 175, true);
  }

  private ship(type: UnitType, side: Side, scale: number, at: [number, number, number], yaw: number): THREE.Group {
    const b = buildUnit(type, side), holder = new THREE.Group();
    holder.add(b.group);
    holder.scale.setScalar(scale);
    holder.position.set(...at);
    holder.rotation.y = yaw;
    this.spins.push(...b.spins);
    this.engines.push(...b.engines);
    this.group.add(holder);
    return holder;
  }
  private cruiser(type: UnitType, side: Side, scale: number, at: [number, number, number], yaw: number, phase: number) {
    this.cruisers.push({ obj: this.ship(type, side, scale, at, yaw), at: new THREE.Vector3(...at), phase });
  }

  update(dt: number) {
    this.t += dt;
    const t = this.t;
    this.planet.update(t, dt);
    this.planet.group.rotation.y = t * 0.012;
    this.gate.tick(t);
    for (const s of this.spins) s.obj.rotation[s.axis] += s.speed * dt;
    for (const e of this.engines) e.scale.setScalar(0.85 + Math.sin(t * 24 + e.id) * 0.15);
    pose(this.titan, t * 0.6, 0, true);
    this.titan.position.y = 6 + Math.sin(t * 0.7) * 1.6;
    this.titan.rotation.y = 0.12 + Math.sin(t * 0.25) * 0.16;
    for (const c of this.cruisers) {
      c.obj.position.set(c.at.x + Math.sin(t * 0.11 + c.phase) * 5, c.at.y + Math.sin(t * 0.5 + c.phase) * 1.8, c.at.z + Math.cos(t * 0.09 + c.phase) * 5);
      c.obj.rotation.z = Math.sin(t * 0.35 + c.phase) * 0.06;
    }
    // la escuadra vuela en flecha alrededor del coloso
    this.squad.forEach((s, i) => {
      const row = Math.ceil(i / 2), wing = i === 0 ? 0 : i % 2 ? 1 : -1, a = -t * 0.32 + row * 0.13, r = 56 + wing * row * 8;
      s.position.set(8 + Math.cos(a) * r, 34 + Math.sin(a * 2) * 9, Math.sin(a) * r * 0.8);
      s.rotation.set(0, Math.atan2(Math.sin(a), -Math.cos(a) * 0.8), 0.45);
    });
    this.space.rig.frame(Math.sin(t * 0.09) * 0.13, 0.27 + Math.sin(t * 0.13) * 0.02, this.distance);

    // en pantallas anchas el encuadre se corre a la derecha; en el móvil, hacia arriba
    const { clientWidth: w, clientHeight: h } = this.space.renderer.domElement, key = `${w}x${h}`;
    if (key === this.view) return;
    this.view = key;
    if (w > 900) this.space.camera.setViewOffset(w, h, -w * 0.21, -h * 0.13, w, h);
    else this.space.camera.setViewOffset(w, h, 0, h * 0.25, w, h);
    this.distance = w > 900 ? 175 : 330;
  }

  dispose() {
    this.space.scene.remove(this.group);
    this.space.camera.clearViewOffset();
    this.space.scene.environmentIntensity = this.before.env;
    const a = this.before.aim;
    this.space.rig.frame(a.yaw, a.pitch, a.distance, true);
  }
}
