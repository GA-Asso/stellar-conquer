// Las piezas que comparten los mundos con taller propio: sitios, tanques de vidrio, letreros y chispas.
import * as THREE from 'three';
import type { Effects } from '../conquest/fx';
import type { Spot } from './ground';
import { buildStand, type Stand } from './stand';
import { buildTag } from './stream';

export const flat = {
  vertexShader:
    'varying vec2 vU; varying vec3 vP; void main() { vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
};
export const ease = (k: number) => k * k * (3 - 2 * k);
export const glows = (color: string, k = 1.5) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });

/** una placa pintada con letras grandes, para números y nombres que tienen que leerse de lejos */
export function plate(text: string, back: string, ink: string, wide = 1) {
  const c = document.createElement('canvas');
  c.width = 256 * wide;
  c.height = 256;
  const x = c.getContext('2d')!,
    font = "800 170px 'Saira Extra Condensed', sans-serif",
    map = new THREE.CanvasTexture(c);
  const draw = () => {
    x.fillStyle = back;
    x.fillRect(0, 0, c.width, 256);
    x.fillStyle = ink;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = font;
    x.fillText(text, c.width / 2, 138, c.width - 24);
    map.needsUpdate = true;
  };
  draw();
  void document.fonts
    ?.load(font)
    .then(draw)
    .catch(() => {
      /* se queda con la letra del sistema */
    });
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map,
    /* de cara al sol un panel blanco se quema y no se lee: refleja menos y pone más luz propia */ color: '#6e6e6e',
    roughness: 0.9,
    emissive: '#ffffff',
    emissiveMap: map,
    emissiveIntensity: 0.5,
  });
}

/** una rueda dentada con su hueco en medio */
export function gear(r: number, teeth: number, deep: number, hole = 0.35): THREE.BufferGeometry {
  const s = new THREE.Shape(),
    step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++)
    for (const [k, at] of [
      [0.86, 0],
      [0.86, 0.3],
      [1, 0.4],
      [1, 0.7],
      [0.86, 0.8],
    ] as const) {
      const a = (i + at) * step,
        x = Math.cos(a) * r * k,
        y = Math.sin(a) * r * k;
      if (i || at) s.lineTo(x, y);
      else s.moveTo(x, y);
    }
  s.closePath();
  s.holes.push(new THREE.Path().absarc(0, 0, r * hole, 0, Math.PI * 2, true));
  return new THREE.ExtrudeGeometry(s, {
    depth: deep,
    bevelEnabled: true,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    bevelSegments: 1,
    curveSegments: 24,
  }).translate(0, 0, -deep / 2);
}

type Height = (x: number, z: number) => number;
export function buildKit(
  group: THREE.Group,
  floor: Height,
  clock: { value: number },
  stone: THREE.Material,
  metal: THREE.Material,
) {
  const p = new THREE.Vector3(),
    v = new THREE.Vector3(),
    tint = new THREE.Color();
  const add = (
    to: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
    return m;
  };
  /** un sitio que mira hacia `side` y gira para dar la cara a quien llega */
  const stands: Stand[] = [],
    site = (at: Spot, side: number) => {
      const s = buildStand(at, floor(at.x, at.z), side);
      group.add(s.g);
      stands.push(s);
      return s;
    };
  const tag = (to: THREE.Object3D, size: number, x: number, y: number, z = 0) => {
      const t = buildTag(size);
      t.sprite.position.set(x, y, z);
      to.add(t.sprite);
      tags.push(t);
      return t;
    },
    tags: ReturnType<typeof buildTag>[] = [];
  const ring = (fx: Effects, at: THREE.Vector3, color: string, size = 12) => {
    tint.set(color).multiplyScalar(0.5);
    fx.wave(p.copy(at), tint, size, 1);
  };
  const burst = (fx: Effects, at: THREE.Vector3, color: string, n: number) => {
    tint.set(color);
    for (let i = 0; i < n; i++)
      fx.spark(
        at,
        v
          .randomDirection()
          .multiplyScalar(3 + Math.random() * 7)
          .setY(3 + Math.random() * 7),
        tint,
        0.9,
        0.9,
      );
  };
  /** un tanque de vidrio con su líquido; `fill` va de 0 a 1 */
  const tank = (color: string, x: number, to: THREE.Group, h: number, w: number, y = 0.9) => {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);
      to.add(g);
      add(g, new THREE.CylinderGeometry(w + 0.7, w + 1.1, y + 0.4, 8), stone, 0, y / 2 - 0.2);
      const level = { value: 0.4 },
        body = new THREE.Mesh(
          new THREE.CylinderGeometry(w * 0.93, w * 0.93, 1, 40, 1).translate(0, 0.5, 0),
          new THREE.ShaderMaterial({
            uniforms: { uC: { value: new THREE.Color(color) }, uT: clock, uH: level },
            vertexShader:
              'varying vec3 vP, vN, vV; void main() { vP = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
            fragmentShader: `varying vec3 vP, vN, vV; uniform vec3 uC; uniform float uT, uH; float h(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
        void main() { float y = vP.y * uH * ${h.toFixed(1)}, top = smoothstep(0.35, 0.0, (1.0 - vP.y) * uH * ${h.toFixed(1)}), face = abs(dot(normalize(vN), normalize(vV))), a = atan(vP.z, vP.x);
          vec2 g = vec2(a * 3.8, y * 1.1 - uT * 0.8), id = floor(g), f = fract(g) - 0.5; float d = length(f + (vec2(h(id), h(id + 7.0)) - 0.5) * 0.5), b = step(0.6, h(id + 11.0)) * smoothstep(0.16, 0.1, d);
          vec3 c = uC * (0.35 + 0.65 * vP.y) * (0.5 + 0.7 * face) + mix(uC, vec3(1.0), 0.55) * (b * 0.45 + top * 0.8); gl_FragColor = vec4(c, 1.0); }`,
          }),
        );
      body.position.y = y;
      g.add(body);
      const pane = new THREE.MeshStandardMaterial({
        color: '#efe6ff',
        roughness: 0.06,
        metalness: 0.1,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        envMapIntensity: 3,
      });
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(w, w, h, 40, 1, true).translate(0, h / 2, 0), pane);
      glass.position.y = y;
      glass.renderOrder = 2;
      g.add(glass);
      for (const at of [0, 1])
        add(g, new THREE.TorusGeometry(w, 0.17, 10, 48), metal, 0, y + h * at).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.78;
        add(
          g,
          new THREE.CylinderGeometry(0.1, 0.1, h, 8),
          metal,
          Math.cos(a) * (w + 0.06),
          y + h / 2,
          Math.sin(a) * (w + 0.06),
        );
      }
      let now = 0.4;
      const it = {
        fill: 0.4,
        set(k: number) {
          it.fill = now = k;
        },
        mouth: () => g.localToWorld(new THREE.Vector3(0, y + h, 0)),
        tick(dt: number) {
          now += (it.fill - now) * Math.min(1, dt * 3);
          level.value = Math.max(0.004, now);
          body.scale.y = Math.max(0.004, now) * h;
          body.visible = now > 0.01;
        },
      };
      tanks.push(it);
      return it;
    },
    tanks: { tick(dt: number): void }[] = [];
  return {
    add,
    site,
    stands,
    tag,
    tank,
    ring,
    burst,
    tick(dt: number) {
      for (const x of tanks) x.tick(dt);
      for (const x of tags) x.tick(dt);
    },
  };
}
