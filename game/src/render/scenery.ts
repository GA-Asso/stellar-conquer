// Escenografía de Stellar en el mapa de partida. Solo decora: la simulación no la ve ni choca con ella.
// - Dos quórums de validadores (SCP) en las esquinas libres, que se enlazan con un destello en cada ledger.
// (La ruta de pagos punteada y el logo bajo el centro se quitaron: parecían elementos de juego y confundían.)
// - Satélites relé que orbitan el mapa y parpadean al cerrar cada ledger.
import * as THREE from 'three';
import { NOISE } from '../conquest/planet';
import { coreHome } from '../sim/sim';
import { SIDE_COLORS } from './forge';

const VIOLET = new THREE.Color('#8b5cff');
const CYAN = new THREE.Color('#2ee6ff');

const add = (o: THREE.Object3D, x: number, y: number, z: number) => {
  o.position.set(x, y, z);
  return o;
};
const glowMat = (c: THREE.Color, k = 1.4, opacity = 1) =>
  new THREE.MeshBasicMaterial({
    color: c.clone().multiplyScalar(k),
    transparent: opacity < 1,
    opacity,
    blending: opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: opacity >= 1,
  });

/**
 * Fondo de la galaxia muy por debajo del plano de juego: brazos de polvo, regiones de gas y un tinte del bando
 * alrededor de cada base. Se pinta una sola vez en una textura; después cuesta lo mismo que una imagen.
 */
function dustFloor(renderer: THREE.WebGLRenderer): THREE.Mesh {
  const target = new THREE.WebGLRenderTarget(2048, 2048, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const span = 2600,
    uv = (side: 0 | 1) => {
      const p = coreHome(side);
      return new THREE.Vector2(p.x / span + 0.5, 0.5 - p.z / span);
    };
  const paint = new THREE.ShaderMaterial({
    uniforms: {
      uA: { value: SIDE_COLORS[0] },
      uB: { value: SIDE_COLORS[1] },
      uPa: { value: uv(0) },
      uPb: { value: uv(1) },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform vec3 uA, uB; uniform vec2 uPa, uPb;
      ${NOISE}
      void main() {
        vec2 c = vUv - 0.5; float r = length(c), a = atan(c.y, c.x);
        // el espacio se retuerce hacia el centro: de ahí salen los brazos
        float tw = a + 2.6 * exp(-r * 3.4); vec3 p = vec3(cos(tw), sin(tw), 0.4) * r * 9.0;
        vec3 w = vec3(fbm(p + 1.0, 5), fbm(p + 5.2, 5), fbm(p + 9.7, 5));
        float gas = fbm(p * 1.1 + w * 2.6, 7), lanes = fbm(p * 2.3 + w * 3.2 + 20.0, 7), fine = fbm(p * 7.0 + w * 4.0, 5);
        float arm = 0.5 + 0.5 * cos(tw * 2.0 - 1.1);
        float k = smoothstep(0.36, 0.78, gas + arm * 0.2 - 0.06);
        vec3 col = mix(vec3(0.03, 0.09, 0.24), vec3(0.28, 0.12, 0.42), smoothstep(0.35, 0.7, w.x));
        col = mix(col, vec3(0.05, 0.3, 0.38), smoothstep(0.52, 0.75, w.y) * 0.75);
        col = mix(col, vec3(0.75, 0.42, 0.2), smoothstep(0.17, 0.0, r) * 0.75);
        col = mix(col, uA * 0.55, exp(-pow(length(vUv - uPa) * 8.0, 2.0)) * 0.75);
        col = mix(col, uB * 0.55, exp(-pow(length(vUv - uPb) * 8.0, 2.0)) * 0.75);
        // vetas de polvo oscuro que recortan el gas y filamentos claros en sus bordes
        float cut = smoothstep(0.46, 0.6, lanes);
        float rim = smoothstep(0.42, 0.5, lanes) * smoothstep(0.58, 0.5, lanes);
        col *= k * (0.35 + 1.1 * fine) * (1.0 - cut * 0.85);
        col += vec3(0.5, 0.45, 0.7) * rim * k * fine * 0.28;
        gl_FragColor = vec4(col * smoothstep(0.5, 0.26, r), 1.0);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), paint),
    stage = new THREE.Scene().add(quad);
  quad.frustumCulled = false;
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(stage, new THREE.Camera());
  renderer.setRenderTarget(before);
  quad.geometry.dispose();
  paint.dispose();
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(span, span),
    new THREE.MeshBasicMaterial({
      map: target.texture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      opacity: 0.46,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = -170;
  m.renderOrder = -1;
  return m;
}

export class Scenery {
  readonly group = new THREE.Group();
  private quorumLinks: THREE.LineBasicMaterial[] = [];
  private nodes: THREE.Mesh[] = [];
  private sats: {
    obj: THREE.Group;
    light: THREE.MeshBasicMaterial;
    r: number;
    speed: number;
    phase: number;
    y: number;
  }[] = [];
  private flash = 0;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.group.add(dustFloor(renderer));
    const hull = new THREE.MeshStandardMaterial({ color: 0xc9cfdc, metalness: 0.5, roughness: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2c3244, metalness: 0.6, roughness: 0.4 });

    // quórums de validadores en las dos esquinas sin bases
    for (const [cx, cz] of [
      [-325, -325],
      [325, 325],
    ]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + (cx < 0 ? 0.3 : 1.3);
        const p = new THREE.Vector3(cx + Math.cos(a) * 26, -2, cz + Math.sin(a) * 26);
        pts.push(p);
        const node = new THREE.Group();
        node.add(add(new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4, 2, 6), dark), 0, 0, 0));
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(2.4, 0), glowMat(VIOLET, 1.5));
        gem.scale.y = 1.6;
        node.add(add(gem, 0, 5, 0));
        this.nodes.push(gem);
        const band = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.25, 6, 24), glowMat(VIOLET, 1.2));
        band.rotation.x = Math.PI / 2;
        node.add(add(band, 0, 1.2, 0));
        add(node, p.x, p.y, p.z);
        node.scale.setScalar(1.7);
        this.group.add(node);
      }
      const mat = new THREE.LineBasicMaterial({
        color: VIOLET.clone().multiplyScalar(1.3),
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const geo = new THREE.BufferGeometry().setFromPoints([...pts, pts[0]].map(p => p.clone().setY(6)));
      this.group.add(new THREE.Line(geo, mat));
      this.quorumLinks.push(mat);
    }

    // satélites relé en órbita alta alrededor del mapa
    for (let i = 0; i < 4; i++) {
      const sat = new THREE.Group();
      sat.scale.setScalar(1.6);
      sat.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, 2), hull));
      for (const x of [-3, 3])
        sat.add(
          add(
            new THREE.Mesh(
              new THREE.BoxGeometry(3.4, 0.1, 1.6),
              new THREE.MeshStandardMaterial({
                color: 0x14204a,
                emissive: 0x0b1f6b,
                emissiveIntensity: 0.6,
                metalness: 0.6,
                roughness: 0.3,
              }),
            ),
            x,
            0,
            0,
          ),
        );
      const light = glowMat(CYAN, 2);
      sat.add(add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), light), 0, 1, 0));
      this.group.add(sat);
      this.sats.push({
        obj: sat,
        light,
        r: 420 + (i % 2) * 24,
        speed: 0.02 + i * 0.004,
        phase: i * 1.6,
        y: 18 + i * 4,
      });
    }

    scene.add(this.group);
  }

  // destello del consenso: los quórums se enlazan y los satélites parpadean
  onLedger() {
    this.flash = 1;
  }

  update(t: number, dt: number) {
    this.flash = Math.max(0, this.flash - dt * 1.2);
    for (const m of this.quorumLinks) m.opacity = 0.18 + this.flash * 0.7;
    this.nodes.forEach((n, i) => {
      n.rotation.y = t * 0.8 + i;
      n.position.y = 5 + Math.sin(t * 1.5 + i) * 0.5;
    });
    for (const s of this.sats) {
      const a = s.phase + t * s.speed;
      s.obj.position.set(Math.cos(a) * s.r, s.y, Math.sin(a) * s.r);
      s.obj.rotation.y = -a;
      s.light.color.copy(CYAN).multiplyScalar(0.8 + this.flash * 2.5 + (Math.sin(t * 4 + s.phase) > 0.8 ? 1 : 0));
    }
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.group.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach(x => x.dispose());
      else mat?.dispose();
    });
  }
}
