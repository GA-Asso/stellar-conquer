// Escena espacial: cámara orbital, nebulosa procedural y bloom (sin campos de estrellas).
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { MAP_HALF } from '../sim/defs';
import { installMatter } from './matter';
import { Mist } from './mist';
import { studio } from './studio';

export const STELLAR_GOLD = new THREE.Color('#fdda24');
export const STELLAR_VIOLET = new THREE.Color('#8b5cff');

// Cámara que orbita un punto del plano de juego. yaw = giro, pitch = inclinación.
type WheelStep = Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>;
/** cuánto puede adelantarse el zoom de la rueda a la cámara */
const WHEEL_LEAD = 1.45;
/** cambio de distancia de un evento de rueda: un clic de ratón, un 11 %; el pellizco (ctrlKey) mide mucho menos y cuenta más */
export function wheelFactor(e: WheelStep): number {
  const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
  return Math.exp(THREE.MathUtils.clamp(px * (e.ctrlKey ? 0.008 : 0.001), -0.11, 0.11));
}

export class OrbitRig {
  target = new THREE.Vector3(0, 0, 0);
  yaw = Math.PI * 0.25;
  pitch = 0.95;
  distance = 190;
  /** hasta dónde puede alejarse el punto de mira del origen (el universo es mayor que una partida) */
  bound = MAP_HALF + 20;
  private goal = { yaw: this.yaw, pitch: this.pitch, distance: this.distance, target: this.target.clone() };

  /** temblor de cámara (0..1+): decae solo; lo usan las explosiones grandes */
  private trauma = 0;
  private shakeT = 0;
  shake(amount: number) {
    this.trauma = Math.min(1.5, this.trauma + amount);
  }

  constructor(public camera: THREE.PerspectiveCamera) {}

  rotate(dYaw: number, dPitch: number) {
    this.goal.yaw += dYaw;
    this.goal.pitch = THREE.MathUtils.clamp(this.goal.pitch + dPitch, this.minPitch, 1.48);
  }
  /** hasta dónde baja la cámara; con un valor negativo también se mira desde abajo */
  minPitch = 0.25;
  /** límites del zoom: la partida los amplía porque usa un campo de visión más cerrado */
  minDist = 45;
  maxDist = 720;
  zoom(f: number) {
    // si un encuadre automático ya estaba más cerca del mínimo, el primer gesto no lo empuja hacia atrás
    this.goal.distance = THREE.MathUtils.clamp(
      this.goal.distance * f,
      Math.min(this.minDist, this.goal.distance),
      this.maxDist,
    );
  }
  /**
   * Zoom de la rueda y del trackpad. Un gesto del trackpad manda decenas de eventos pequeños y sigue por inercia: se
   * avanza según lo que mide cada uno, y el encuadre pedido nunca se separa mucho del que se ve, así que al soltar para.
   */
  wheel(e: WheelStep) {
    const want = THREE.MathUtils.clamp(
      this.goal.distance * wheelFactor(e),
      this.distance / WHEEL_LEAD,
      this.distance * WHEEL_LEAD,
    );
    this.zoom(want / this.goal.distance);
  }
  /** cambia el campo de visión manteniendo el mismo encuadre (se acerca o aleja la cámara en proporción) */
  setFov(fov: number) {
    const f = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.distance *= f;
    this.goal.distance *= f;
    this.minDist *= f;
    this.maxDist *= f;
  }
  /** distancia equivalente con el campo de visión de 50° (para que el resto del código no dependa del fov) */
  get framing() {
    return (
      (this.distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / Math.tan(THREE.MathUtils.degToRad(25))
    );
  }
  // desplaza en coordenadas de pantalla (derecha / adelante) respecto al giro actual
  pan(right: number, forward: number) {
    const k =
      (this.goal.distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) /
      Math.tan(THREE.MathUtils.degToRad(25)) /
      200;
    const sx = Math.cos(this.goal.yaw),
      sz = -Math.sin(this.goal.yaw);
    const fx = -Math.sin(this.goal.yaw),
      fz = -Math.cos(this.goal.yaw);
    this.goal.target.x += (sx * right + fx * forward) * k;
    this.goal.target.z += (sz * right + fz * forward) * k;
    this.clampTarget();
  }
  /** coloca la cámara en un encuadre fijo; `instant` salta sin transición */
  frame(yaw: number, pitch: number, distance: number, instant = false) {
    this.goal.yaw = yaw;
    this.goal.pitch = pitch;
    this.goal.distance = distance;
    if (instant) {
      this.yaw = yaw;
      this.pitch = pitch;
      this.distance = distance;
      this.target.copy(this.goal.target);
    }
  }
  /** plano de cine: la cámara deja la órbita y se pone aquí; `k` 1 → 0 la devuelve poco a poco */
  pose: {
    eye: THREE.Vector3;
    look: THREE.Vector3;
    k: number;
    /** inclinación del horizonte */ roll?: number;
    /** el paso de un encuadre al otro es un solo giro, sin latigazos */ turn?: boolean;
  } | null = null;
  private seen = new THREE.Vector3();
  private from = new THREE.Quaternion();
  private to = new THREE.Quaternion();
  /** velocidad con la que la cámara llega a su encuadre; más bajo = movimiento más largo y suave */
  glide = 10;
  /** encuadre al que va la cámara (no el actual) */
  get aim() {
    return {
      yaw: this.goal.yaw,
      pitch: this.goal.pitch,
      distance: this.goal.distance,
      x: this.goal.target.x,
      y: this.goal.target.y,
      z: this.goal.target.z,
    };
  }
  lookAt(x: number, z: number, y = 0) {
    this.goal.target.set(x, y, z);
    this.clampTarget();
  }
  private clampTarget() {
    const m = this.bound;
    this.goal.target.x = THREE.MathUtils.clamp(this.goal.target.x, -m, m);
    this.goal.target.z = THREE.MathUtils.clamp(this.goal.target.z, -m, m);
  }

  update(dt: number) {
    const k = 1 - Math.exp(-dt * 10);
    const g = 1 - Math.exp(-dt * this.glide);
    this.yaw += (this.goal.yaw - this.yaw) * k;
    this.pitch += (this.goal.pitch - this.pitch) * g;
    this.distance += (this.goal.distance - this.distance) * g;
    this.target.lerp(this.goal.target, k);
    const cp = Math.cos(this.pitch),
      sp = Math.sin(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.distance,
      this.target.y + sp * this.distance,
      this.target.z + Math.cos(this.yaw) * cp * this.distance,
    );
    this.seen.copy(this.target);
    const pose = this.pose;
    if (pose?.turn && pose.k < 1) {
      const p = this.camera.position,
        x = p.x,
        y = p.y,
        z = p.z;
      this.camera.lookAt(this.seen);
      this.from.copy(this.camera.quaternion);
      p.copy(pose.eye);
      this.camera.lookAt(pose.look);
      this.to.copy(this.camera.quaternion);
      p.set(x, y, z).lerp(pose.eye, pose.k);
      this.camera.quaternion.slerpQuaternions(this.from, this.to, pose.k);
    } else {
      if (pose) {
        this.camera.position.lerp(pose.eye, pose.k);
        this.seen.lerp(pose.look, pose.k);
      }
      this.camera.lookAt(this.seen);
    }
    if (this.pose?.roll) this.camera.rotateZ(this.pose.roll * this.pose.k);
    if (this.trauma > 0.001) {
      this.shakeT += dt;
      const a = this.trauma * this.trauma * this.distance * 0.025;
      this.camera.position.x += Math.sin(this.shakeT * 53) * a;
      this.camera.position.y += Math.sin(this.shakeT * 41 + 1) * a * 0.6;
      this.camera.position.z += Math.cos(this.shakeT * 47 + 2) * a;
      this.trauma = Math.max(0, this.trauma - dt * 0.9);
    }
  }
}

const nebulaVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// fbm de ruido de valor sobre la dirección: nubes violetas con vetas doradas al estilo Stellar
const nebulaFrag = /* glsl */ `
varying vec3 vDir;
uniform float uTime; uniform vec3 uBlue, uViolet, uVein; uniform float uShift;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(vDir);
  float n = fbm(d * 2.4 + uShift + vec3(0.0, uTime * 0.004, 0.0));
  float m = fbm(d * 5.0 + uShift - vec3(uTime * 0.003));
  float band = exp(-pow(d.y * 2.2 + 0.25 * sin(d.x * 3.0), 2.0));
  vec3 deep = vec3(0.012, 0.012, 0.03);
  vec3 col = deep;
  col = mix(col, uBlue, smoothstep(0.35, 0.8, n) * 0.7);
  col = mix(col, uViolet, smoothstep(0.45, 0.9, n * band + m * 0.3) * 0.85);
  col += uVein * pow(smoothstep(0.62, 0.95, m * band), 3.0) * 0.35;
  gl_FragColor = vec4(col, 1.0);
}`;

// pasada final, después del tone mapping: gradación de color (sombras hacia el azul, luces hacia el oro),
// viñeta, aberración cromática solo en los bordes y un grano muy fino que quita el aspecto plano del CG
/** todo lo que va después de dibujar la escena, en un solo pase: suma el resplandor, ajusta el tono y da el acabado.
 *  Antes eran cuatro pases a pantalla completa, varios con suavizado de bordes, y costaban más que la propia escena */
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tBloom: { value: null as THREE.Texture | null },
    tMist: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uMist: { value: 0 },
    uBlur: { value: 0 },
    uBack: { value: new THREE.Matrix4() },
    uPlane: { value: new THREE.Vector2(1, 6000) },
    uTime: { value: 0 },
    uWarp: { value: 0 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform sampler2D tBloom; uniform float uTime; uniform float uWarp; uniform float uAspect; varying vec2 vUv;
    uniform sampler2D tMist; uniform sampler2D tDepth; uniform float uMist; uniform vec2 uPlane;
    float away(vec2 p) { return uPlane.x * uPlane.y / (uPlane.y - texture2D(tDepth, p).r * (uPlane.y - uPlane.x)); }
    // la niebla viene en pequeño: de sus puntos vecinos solo cuentan los que están a la misma distancia, para no manchar los bordes
    vec4 mist() {
      vec2 size = vec2(textureSize(tMist, 0)), at = vUv * size - 0.5, f = fract(at), base = floor(at) + 0.5; float here = away(vUv), all = 0.0; vec4 sum = vec4(0.0);
      for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
        vec2 o = vec2(x, y), p = clamp((base + o) / size, vec2(0.0), vec2(1.0)), d = abs(o - f);
        float w = (1.0 - d.x) * (1.0 - d.y) / (1.0 + 30.0 * abs(away(p) - here) / here) + 1e-4;
        sum += texture2D(tMist, p) * w; all += w;
      }
      return sum / all;
    }
    // desenfoque de velocidad: cuánto se movió cada punto en pantalla desde el cuadro anterior, según su distancia. Lo que va
    // pegado a la cámara (la nave) queda nítido y no mancha lo que tiene al lado
    uniform float uBlur; uniform mat4 uBack;
    float free(vec2 p) { return smoothstep(24.0, 40.0, away(p)); }
    vec3 rush(vec3 sharp) {
      vec4 was = uBack * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).r * 2.0 - 1.0, 1.0);
      vec2 v = (vUv - (was.xy / max(was.w, 1e-4) * 0.5 + 0.5)) * uBlur * free(vUv); float l = length(v);
      if (was.w <= 0.0 || l < 0.0008) return sharp;
      v *= min(1.0, 0.045 / l);
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5, all = 1.0; vec3 sum = sharp;
      for (int i = 0; i < 7; i++) { vec2 p = clamp(vUv + v * ((float(i) + 0.5 + j) / 7.0 - 0.5), 0.001, 0.999); float w = free(p); sum += min(texture2D(tDiffuse, p).rgb, vec3(6.0)) * w; all += w; }
      return sum / all;
    }
    float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float r = length(c * vec2(uAspect, 1.0));
      // aberración cromática que crece hacia los bordes (y un poco más a toda velocidad)
      vec2 off = c * (0.0016 + uWarp * 0.004) * smoothstep(0.15, 0.75, r);
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      if (uBlur > 0.01) col = rush(col);
      if (uMist > 0.5) { vec4 m = mist(); col = col * m.a + m.rgb; }
      gl_FragColor = vec4(col + texture2D(tBloom, vUv).rgb, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      col = gl_FragColor.rgb;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, col * vec3(0.92, 0.98, 1.12), (1.0 - smoothstep(0.0, 0.45, l)) * 0.6);
      col = mix(col, col * vec3(1.06, 1.02, 0.92), smoothstep(0.55, 1.0, l) * 0.5);
      col = mix(vec3(l), col, 1.08);
      col *= mix(1.0, smoothstep(1.05, 0.25, r), 0.55 + uWarp * 0.2);
      col += (rnd(vUv * 731.0 + fract(uTime * 7.3)) - 0.5) * 0.022;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

/** en pantallas Retina, dibujar a 2× cuesta más del doble que a 1.25× y con el suavizado de bordes casi no se nota */
const MAX_PIXEL_RATIO = 1.25;

/** colores del cielo: nubes frías, nubes cálidas y vetas */
export interface SkyColors {
  blue: string;
  violet: string;
  vein: string;
  /** mueve las nubes */ shift: number;
}
/** el del Universo, ya en valores lineales */
const SKY = {
  uBlue: new THREE.Color(0.04, 0.1, 0.26),
  uViolet: new THREE.Color(0.22, 0.09, 0.42),
  uVein: new THREE.Color(0.99, 0.85, 0.14),
};

export interface SpaceScene {
  /** vuelve a pintar el cielo con otros colores */
  setSky(c: SkyColors): void;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rig: OrbitRig;
  /** luz principal */
  sun: THREE.DirectionalLight;
  /** niebla volumétrica y destellos de los disparos */
  mist: Mist;
  bloom: UnrealBloomPass;
  /** 0..1: intensidad del efecto de velocidad (viñeta y aberración) */
  setWarp(k: number): void;
  /** 0..1: desenfoque de lo que pasa deprisa */
  setBlur(k: number): void;
  resize(): void;
  /** el resplandor se calcula a media resolución: se ve casi igual y cuesta mucho menos */
  setLightBloom(on: boolean): void;
  render(dt: number): void;
}

export function createSpaceScene(host: HTMLElement): SpaceScene {
  installMatter();
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#03040a');
  // lo que reflejan los metales; la intensidad baja mantiene el espacio oscuro
  scene.environmentIntensity = 0.12;
  scene.fog = new THREE.FogExp2(0x05060f, 0.0011);
  const camera = new THREE.PerspectiveCamera(50, 1, 1, 6000);
  const rig = new OrbitRig(camera);

  // el cielo se pinta una sola vez en un cubo: calcular su ruido en cada píxel y cada cuadro calentaba el equipo
  const cube = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType });
  const paintSky = (c: typeof SKY, shift = 0) => {
    const nebula = new THREE.ShaderMaterial({
      vertexShader: nebulaVert,
      fragmentShader: nebulaFrag,
      side: THREE.BackSide,
      uniforms: {
        uTime: { value: 0 },
        uBlue: { value: c.uBlue },
        uViolet: { value: c.uViolet },
        uVein: { value: c.uVein },
        uShift: { value: shift },
      },
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), nebula);
    new THREE.CubeCamera(0.1, 100, cube).update(renderer, new THREE.Scene().add(sky));
    sky.geometry.dispose();
    nebula.dispose();
    // el cielo también ilumina: naves y estaciones recogen el color de su nebulosa
    scene.environment?.dispose();
    scene.environment = studio(renderer, cube.texture);
  };
  paintSky(SKY);
  scene.background = cube.texture;

  // sol lejano: luz principal y un halo que el bloom hace brillar
  const sun = new THREE.DirectionalLight(0xfff1d0, 1.8);
  sun.position.set(-300, 400, 200);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0x8fa3ff, 0x1a0b2e, 0.55));
  const sunGlow = new THREE.Mesh(
    new THREE.SphereGeometry(60, 32, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 1.6), fog: false }),
  );
  sunGlow.position.set(-1500, 1100, 900);
  scene.add(sunGlow);

  // con posprocesado el canvas pierde su antialiasing: el render target lleva su propio MSAA
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: renderer.capabilities.isWebGL2 ? 4 : 0,
  });
  target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const mist = new Mist(target.depthTexture);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.35, 1.0);
  // Un solo punto inválido (NaN o infinito) en la escena se extendería con el resplandor a toda la pantalla y la dejaría
  // negra. Aquí se descarta mirando sus bits: comparar o acotar no basta, porque el compilador puede dar por hecho que no existe
  const high = bloom.materialHighPassFilter;
  high.fragmentShader = high.fragmentShader.replace(
    'float v = luminance',
    `uvec3 bits = floatBitsToUint(texel.rgb) & 0x7f800000u;
			if (any(equal(bits, uvec3(0x7f800000u)))) texel = vec4(0.0, 0.0, 0.0, 1.0);
			float v = luminance`,
  );
  high.uniforms = { ...bloom.highPassUniforms, tDiffuse: { value: target.texture } };
  high.needsUpdate = true;
  // el pase quiere sumar su resultado a la imagen; se le da un destino de un píxel y lo suma el acabado, que sale más barato
  const nowhere = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const finish = new THREE.ShaderMaterial({ ...FinishShader, depthTest: false, depthWrite: false }),
    screen = new FullScreenQuad(finish);
  finish.uniforms.tDiffuse.value = target.texture;
  finish.uniforms.tBloom.value = bloom.renderTargetsHorizontal[0].texture;

  finish.uniforms.tMist.value = mist.target.texture;
  finish.uniforms.tDepth.value = target.depthTexture;

  let bloomScale = 1;
  const resize = () => {
    const w = host.clientWidth,
      h = host.clientHeight;
    renderer.setSize(w, h);
    const k = renderer.getPixelRatio();
    target.setSize(Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k)));
    mist.setSize(target.width, target.height);
    bloom.setSize(w * bloomScale, h * bloomScale);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    finish.uniforms.uAspect.value = w / Math.max(1, h);
  };
  resize();
  window.addEventListener('resize', resize);

  let t = 0,
    blur = 0;
  const now = new THREE.Matrix4(),
    before = new THREE.Matrix4();
  return {
    renderer,
    scene,
    camera,
    rig,
    sun,
    mist,
    bloom,
    resize,
    setSky(c) {
      paintSky(
        { uBlue: new THREE.Color(c.blue), uViolet: new THREE.Color(c.violet), uVein: new THREE.Color(c.vein) },
        c.shift,
      );
    },
    setLightBloom(on) {
      bloomScale = on ? 0.5 : 1;
      resize();
    },
    setBlur(k: number) {
      blur = k;
    },
    setWarp(k: number) {
      finish.uniforms.uWarp.value = k;
    },
    render(dt: number) {
      t += dt;
      finish.uniforms.uTime.value = t;
      rig.update(dt);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      // el mismo arrastre a 30 que a 120 cuadros por segundo
      now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      finish.uniforms.uBlur.value = blur * Math.min(1.4, 0.014 / Math.max(0.004, dt));
      finish.uniforms.uBack.value.copy(before).multiply(before.copy(now).invert());
      before.copy(now);
      mist.tick(dt);
      finish.uniforms.uMist.value = mist.on ? 1 : 0;
      finish.uniforms.uPlane.value.set(camera.near, camera.far);
      if (mist.on) mist.render(renderer, camera);
      bloom.render(renderer, nowhere, nowhere, dt, false);
      renderer.setRenderTarget(null);
      screen.render(renderer);
    },
  };
}
