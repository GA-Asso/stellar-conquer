// Niebla volumétrica: una pasada pequeña recorre el aire entre la cámara y lo que se ve, con bancos de niebla que se
// mueven, rayos de sol cortados por las sombras de la escena y destellos de los disparos que la encienden por dentro.
// Se dibuja a menos de la mitad de resolución y el acabado de `scene.ts` la amplía sin manchar los bordes.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export interface MistLook {
  /** color del aire en sombra y de la luz que lo atraviesa */
  air: THREE.Color;
  light: THREE.Color;
  /** cuánto tapa por unidad de distancia, en lo más espeso */
  density: number;
  /** altura donde es más espesa, cuánto tarda en aclararse y capa que ocupa */
  base: number;
  fall: number;
  bottom: number;
  top: number;
  /** hasta dónde llega y tamaño de los bancos */
  reach: number;
  scale: number;
  /** luz principal: si da sombra, la niebla la dibuja como rayos */
  sun: THREE.DirectionalLight;
  /** sol bajo: tiñe lo lejano al mirar hacia él y saca rayos por detrás de lo que lo tapa. `far`: distancia a la que ya cubre */
  glow?: {
    color: THREE.Color;
    far: number;
    rays: number;
    /** para las cámaras que miran desde arriba: el sol queda fuera del cuadro, así que su luz entra por el borde. Es cuánto lo baña */
    wash?: number;
  };
}

export const FLARES = 10;
interface Flare {
  at: THREE.Vector3;
  color: THREE.Color;
  power: number;
  life: number;
  span: number;
}

/** ruido en tres dimensiones que se repite sin costura; leerlo de una textura cuesta mucho menos que calcularlo */
export function grain(n = 32): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(n ** 3),
    smooth = (t: number) => t * t * (3 - 2 * t);
  const layer = (cells: number, seed: number) => {
    const dots = Float32Array.from({ length: cells ** 3 }, (_, i) => {
      const s = Math.sin((i + 1) * 127.1 + seed) * 43758.5453;
      return s - Math.floor(s);
    });
    const dot = (x: number, y: number, z: number) =>
        dots[(x % cells) + (y % cells) * cells + (z % cells) * cells * cells],
      k = cells / n;
    return (x: number, y: number, z: number) => {
      const X = Math.floor(x * k),
        Y = Math.floor(y * k),
        Z = Math.floor(z * k),
        u = smooth(x * k - X),
        v = smooth(y * k - Y),
        w = smooth(z * k - Z);
      const row = (j: number, l: number) => dot(X, Y + j, Z + l) * (1 - u) + dot(X + 1, Y + j, Z + l) * u;
      return (row(0, 0) * (1 - v) + row(1, 0) * v) * (1 - w) + (row(0, 1) * (1 - v) + row(1, 1) * v) * w;
    };
  };
  const big = layer(4, 1),
    mid = layer(8, 7),
    fine = layer(16, 13);
  for (let z = 0, i = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++, i++)
        out[i] = Math.round((big(x, y, z) * 0.55 + mid(x, y, z) * 0.3 + fine(x, y, z) * 0.15) * 255);
  return out;
}

const FRAG = /* glsl */ `
  uniform sampler2D tDepth; uniform sampler3D tGrain; uniform highp sampler2DShadow tShadow;
  uniform mat4 uBack, uShadowM; uniform vec3 uEye, uSun, uAir, uLight, uDrift; uniform vec4 uLayer; // base, caída, fondo, techo
  uniform vec3 uGlow; uniform vec4 uDisc; uniform vec3 uWarm; // disco: x, y, si se ve, proporción; calor: distancia, rayos y baño desde el borde
  uniform float uDensity, uReach, uScale, uShade; uniform vec4 uFlare[FLARES]; uniform vec3 uFlareC[FLARES]; uniform int uFlares;
  varying vec2 vUv;
  float puff(vec3 p) {
    vec3 q = p / uScale + uDrift;
    float n = texture(tGrain, q).r * 0.68 + texture(tGrain, q * 2.7 - uDrift * 1.6).r * 0.32;
    return smoothstep(0.34, 0.68, n) * exp(-abs(p.y - uLayer.x) / uLayer.y);
  }
  void main() {
    vec4 h = uBack * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0);
    vec3 ray = h.xyz / h.w - uEye; float dist = max(length(ray), 1e-3); ray /= dist;
    vec3 sum = vec3(0.0); float through = 1.0;
    // solo se recorre el trozo del rayo que cruza la capa de niebla
    float dy = abs(ray.y) < 1e-4 ? 1e-4 : ray.y, a = (uLayer.z - uEye.y) / dy, b = (uLayer.w - uEye.y) / dy;
    float t0 = max(0.0, min(a, b)), t1 = min(min(dist, uReach), max(a, b));
    if (uDensity > 0.0 && t1 > t0) {
      float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float c = dot(ray, uSun), phase = 0.3 + 0.35 * c * c + 1.1 * pow(max(c, 0.0), 7.0), was = 0.0;
      for (int i = 0; i < STEPS; i++) {
        // pasos cortos cerca y largos lejos
        float e = float(i + 1) / float(STEPS), s = (float(i) + dither) / float(STEPS); e *= e; s *= s;
        float ds = (e - was) * (t1 - t0); was = e;
        vec3 p = uEye + ray * mix(t0, t1, s);
        float d = puff(p) * uDensity * smoothstep(uReach, uReach * 0.6, t0 + s * (t1 - t0));
        if (d < 1e-6) continue;
        float lit = 1.0;
        if (uShade > 0.5) { vec4 q = uShadowM * vec4(p, 1.0); q.xyz /= q.w; if (all(greaterThan(q.xyz, vec3(0.0))) && all(lessThan(q.xyz, vec3(1.0)))) lit = texture(tShadow, q.xyz); }
        float keep = exp(-d * ds);
        sum += through * (1.0 - keep) * (uAir + uLight * phase * lit); through *= keep;
      }
    }
    if (uWarm.x > 0.0) {
      float c = max(dot(ray, uSun), 0.0), sky = step(0.99999, texture2D(tDepth, vUv).r);
      // bruma dorada: lo lejano se funde con la luz, más cuanto más cerca del sol se mira
      float behind = mix(0.16, 1.0, sky), veil = (1.0 - sky) * (1.0 - exp(-dist / uWarm.x)) * (0.04 + 0.2 * pow(c, 5.0) + 0.3 * pow(c, 32.0));
      sum += through * veil * uGlow; through *= 1.0 - veil * 0.8;
      // rayos: se camina hacia el sol y se cuenta cuánto cielo queda sin tapar
      if (uDisc.z > 0.0) {
        vec2 to = uDisc.xy - vUv; float len = length(to * vec2(uDisc.w, 1.0)), open = 0.0, wide = uWarm.z > 0.0 ? 1.6 : 14.0;
        float jump = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        for (int i = 0; i < 12; i++) {
          vec2 at = vUv + to * (float(i) + jump) / 12.0, off = (at - uDisc.xy) * vec2(uDisc.w, 1.0);
          if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) open += step(0.99999, texture2D(tDepth, at).r) * exp(-dot(off, off) * wide);
        }
        // lo que está al lado de la cámara queda delante de los rayos, no detrás
        if (uWarm.z <= 0.0) sum += uGlow * (open / 12.0) * exp(-len * 3.4) * uWarm.y * uDisc.z * smoothstep(4.0, 60.0, dist);
        // desde el borde: la luz queda detrás de planetas y naves, que la cortan y conservan su contraste
        else {
          open /= 12.0; vec2 k = vec2(uDisc.w, 1.0), mid = normalize((0.5 - uDisc.xy) * k + 1e-5), d = -to * k;
          // haces: el ángulo se mide desde el centro de la imagen, así la costura queda siempre fuera del cuadro
          float turn = atan(mid.x * d.y - mid.y * d.x, dot(mid, d) + 1e-5), beam = smoothstep(0.34, 0.68, texture(tGrain, vec3(turn * 1.1, uDrift.y * 1.5, 0.3)).r * 0.6 + texture(tGrain, vec3(turn * 2.9, 0.7, uDrift.x)).r * 0.4);
          sum += uGlow * uDisc.z * behind * (uWarm.z * (exp(-len * 5.2) + vec3(1.6, 1.35, 1.0) * exp(-len * 13.0)) + uWarm.y * open * open * exp(-len * 1.7) * (0.25 + 1.5 * beam));
        }
      }
    }
    // cada destello ilumina el aire que tiene alrededor: la suma a lo largo del rayo tiene solución exacta y no hay que recorrerla
    vec3 fire = vec3(0.0);
    for (int i = 0; i < FLARES; i++) {
      if (i >= uFlares) break;
      vec3 q = uEye - uFlare[i].xyz; float m = dot(ray, q), s = 1.0 / sqrt(max(dot(q, q) - m * m, 0.0) + 1.5);
      fire += uFlareC[i] * uFlare[i].w * s * s * (atan((dist + m) * s) - atan(m * s));
    }
    // con muchos a la vez hay un tope: el color del bando se tiene que seguir viendo
    sum += fire / (1.0 + 1.3 * max(fire.r, max(fire.g, fire.b)));
    gl_FragColor = vec4(sum, through);
  }`;

/** quita el grano del recorrido promediando 4 × 4 puntos, el tamaño con el que se repite, sin mezclar lo cercano con lo lejano */
const SOFT = /* glsl */ `
  uniform sampler2D tRaw, tDepth; uniform vec2 uPlane; varying vec2 vUv;
  float away(vec2 p) { return uPlane.x * uPlane.y / (uPlane.y - texture2D(tDepth, p).r * (uPlane.y - uPlane.x)); }
  void main() {
    vec2 px = 1.0 / vec2(textureSize(tRaw, 0)); float here = away(vUv), all = 0.0; vec4 sum = vec4(0.0);
    for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
      vec2 p = vUv + vec2(x, y) * px; float w = 1.0 / (1.0 + 30.0 * abs(away(p) - here) / here);
      sum += texture2D(tRaw, p) * w; all += w;
    }
    gl_FragColor = sum / all;
  }`;
const FLAT =
  'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const buffer = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

export class Mist {
  readonly target = buffer();
  private raw = buffer();
  private soft: THREE.ShaderMaterial;
  private softQuad: FullScreenQuad;
  /** quien pide menos movimiento tampoco quiere destellos fuertes */
  private calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private spot = new THREE.Vector3();
  private ahead = new THREE.Vector3();
  private look: MistLook | null = null;
  private flares: Flare[] = [];
  private next = 0;
  private t = 0;
  private mat: THREE.ShaderMaterial;
  private quad: FullScreenQuad;

  constructor(depth: THREE.Texture) {
    // en el teléfono, menos pasos
    const small = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
    const vol = new THREE.Data3DTexture(grain(), 32, 32, 32);
    vol.format = THREE.RedFormat;
    vol.minFilter = vol.magFilter = THREE.LinearFilter;
    vol.wrapS = vol.wrapT = vol.wrapR = THREE.RepeatWrapping;
    vol.unpackAlignment = 1;
    vol.needsUpdate = true;
    this.mat = new THREE.ShaderMaterial({
      defines: { FLARES, STEPS: small ? 9 : 14 },
      depthTest: false,
      depthWrite: false,
      fragmentShader: FRAG,
      vertexShader: FLAT,
      uniforms: {
        tDepth: { value: depth },
        tGrain: { value: vol },
        tShadow: { value: null },
        uBack: { value: new THREE.Matrix4() },
        uShadowM: { value: new THREE.Matrix4() },
        uEye: { value: new THREE.Vector3() },
        uSun: { value: new THREE.Vector3(0, 1, 0) },
        uAir: { value: new THREE.Color() },
        uLight: { value: new THREE.Color() },
        uDrift: { value: new THREE.Vector3() },
        uLayer: { value: new THREE.Vector4(0, 1, 0, 0) },
        uDensity: { value: 0 },
        uReach: { value: 1 },
        uScale: { value: 1 },
        uShade: { value: 0 },
        uFlare: { value: Array.from({ length: FLARES }, () => new THREE.Vector4()) },
        uFlareC: { value: Array.from({ length: FLARES }, () => new THREE.Color()) },
        uFlares: { value: 0 },
        uGlow: { value: new THREE.Color() },
        uDisc: { value: new THREE.Vector4() },
        uWarm: { value: new THREE.Vector3() },
      },
    });
    this.quad = new FullScreenQuad(this.mat);
    this.soft = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader: FLAT,
      fragmentShader: SOFT,
      uniforms: {
        tRaw: { value: this.raw.texture },
        tDepth: { value: depth },
        uPlane: { value: new THREE.Vector2(1, 6000) },
      },
    });
    this.softQuad = new FullScreenQuad(this.soft);
  }

  /** cambia de ambiente; `null` la quita. Los destellos no dependen de que haya niebla */
  set<T extends MistLook | null>(look: T): T {
    this.look = look;
    this.flares.length = 0;
    this.next = 0;
    const u = this.mat.uniforms;
    u.uDensity.value = this.tired ? 0 : (look?.density ?? 0);
    u.uWarm.value.set(this.tired ? 0 : (look?.glow?.far ?? 0), look?.glow?.rays ?? 0, look?.glow?.wash ?? 0);
    if (look?.glow) u.uGlow.value.copy(look.glow.color);
    if (!look) return look;
    u.uAir.value.copy(look.air);
    u.uLight.value.copy(look.light);
    u.uLayer.value.set(look.base, look.fall, look.bottom, look.top);
    u.uReach.value = look.reach;
    u.uScale.value = look.scale;
    return look;
  }
  get current() {
    return this.look;
  }
  /** lleva la capa de niebla a otra altura, sin cambiar de ambiente */
  lift(y: number) {
    const l = this.look;
    if (l) this.mat.uniforms.uLayer.value.set(l.base + y, l.fall, l.bottom + y, l.top + y);
  }
  /** la quita solo si sigue siendo la suya: la pantalla siguiente puede haber puesto ya otra */
  drop(look: MistLook) {
    if (this.look === look) this.set(null);
  }
  /** equipo justo: si los cuadros van lentos durante varios segundos, la niebla se quita hasta recargar; los destellos se quedan */
  private pace = 0.016;
  private late = 0;
  private tired = false;
  get on() {
    return (this.look !== null && !this.tired) || this.flares.length > 0;
  }

  /** enciende el aire en un punto. `at` se guarda tal cual: si se mueve, la luz va con él */
  flash(at: THREE.Vector3, color: THREE.Color, power: number, span: number) {
    if (this.calm) power *= 0.35;
    const f: Flare = { at, color: color.clone(), power, life: span, span };
    if (this.flares.length < FLARES) this.flares.push(f);
    else {
      this.flares[this.next % FLARES] = f;
      this.next++;
    }
  }
  get lit() {
    return this.flares.length;
  }

  tick(dt: number) {
    this.t += dt;
    // un tirón suelto (cargar algo, volver a la pestaña) no cuenta
    if (dt > 0 && dt < 0.25 && this.look && !this.tired) {
      this.pace += (dt - this.pace) * 0.05;
      this.late = this.pace > 0.028 ? this.late + dt : 0;
      if (this.late > 4) {
        this.tired = true;
        this.mat.uniforms.uDensity.value = 0;
        this.mat.uniforms.uWarm.value.set(0, 0, 0);
      }
    }
    for (const f of this.flares) f.life -= dt;
    this.flares = this.flares.filter(f => f.life > 0);
  }

  setSize(w: number, h: number) {
    for (const t of [this.raw, this.target])
      t.setSize(Math.max(1, Math.round(w * 0.4)), Math.max(1, Math.round(h * 0.4)));
  }

  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    const u = this.mat.uniforms,
      sun = this.look?.sun,
      map = sun?.castShadow ? (sun.shadow.map?.depthTexture ?? null) : null;
    u.uBack.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    u.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    u.uDrift.value.set(this.t * 0.011, this.t * 0.004, this.t * 0.007);
    if (sun) {
      u.uSun.value.copy(sun.position).sub(sun.target.position).normalize();
      u.uShadowM.value.copy(sun.shadow.matrix);
    }
    if (u.uWarm.value.x > 0) {
      // dónde cae el sol en la pantalla; al salir por un lado los rayos se apagan poco a poco
      const p = this.spot
          .copy(u.uSun.value as THREE.Vector3)
          .multiplyScalar(1000)
          .add(u.uEye.value as THREE.Vector3)
          .project(camera),
        front = camera.getWorldDirection(this.ahead).dot(u.uSun.value as THREE.Vector3);
      u.uDisc.value.set(
        p.x * 0.5 + 0.5,
        p.y * 0.5 + 0.5,
        front > 0.05 ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(p.x), Math.abs(p.y)), 0.9, 1.5) : 0,
        camera.aspect,
      );
      const wash = this.look?.glow?.wash;
      if (wash && !(front > 0.05 && Math.max(Math.abs(p.x), Math.abs(p.y)) < 1)) {
        // fuera del cuadro: se pone en el borde por el que entraría, según el giro de la cámara
        const e = camera.matrixWorld.elements,
          s = u.uSun.value as THREE.Vector3;
        const x = (s.x * e[0] + s.y * e[1] + s.z * e[2]) / camera.aspect,
          y = s.x * e[4] + s.y * e[5] + s.z * e[6],
          m = Math.max(Math.abs(x), Math.abs(y), 1e-4);
        u.uDisc.value.set((x / m) * 0.5 + 0.5, (y / m) * 0.5 + 0.5, 1, camera.aspect);
      }
      // en una pantalla estrecha todo queda cerca del borde: con la misma fuerza la inundaría
      if (wash) (u.uDisc.value as THREE.Vector4).z = THREE.MathUtils.clamp(camera.aspect * 0.85, 0.36, 1);
    }
    u.tShadow.value = map;
    u.uShade.value = map ? 1 : 0;
    this.flares.forEach((f, i) => {
      const k = f.life / f.span;
      u.uFlare.value[i].set(f.at.x, f.at.y, f.at.z, f.power * k * k);
      u.uFlareC.value[i].copy(f.color);
    });
    u.uFlares.value = this.flares.length;
    this.soft.uniforms.uPlane.value.set(camera.near, camera.far);
    renderer.setRenderTarget(this.raw);
    this.quad.render(renderer);
    renderer.setRenderTarget(this.target);
    this.softQuad.render(renderer);
  }
}
