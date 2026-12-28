// Nubes de asteroides alrededor de la nave mientras se vuela. Las rocas viven en una caja que se repite por todo el espacio
// y la tarjeta gráfica las coloca: hay nubes densas y zonas limpias siempre en el mismo sitio, sin guardar nada ni mover nada
// desde aquí. Son solo paisaje: se apartan de la nave en vez de chocar con ella.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RELIEF, VALUE3 } from '../render/matter';

/** ancho y alto de la caja que acompaña a la nave */
const WIDE = 420,
  TALL = 300;

/** roca con bultos y golpes hundidos; `detail` son las subdivisiones de su malla */
function boulder(detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const rock = mergeVertices(g),
    p = rock.attributes.position,
    v = new THREE.Vector3(),
    n = new THREE.Vector3();
  const dents = Array.from({ length: 11 }, (_, i) =>
    new THREE.Vector3(
      Math.sin(i * 2.4) * Math.sqrt(1 - (i / 5.5 - 0.9) ** 2 * 0.98),
      i / 5.5 - 0.9,
      Math.cos(i * 2.4) * 0.8,
    ).normalize(),
  );
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize();
    let r =
      1 +
      0.16 * Math.sin(n.x * 3.1 + n.y * 2.3) +
      0.11 * Math.sin(n.z * 5.3 - n.y * 3.7 + 1) +
      0.05 * Math.sin(n.x * 9.1 + n.z * 7.7);
    dents.forEach((d, k) => {
      r -= 0.2 * THREE.MathUtils.smoothstep(n.dot(d), 0.78 + (k % 3) * 0.05, 1);
    });
    v.copy(n).multiplyScalar(r);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  rock.computeVertexNormals();
  return rock;
}

export class Debris {
  readonly group = new THREE.Group();
  private at = { value: new THREE.Vector3() };
  private on = { value: 0 };
  private time = { value: 0 };

  /** `few`: la mitad, para teléfonos */
  constructor(few = false) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
    mat.defines!.PLAIN = '';
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uAt: this.at, uOn: this.on, uTime: this.time });
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
        attribute vec3 aAt; attribute vec4 aTurn; attribute float aSize; uniform vec3 uAt; uniform float uOn, uTime; varying vec3 vRk; varying float vTone;
        ${VALUE3}
        vec3 spin(vec3 p) { float a = aTurn.w + uTime * (fract(aTurn.w * 7.3) - 0.5) * 0.5, c = cos(a), s = sin(a); return p * c + cross(aTurn.xyz, p) * s + aTurn.xyz * dot(aTurn.xyz, p) * (1.0 - c); }`,
        )
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = spin(normal);')
        .replace(
          '#include <begin_vertex>',
          `
          vec3 box = vec3(${WIDE}.0, ${TALL}.0, ${WIDE}.0), home = uAt + mod(aAt * box - uAt, box) - box * 0.5, away = home - uAt;
          // nubes: donde el ruido es alto hay muchas; fuera quedan unas pocas sueltas
          float cloud = smoothstep(0.36, 0.6, mn(home * 0.0052 + 3.7)), rare = step(fract(aTurn.w * 13.7), 0.16 + cloud * 0.84);
          float edge = 1.0 - smoothstep(0.36, 0.49, max(length(away.xz) / box.x, abs(away.y) / box.y)), d = length(away), size = aSize * rare * edge * uOn;
          home += away / max(d, 0.01) * (13.0 + aSize) * exp(-d * d / 420.0);  // se abren al paso de la nave
          size *= smoothstep(aSize * 1.8, aSize * 6.0, distance(cameraPosition, home));  // y ninguna tapa la pantalla
          vRk = position * aSize * 0.8 + aAt * 40.0; vTone = fract(aTurn.w * 3.1);
          vec3 transformed = home + spin(position * vec3(1.0, 0.72 + 0.28 * vTone, 0.86)) * size;`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vRk; varying float vTone;\n${VALUE3}\n${RELIEF}`)
        .replace(
          '#include <color_fragment>',
          `
          float wide = mn(vRk * 1.1), fine = mn(vRk * 4.3) * 0.65 + mn(vRk * 11.0) * 0.35, rough = wide * 0.5 + fine * 0.5;
          diffuseColor.rgb = mix(vec3(0.03, 0.022, 0.02), mix(vec3(0.3, 0.17, 0.1), vec3(0.17, 0.15, 0.15), vTone), smoothstep(0.2, 0.8, rough));`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          'normal = relieve(normal, -vViewPosition, (wide * 0.5 + fine * 0.32) * smoothstep(0.35, 0.05, length(fwidth(vRk))), 0.9);',
        );
    };
    mat.customProgramCacheKey = () => 'debris';
    // pocas grandes y bien talladas, y muchas pequeñas y ligeras
    this.group.add(
      this.swarm(boulder(6), few ? 45 : 90, 3, 8.5, mat),
      this.swarm(boulder(1), few ? 800 : 1600, 0.35, 2, mat),
    );
    this.group.visible = false;
  }

  private swarm(rock: THREE.BufferGeometry, n: number, min: number, max: number, mat: THREE.Material): THREE.Mesh {
    const g = new THREE.InstancedBufferGeometry(),
      at = new Float32Array(n * 3),
      turn = new Float32Array(n * 4),
      size = new Float32Array(n),
      axis = new THREE.Vector3();
    g.index = rock.index;
    g.attributes.position = rock.attributes.position;
    g.attributes.normal = rock.attributes.normal;
    g.instanceCount = n;
    for (let i = 0; i < n; i++) {
      at.set([Math.random(), Math.random(), Math.random()], i * 3);
      axis.randomDirection();
      turn.set([axis.x, axis.y, axis.z, Math.random() * 6.28], i * 4);
      size[i] = min + (max - min) * Math.random() ** 2.6;
    }
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 3));
    g.setAttribute('aTurn', new THREE.InstancedBufferAttribute(turn, 4));
    g.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1));
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    return m;
  }

  /** `k`: 1 volando con la nave, 0 en el mapa y en las cinemáticas */
  update(t: number, ship: THREE.Vector3, k: number) {
    this.time.value = t;
    this.at.value.copy(ship);
    this.on.value = k;
    this.group.visible = k > 0.01;
  }
}
