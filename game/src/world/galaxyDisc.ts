// Disco de gas y polvo de cada galaxia. Los brazos siguen la misma espiral con la que el atlas coloca los
// planetas, así que los proyectos quedan dentro de ellos.
import * as THREE from 'three';
import { NOISE } from '../conquest/planet';
import { ARM_TWIST, type Spiral } from './atlas';

export interface Disc {
  /** el gas gira con sus planetas */ mesh: THREE.Mesh;
  setFocus(k: number): void;
  update(t: number): void;
}

/** el gas suma luz sobre el fondo azul y se aclara: se compensa con un color más intenso */
function saturate(hex: string) {
  const c = new THREE.Color(hex),
    k = Math.max(c.r, c.g, c.b);
  return c.setRGB((c.r / k) ** 1.7, (c.g / k) ** 1.7, (c.b / k) ** 1.7);
}

export function buildDisc(color: string, center: [number, number], y: number, shape: Spiral): Disc {
  const size = shape.R * 1.5;
  const uniforms = {
    uColor: { value: saturate(color) },
    uTime: { value: 0 },
    uFocus: { value: 0 },
    uSeed: { value: Math.abs(center[0] * 0.013 + center[1] * 0.007) },
    uR0: { value: shape.r0 / size },
    uR: { value: shape.R / size },
    uArms: { value: shape.arms },
    uTwist: { value: ARM_TWIST },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 2, size * 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader:
        'varying vec2 vQ; varying float vD; void main() { vD = -(modelViewMatrix * vec4(position, 1.0)).z; vQ = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vQ /= ' +
        size.toFixed(2) +
        '; }',
      fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uTime, uFocus, uSeed, uR0, uR, uArms, uTwist; varying vec2 vQ; varying float vD;
      ${NOISE}
      void main() {
        float r = length(vQ); if (r > 1.0) discard;
        float t = (r - uR0) / (uR - uR0);
        float ang = atan(vQ.y, vQ.x + 1e-5) - t * uTwist;
        float cloud = fbm(vec3(vQ * 5.0, uSeed + uTime * 0.006), 3);
        float wisp = fbm(vec3(vQ * 19.0 + cloud * 3.0, uSeed + 7.0 - uTime * 0.009), 4);
        // brazo: máximo donde el atlas pone los planetas, con el borde deshecho por el ruido
        float arm = 0.5 + 0.5 * cos(uArms * ang + (cloud - 0.5) * 2.6);
        arm = pow(clamp(arm, 0.0, 1.0), 1.7);
        float edge = smoothstep(1.0, 0.45, r);
        float core = exp(-r * r * 26.0);
        float gas = (arm * 0.85 + 0.1) * edge * smoothstep(0.22, 0.78, wisp) * smoothstep(-0.1, 0.35, r / max(uR0, 0.001));
        vec3 hot = mix(uColor, vec3(1.0, 0.95, 0.88), 0.3);
        vec3 col = mix(uColor, uColor.brg, 0.22 * cloud) * gas * 0.34;
        col += hot * pow(max(gas, 0.0), 2.4) * 0.3 + hot * core * (0.1 + 0.1 * wisp);
        // de cerca el gas se atenúa: si no, tapa a los planetas con manchas borrosas
        gl_FragColor = vec4(col * (0.8 + 0.2 * uFocus) * mix(0.05, 0.42, smoothstep(160.0, 900.0, vD)), 1.0);
      }`,
    }),
  );
  // cada disco se inclina hacia un lado distinto; el del centro queda plano, bajo el Observatorio
  const lean = y ? 0.5 : 0,
    way = center[0] * 0.011 + center[1] * 0.007;
  mesh.rotation.set(-Math.PI / 2 + Math.sin(way) * lean, Math.cos(way) * lean, 0);
  mesh.position.set(center[0], y - 26, center[1]);
  mesh.renderOrder = -5;
  return {
    mesh,
    setFocus(k) {
      uniforms.uFocus.value = k;
    },
    update(t) {
      uniforms.uTime.value = t;
    },
  };
}
