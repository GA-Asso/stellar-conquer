// El mirador del Observatorio, donde empieza la salida: una sala a oscuras con un ventanal, dos consolas y una mesa holográfica.
// Por el cristal se ven los mundos de verdad del universo: la sala se coloca ante el que mejor vista tenga.
import * as THREE from 'three';
import { Kit, panels, relief } from '../conquest/models';
import { COLOSSUS } from './ecosystem';

type Part = 'wall' | 'trim' | 'pad' | 'gold' | 'glow' | 'cold';
/** medidas de la sala: medio ancho, alto, dónde está el cristal y dónde el fondo */
const X = 9,
  Y = 7.6,
  GLASS = -5.4,
  BACK = 10;
/** a qué distancia del mundo se pone la sala */
const AWAY = 222;

/** desde dónde mirar: ante uno de los mundos, puesto a un lado, con los más que se pueda alrededor y ninguno tapando a otro */
export function vantage(all: readonly THREE.Vector3[]): { at: THREE.Vector3; yaw: number } {
  let best = { at: new THREE.Vector3(), yaw: 0 },
    top = -Infinity;
  for (const w of all)
    for (let i = 0; i < 72; i++)
      for (const off of [-0.2, 0.2]) {
        const a = (i / 72) * Math.PI * 2,
          at = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(AWAY).add(w),
          yaw = a + off,
          seen: { x: number; y: number; r: number }[] = [];
        let score = 0;
        for (const o of all) {
          const d = o.clone().sub(at),
            ahead = -d.x * Math.sin(yaw) - d.z * Math.cos(yaw),
            x = (d.x * Math.cos(yaw) - d.z * Math.sin(yaw)) / Math.max(1, ahead),
            y = d.y / Math.max(1, ahead),
            r = COLOSSUS / Math.max(1, ahead);
          if (o !== w && d.length() < 130) score -= 9;
          if (ahead > 130 && Math.abs(x) < 0.66 && Math.abs(y) < 0.3) seen.push({ x, y, r });
        }
        seen.forEach((p, n) => {
          const clash = seen.some((q, m) => m !== n && Math.hypot(p.x - q.x, p.y - q.y) < (p.r + q.r) * 1.25);
          // cuenta estar entero en el cristal, lo grande que se ve y no quedar detrás del robot, que está en el centro
          score += (clash ? -0.4 : 1) * (0.6 + p.r * 2) - (Math.abs(p.x) < 0.08 ? 0.5 : 0);
        });
        if (score > top) {
          top = score;
          best = { at, yaw };
        }
      }
  return best;
}

const slab = (points: [number, number][], hole: [number, number][] | null, depth: number) => {
  const s = new THREE.Shape(points.map(p => new THREE.Vector2(...p)));
  if (hole) s.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(...p))));
  return new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.06,
    bevelThickness: 0.06,
    bevelSegments: 2,
  });
};
const WINDOW: [number, number][] = [
  [-7.2, 2.2],
  [-6, 0.75],
  [6, 0.75],
  [7.2, 2.2],
  [7.2, 5.3],
  [5.4, 6.8],
  [-5.4, 6.8],
  [-7.2, 5.3],
];

/** pantalla con datos que se mueven; `kind` cambia el dibujo */
const screen = (color: THREE.Color, time: { value: number }, kind: number) =>
  new THREE.ShaderMaterial({
    uniforms: { uC: { value: color }, uT: time, uK: { value: kind } },
    vertexShader:
      'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vU; uniform vec3 uC; uniform float uT, uK;
      float h(float n) { return fract(sin(n * 78.23) * 4375.5); }
      void main() { vec2 u = vU; vec2 g = abs(fract(u * vec2(16.0, 9.0)) - 0.5); float a = 0.05 + 0.10 * smoothstep(0.46, 0.5, max(g.x, g.y));
        if (uK < 0.5) { float i = floor(u.x * 18.0), t = 0.2 + 0.6 * h(i + floor(uT * 0.8 + h(i))); a += step(u.y, t) * step(0.18, fract(u.x * 18.0)) * 0.55; }
        else if (uK < 1.5) { float y = 0.5 + 0.17 * sin(u.x * 9.0 + uT * 1.7) + 0.09 * sin(u.x * 23.0 - uT * 2.3); a += 0.9 * smoothstep(0.03, 0.0, abs(u.y - y)) + 0.18 * step(u.y, y); }
        else { vec2 q = (u - 0.5) * vec2(1.7, 1.0); float r = length(q); a += 0.6 * smoothstep(0.012, 0.0, abs(fract(r * 5.0) - 0.5) / 5.0) * step(r, 0.45); float w = atan(q.y, q.x) - uT; a += 0.5 * smoothstep(0.8, 1.0, 1.0 - fract(w / 6.28318)) * step(r, 0.45); }
        a *= smoothstep(0.0, 0.02, u.x) * smoothstep(1.0, 0.98, u.x) * smoothstep(0.0, 0.03, u.y) * smoothstep(1.0, 0.97, u.y);
        gl_FragColor = vec4(uC * a * 1.5 + vec3(0.004, 0.01, 0.026), 1.0); }`,
  });

export type Lookout = ReturnType<typeof buildLookout>;
/** `light` es el color de lo que hay al otro lado del cristal: baña el suelo y los cantos */
export function buildLookout(color: THREE.Color, light: THREE.Color) {
  const group = new THREE.Group(),
    time = { value: 0 },
    open = { value: 0 },
    glow = { value: light.clone().lerp(new THREE.Color('#bcd4ff'), 0.45) };
  // la luz del ventanal se calcula en el propio material: una lámpara de verdad obligaría a recompilar todo el universo
  const lit = (tint: number, metalness: number, roughness: number, k: number) => {
    const m = new THREE.MeshStandardMaterial({
      ...panels(),
      color: tint,
      metalness,
      roughness,
      normalScale: relief(0.9),
      side: THREE.DoubleSide,
    });
    m.envMapIntensity = 0.35;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uGlow: glow, uDoor: open });
      s.vertexShader = `varying vec3 vL, vLn;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vLn = normal;')}`;
      s.fragmentShader = `varying vec3 vL, vLn; uniform vec3 uGlow; uniform float uDoor;\n${s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        { vec3 n = normalize(vLn), w = vec3(clamp(vL.x, -6.4, 6.4), clamp(vL.y, 1.0, 6.4), ${GLASS.toFixed(1)}) - vL; float d = length(w);
          float f = max(dot(n, w / max(d, 0.001)), 0.0) * 0.9 + 0.1;
          vec3 b = vec3(0.0, 2.2, ${BACK.toFixed(1)}) - vL; float e = length(b);
          totalEmissiveRadiance += diffuseColor.rgb * (uGlow * f * ${k.toFixed(2)} / (1.0 + d * d * 0.07) + vec3(0.75, 0.86, 1.0) * uDoor * 1.3 * (max(dot(n, b / max(e, 0.001)), 0.0) + 0.12) / (1.0 + e * e * 0.12)); }`,
      )}`;
    };
    return m;
  };
  const mats: Record<Part, THREE.Material> = {
    wall: lit(0x5d6985, 0.55, 0.62, 2.6),
    trim: lit(0xa3afcb, 0.8, 0.4, 2.4),
    pad: lit(0x232c46, 0.2, 0.75, 2.2),
    gold: new THREE.MeshStandardMaterial({
      color: 0xe0a62e,
      metalness: 0.9,
      roughness: 0.35,
      emissive: 0x5a3a00,
      emissiveIntensity: 0.5,
    }),
    glow: new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.5) }),
    cold: new THREE.MeshBasicMaterial({ color: new THREE.Color('#cfe2ff').multiplyScalar(1.15) }),
  };
  const add = (k: Kit<Part>, to: THREE.Object3D) => {
    for (const [p, g] of Object.entries(k.build()) as [Part, THREE.BufferGeometry][])
      to.add(new THREE.Mesh(g, mats[p]));
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d),
    k = new Kit<Part>(0.22),
    long = BACK - GLASS,
    mid = (BACK + GLASS) / 2;

  // suelo de losas, techo, paredes con costillas y el muro del ventanal
  k.add('wall', box(X * 2, 0.4, long + 2), [0, -0.2, mid]).add('wall', box(X * 2, 0.4, long + 2), [0, Y + 0.2, mid]);
  k.add('trim', box(4.2, 0.05, long - 1), [0, 0.02, mid + 0.4]);
  for (const s of [-1, 1]) {
    k.add('wall', box(0.4, Y, long + 2), [s * (X + 0.2), Y / 2, mid]);
    k.add('cold', box(0.05, 0.03, long - 1.4), [s * 2.2, 0.05, mid + 0.4]);
    k.add('pad', box(0.5, 1.5, long), [s * (X - 0.2), 0.9, mid]).add('gold', box(0.12, 0.07, long), [
      s * (X - 0.46),
      1.7,
      mid,
    ]);
    for (let z = GLASS + 2; z < BACK; z += 3) {
      k.add('trim', box(0.7, Y, 0.55), [s * (X - 0.25), Y / 2, z]);
      k.add('trim', box(3.4, 0.5, 0.55), [s * (X - 1.4), Y - 0.75, z], [0, 0, -s * 0.6]);
      k.add('cold', box(0.05, 2.6, 0.08), [s * (X - 0.62), 4.1, z]);
    }
  }
  for (let z = GLASS + 2; z < BACK; z += 3) k.add('trim', box(X * 2, 0.4, 0.5), [0, Y - 0.12, z]);
  k.add(
    'wall',
    slab(
      [
        [-X, 0],
        [X, 0],
        [X, Y],
        [-X, Y],
      ],
      WINDOW,
      0.7,
    ),
    [0, 0, GLASS - 0.7],
  );
  const inner = WINDOW.map(([x, y]): [number, number] => [x * 0.968, (y - 3.8) * 0.95 + 3.8]);
  k.add('trim', slab(WINDOW, inner, 0.25), [0, 0, GLASS + 0.02]);
  for (const s of [-1, 1]) {
    // consolas bajo el cristal, a los lados: el centro queda libre
    k.add(
      'pad',
      slab(
        [
          [0, 0],
          [1.5, 0],
          [1.05, 1.02],
          [0, 1.24],
        ],
        null,
        3.4,
      ),
      [s * 5.4 + (s > 0 ? 1.7 : 1.7), 0, GLASS + 0.35],
      [0, -Math.PI / 2, 0],
    );
    k.add('gold', box(3.4, 0.05, 0.06), [s * 5.4, 1.02, GLASS + 1.4]);
  }
  // marco de la puerta
  for (const s of [-1, 1])
    k.add('trim', box(0.7, 4.8, 0.8), [s * 2.15, 2.4, BACK - 0.3]).add('glow', box(0.08, 4.2, 0.1), [
      s * 1.74,
      2.2,
      BACK - 0.75,
    ]);
  k.add('trim', box(5, 0.7, 0.8), [0, 4.75, BACK - 0.3]);
  k.add(
    'wall',
    slab(
      [
        [-X, 0],
        [X, 0],
        [X, Y],
        [-X, Y],
      ],
      [
        [-1.8, 0.01],
        [1.8, 0.01],
        [1.8, 4.4],
        [-1.8, 4.4],
      ],
      0.4,
    ),
    [0, 0, BACK],
  );
  // mesa holográfica
  const T: [number, number, number] = [-3.7, 0, -1.6];
  k.add('pad', new THREE.CylinderGeometry(0.9, 1.25, 0.82, 8), [T[0], 0.41, T[2]])
    .add('trim', new THREE.CylinderGeometry(1.32, 1.12, 0.2, 40), [T[0], 0.92, T[2]])
    .add('glow', new THREE.TorusGeometry(1.2, 0.022, 8, 64).rotateX(Math.PI / 2), [T[0], 1.03, T[2]]);
  add(k, group);

  const leaves = [-1, 1].map(s => {
    const d = new Kit<Part>(0.3),
      g = new THREE.Group();
    d.add('trim', box(1.82, 4.4, 0.22), [s * 0.91, 2.2, 0])
      .add('gold', box(0.07, 3.6, 0.26), [s * 0.12, 2.2, 0])
      .add('pad', box(1.1, 1.5, 0.27), [s * 1, 2.7, 0]);
    add(d, g);
    g.position.z = BACK + 0.2;
    group.add(g);
    return { g, s };
  });
  // al otro lado de la puerta, la luz del pasillo del hangar
  const hall = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 5).rotateY(Math.PI),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#dbe8ff').multiplyScalar(1.02) }),
  );
  hall.position.set(0, 2.4, BACK + 1.4);
  group.add(hall);

  const accent = color.clone().lerp(new THREE.Color('#9fd0ff'), 0.4);
  [-1, 1].forEach((s, i) =>
    [-1, 1].forEach((q, j) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.72),
        screen(accent, time, i * 2 + j === 3 ? 0 : i * 2 + j),
      );
      m.position.set(s * 5.4 + q * 0.82, 1.19, GLASS + 0.9);
      m.rotation.x = -Math.PI / 2 + 0.36;
      group.add(m);
    }),
  );
  // holograma: un globo de líneas con sus lunas
  const holo = new THREE.Group(),
    ghost = (opacity: number) =>
      new THREE.LineBasicMaterial({
        color: accent.clone().multiplyScalar(1.3),
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
  const globe = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(0.42, 18, 12)), ghost(0.3));
  holo.add(globe);
  const rings = [0.72, 0.95, 1.14].map((r, i) => {
    const g = new THREE.Group(),
      pts = Array.from(
        { length: 65 },
        (_, n) => new THREE.Vector3(Math.cos((n / 32) * Math.PI) * r, 0, Math.sin((n / 32) * Math.PI) * r),
      );
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(0.05 + i * 0.012, 14, 10),
      new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(1.7) }),
    );
    moon.position.x = r;
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ghost(0.4)), moon);
    g.rotation.set(0.25 * (i - 1), i * 2, 0.12 * i);
    holo.add(g);
    return g;
  });
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 0.5, 1.3, 40, 1, true),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: accent } },
      vertexShader:
        'varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader:
        'varying float vY; uniform vec3 uC; void main() { gl_FragColor = vec4(uC * pow(1.0 - vY, 2.0) * 0.16, 1.0); }',
    }),
  );
  beam.position.y = -0.1;
  holo.add(beam);
  holo.position.set(T[0], 1.75, T[2]);
  group.add(holo);

  // lo que entra por el ventanal dibuja su forma en el suelo, y el cristal guarda un reflejo muy leve
  const pane = (shape: THREE.BufferGeometry, body: string) =>
    new THREE.Mesh(
      shape,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uC: glow },
        vertexShader:
          'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vP; uniform vec3 uC; void main() { ${body} }`,
      }),
    );
  const pool = pane(
    new THREE.PlaneGeometry(13, 9).rotateX(-Math.PI / 2),
    `float z = vP.z + 4.5, w = 5.6 + z * 0.12; float a = smoothstep(w, w - 0.9, abs(vP.x)) * smoothstep(0.0, 0.7, z) * smoothstep(9.0, 2.0, z); gl_FragColor = vec4(uC * a * 0.17, 1.0);`,
  );
  pool.position.set(0, 0.06, GLASS + 4.6);
  const glass = pane(
    new THREE.ShapeGeometry(new THREE.Shape(inner.map(p => new THREE.Vector2(...p)))),
    `float d = vP.x * 0.8 + vP.y; float a = smoothstep(0.5, 0.0, abs(d - 6.6)) + 0.6 * smoothstep(0.18, 0.0, abs(d - 5.5)) + smoothstep(0.9, 0.0, abs(d + 0.6)); gl_FragColor = vec4(uC * (a * 0.035 + 0.004), 1.0);`,
  );
  glass.position.z = GLASS - 0.1;
  group.add(pool, glass);

  return {
    group,
    /** `door` 0..1 abre la puerta del fondo */
    update(t: number, door: number) {
      time.value = t;
      open.value = door;
      for (const { g, s } of leaves) g.position.x = s * door * 1.75;
      globe.rotation.y = t * 0.35;
      rings.forEach((g, i) => {
        g.rotation.y = i * 2 + t * (0.9 - i * 0.22);
      });
    },
    dispose() {
      group.removeFromParent();
      group.traverse(o => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
    },
  };
}
