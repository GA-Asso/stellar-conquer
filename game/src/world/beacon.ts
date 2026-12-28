// Lo que rodea al Observatorio Raven en el centro del mapa: un barrido de radar, un haz que se ve desde cualquier galaxia
// y las señales que le llegan de todas. Tres mallas y ningún cálculo por cuadro fuera de la GPU.
import * as THREE from 'three';
import type { Galaxy } from './ecosystem';

/** alto del foco de la antena, donde llegan las señales */
const FOCUS = 56,
  RADAR = 92,
  BEAM = 420;
const glow = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
} as const;

export function buildBeacon(galaxies: Galaxy[], at: [number, number]): { group: THREE.Group; update(t: number): void } {
  const group = new THREE.Group(),
    time = { value: 0 },
    color = { value: new THREE.Color('#35dcff') };
  group.position.set(at[0], 0, at[1]);

  const radar = new THREE.Mesh(
    new THREE.CircleGeometry(RADAR, 72),
    new THREE.ShaderMaterial({
      ...glow,
      uniforms: { time, color },
      vertexShader:
        'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float time; uniform vec3 color; varying vec2 vP;
      void main() {
        if (dot(vP, vP) < 1.0) discard;
        float r = length(vP) / ${RADAR}.0, turn = fract((atan(vP.y, vP.x) / 6.28319) + time * 0.09);
        float rings = smoothstep(0.035, 0.0, abs(fract(r * 4.0 + 0.5) - 0.5)) * 0.32;
        float edge = smoothstep(0.012, 0.0, abs(r - 0.985)) * 0.7;
        gl_FragColor = vec4(color, (rings + edge + pow(turn, 9.0) * 0.16) * smoothstep(0.28, 0.5, r));
      }`,
    }),
  );
  radar.rotation.x = -Math.PI / 2;
  radar.position.y = -4;

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(15, 2.5, BEAM, 32, 1, true),
    new THREE.ShaderMaterial({
      ...glow,
      uniforms: { time, color },
      vertexShader:
        'varying vec2 vU; varying float vF; void main() { vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
      // en el borde, el suavizado puede leer vU.y un poco por encima de 1: sin el max sale un valor inválido y el resplandor
      // lo extiende a toda la pantalla, que se queda negra
      fragmentShader: `uniform float time; uniform vec3 color; varying vec2 vU; varying float vF;
      void main() { float pulse = 0.75 + 0.25 * sin(vU.y * 40.0 - time * 3.0); gl_FragColor = vec4(color, pow(max(0.0, 1.0 - vU.y), 1.6) * vF * vF * pulse * 0.34); }`,
    }),
  );
  beam.position.y = FOCUS + BEAM / 2;

  // una señal por galaxia, en una sola malla: cada una es un tubo fino que sube desde su centro y baja a la antena
  const pos: number[] = [],
    along: number[] = [],
    tint: number[] = [],
    index: number[] = [];
  for (const g of galaxies) {
    const from = new THREE.Vector3(g.center[0] - at[0], g.y + 8, g.center[1] - at[1]),
      far = from.length();
    if (far < 50) continue;
    const to = new THREE.Vector3(0, FOCUS, 0),
      mid = from
        .clone()
        .lerp(to, 0.5)
        .add(new THREE.Vector3(0, far * 0.12, 0));
    const tube = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 48, 0.7, 4),
      c = new THREE.Color(g.color),
      base = pos.length / 3;
    const p = tube.attributes.position,
      u = tube.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      along.push(u.getX(i) * far);
      tint.push(c.r, c.g, c.b);
    }
    for (const i of tube.index!.array) index.push(base + i);
    tube.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  geo.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
  geo.setIndex(index);
  // cerca de la cámara se desvanecen: un tubo a dos metros del ojo parece un muro
  const signals = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      ...glow,
      uniforms: { time },
      vertexShader:
        'attribute float along; attribute vec3 tint; varying float vA; varying float vD; varying vec3 vC; void main() { vA = along; vC = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); vD = -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader:
        'uniform float time; varying float vA; varying float vD; varying vec3 vC; void main() { float k = fract(vA / 260.0 - time * 0.22); gl_FragColor = vec4(vC, (0.07 + pow(k, 14.0) * 0.9) * smoothstep(130.0, 380.0, vD)); }',
    }),
  );

  group.add(radar, beam, signals);
  return {
    group,
    update: t => {
      time.value = t;
    },
  };
}
