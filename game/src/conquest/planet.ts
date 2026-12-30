// Planetas de Conquista: superficie, nubes, océanos con brillo y ciudades nocturnas calculadas en la GPU,
// más atmósfera y cúpula de escudo. Cada planeta sale de una semilla y de un bioma.
import * as THREE from 'three';

export type World = 'terra' | 'ice' | 'lava' | 'gas' | 'desert' | 'violet' | 'metal';
export const PALETTE: Record<
  World,
  { deep: string; low: string; high: string; peak: string; sea: number; clouds: number; glow: string; bands: number }
> = {
  terra: {
    deep: '#07264f',
    low: '#2f7a3d',
    high: '#8a7a45',
    peak: '#f3f6f7',
    sea: 0.5,
    clouds: 0.8,
    glow: '#ffc873',
    bands: 0,
  },
  ice: {
    deep: '#1d6d9a',
    low: '#4f9fc4',
    high: '#a9d4e8',
    peak: '#e4f3fa',
    sea: 0.45,
    clouds: 0.35,
    glow: '#9fe8ff',
    bands: 0,
  },
  lava: {
    deep: '#ff5a12',
    low: '#241a1d',
    high: '#4a3431',
    peak: '#8d6c5e',
    sea: 0.41,
    clouds: 0.18,
    glow: '#ff7a2a',
    bands: 0,
  },
  gas: {
    deep: '#7a4a22',
    low: '#b5743a',
    high: '#dcae72',
    peak: '#f3dcb4',
    sea: 0,
    clouds: 0,
    glow: '#ffdca0',
    bands: 1,
  },
  desert: {
    deep: '#6d2c18',
    low: '#b8603a',
    high: '#dd9a5d',
    peak: '#f6d9ae',
    sea: 0.3,
    clouds: 0.22,
    glow: '#ffcf8a',
    bands: 0,
  },
  violet: {
    deep: '#2c1768',
    low: '#6b46c9',
    high: '#b592f2',
    peak: '#f2e4ff',
    sea: 0,
    clouds: 0,
    glow: '#e0b8ff',
    bands: 1,
  },
  metal: {
    deep: '#23303d',
    low: '#5a6775',
    high: '#94a1ad',
    peak: '#dfe6ea',
    sea: 0.36,
    clouds: 0.1,
    glow: '#7fe3ff',
    bands: 0,
  },
};
export const WORLDS = Object.keys(PALETTE) as World[];

export const NOISE = /* glsl */ `
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p, int n) { float v = 0.0, a = 0.5, s = 0.0; for (int i = 0; i < 7; i++) { if (i >= n) break; v += a * vn(p); s += a; p = p * 2.03 + 7.1; a *= 0.5; } return v / s; }
`;
// Con FIELD (define del material) cada instancia trae su dueño (aOwn: color y si lo tiene) y sus datos (aInfo: semilla, apagado).
export const VERT = /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec3 vW; uniform float uScale;
#ifdef FIELD
attribute vec4 aOwn; attribute vec2 aInfo; varying vec4 vOwn; varying vec2 vInfo;
#endif
void main() {
  mat4 m = modelMatrix;
#ifdef FIELD
  m = m * instanceMatrix; vOwn = aOwn; vInfo = aInfo;
#endif
  vP = normalize(position); vN = normalize(mat3(m) * normal); vec4 w = m * vec4(position * uScale, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
/** dueño, semilla y detalle: de la instancia si la hay, o de uniformes si es un planeta suelto */
const OWN = /* glsl */ `
#ifdef FIELD
varying vec4 vOwn; varying vec2 vInfo;
#define uOwner vOwn.rgb
#define uOwned vOwn.a
#define uSeed vInfo.x
#define DIM vInfo.y
#define TURN 2.3
// en el Universo los planetas libres casi no llevan halo: así destacan los que tienen dueño
#define HALO mix(0.3, 1.25, vOwn.a)
#define uCity step(0.01, vOwn.a)
#else
uniform vec3 uOwner; uniform float uOwned, uSeed, uCity;
#define DIM 0.0
#define TURN 0.0
#define HALO 1.0
#endif
`;

export const SURFACE = /* glsl */ `
#ifdef DETAIL
uniform float uDamage, uMetro;
// distancia a la calle más cercana y brillo de la manzana, en una retícula de n celdas
vec2 grid(vec3 p, float n) { vec3 q = p * n, e = 0.5 - abs(fract(q) - 0.5); return vec2(min(min(e.x, e.y), e.z), fract(sin(dot(floor(q), vec3(12.9, 78.2, 37.7))) * 43758.5)); }
#endif
uniform vec3 uDeep, uLow, uHigh, uPeak, uGlow, uSun; uniform float uSea, uClouds, uBands, uLava, uTime;
${OWN}
varying vec3 vP; varying vec3 vN; varying vec3 vW;
${NOISE}
vec3 spin(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
#ifdef DETAIL
vec3 w1(vec3 p) { return 0.03 * vec3(vn(p * 7.0), vn(p * 7.0 + 4.0), vn(p * 7.0 + 8.0)); }
#endif
float fine; int OCT;
float land(vec3 p) {
  vec3 q = p * 2.1 + uSeed;
  vec3 w = vec3(vn(q * 1.3), vn(q * 1.3 + 9.2), vn(q * 1.3 + 4.7)) - 0.5;
  float n = fbm(q + w * 1.3, OCT);
  float ridge = 1.0 - abs(2.0 * vn(q * 3.1 + w) - 1.0);
  return n * 0.82 + ridge * ridge * 0.18;
}
void main() {
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
  float turn = uTime * 0.035 + uSeed * TURN; vec3 p = spin(vP, turn);
  // de lejos el detalle fino solo parpadea: se quita según lo que mide un píxel sobre el planeta
  float px = length(fwidth(vP)); fine = smoothstep(0.045, 0.012, px); OCT = px > 0.05 ? 3 : px > 0.02 ? 4 : 6;
  vec3 col; float frost = 0.0, gloss = 0.0, night = 0.0, fire = 0.0;
  if (uBands > 0.5) {
    // gigante gaseoso: corrientes de ancho desigual, bordes rizados, tormenta ovalada y polos oscuros
    float r1 = fract(uSeed * 0.619), r2 = fract(uSeed * 0.377), drift = uTime * 0.012;
    vec3 eye = normalize(vec3(0.6, r1 > 0.5 ? 0.34 : -0.3, 0.7)), d = (p - eye) * vec3(1.0, 1.75, 1.0);
    float r = length(d), near = exp(-r * r * 16.0);
    vec3 q = p; q.y += near * 0.1 * clamp((p.y - eye.y) * 9.0, -1.0, 1.0);
    // remolinos grandes que empujan a los pequeños: los bordes de cada franja se enroscan
    vec3 w = vec3(vn(q * vec3(4.0, 9.0, 4.0) + uSeed), vn(q * vec3(4.0, 9.0, 4.0) + uSeed + 5.2 + drift), vn(q * vec3(9.0, 20.0, 9.0) + uSeed + drift)) - 0.5;
    float curl = fbm(q * vec3(7.0, 15.0, 7.0) + w * 2.6 + uSeed + drift, OCT > 4 ? 4 : 2) - 0.5;
    float y = q.y + w.x * 0.05 + curl * 0.085;
    float wide = vn(vec3(y * mix(5.5, 9.0, r2) + uSeed, uSeed * 1.7, 2.0)), thin = vn(vec3(y * 24.0 + uSeed * 3.0, 4.0, uSeed));
    float b = clamp((wide - 0.5) * 1.75 + (thin - 0.5) * 0.55 + curl * 0.35 + 0.5, 0.0, 1.0);
    col = mix(uDeep, uLow, smoothstep(0.02, 0.36, b)); col = mix(col, uHigh, smoothstep(0.38, 0.68, b)); col = mix(col, uPeak, smoothstep(0.7, 1.0, b) * 0.6);
    // hebras finas a lo largo del viento, solo de cerca
    float silk = fine > 0.0 ? (fbm(vec3(q.x * 5.0, y * 62.0, q.z * 5.0) + w * 3.0 + uSeed, 2) - 0.5) * fine : 0.0;
    col *= 1.0 + silk * 0.7 + curl * 0.45;
    // rosario de óvalos claros en una franja
    float lon = atan(p.z, p.x + 1e-5) * 1.7507 + uSeed, cell = floor(lon), spot = h31(vec3(mod(cell - floor(uSeed), 11.0), 3.0, floor(uSeed)));
    vec2 o = vec2((fract(lon) - 0.5) * 0.52, (q.y + eye.y * 1.25 + (spot - 0.5) * 0.05) * 1.9);
    col = mix(col, uPeak * 0.9, smoothstep(0.075, 0.03, length(o)) * step(0.45, spot) * 0.7);
    // la gran tormenta: collar oscuro, espiral que gira y centro encendido
    float arm = 0.5 + 0.5 * sin(r * 46.0 - atan(d.y, dot(d, normalize(vec3(eye.z, 0.0, -eye.x))) + 1e-5) * 2.0 - uTime * 0.5 + curl * 5.0);
    float storm = smoothstep(0.3, 0.22, r);
    col = mix(col, uDeep, smoothstep(0.4, 0.29, r) * (1.0 - storm) * 0.6);
    col = mix(col, mix(mix(uHigh, uGlow, 0.45), uPeak, arm * 0.65) * (0.72 + 0.28 * arm), storm * 0.9);
    // bruma fría hacia los polos
    col = mix(col, uDeep * 1.25 + vec3(0.01, 0.02, 0.05), smoothstep(0.6, 0.97, abs(p.y) + curl * 0.12) * 0.75);
  } else {
    float h = land(p), e = 0.012;
    vec3 t1 = normalize(cross(p, vec3(0.13, 1.0, 0.21))), t2 = cross(p, t1);
    float sea = smoothstep(uSea - 0.006, uSea + 0.006, h);
    vec2 slope = vec2(land(normalize(p + t1 * e)) - h, land(normalize(p + t2 * e)) - h) / e;
    vec3 g = spin(t1 * slope.x + t2 * slope.y, -turn);
#ifdef DETAIL
    g *= 0.5;
#endif
    N = normalize(N - g * 0.55 * mix(uLava > 0.5 ? 0.4 : 0.0, 1.0, sea));
    float k = (h - uSea) / max(0.001, 1.0 - uSea);
    vec3 ground = mix(uLow, uHigh, smoothstep(0.08, 0.36, k + (vn(p * 22.0) - 0.5) * 0.1));
    ground = mix(ground, uPeak, smoothstep(0.36, 0.52, k + abs(p.y) * 0.12));
    ground *= mix(1.0, 0.82 + 0.36 * vn(p * 34.0 + uSeed), fine);
    // hondonadas y valles reciben menos cielo; las cumbres heladas brillan un poco
    ground *= 0.68 + 0.4 * smoothstep(0.0, 0.3, k) + 0.12 * smoothstep(0.0, 0.03, k);
    frost = smoothstep(0.4, 0.55, k + abs(p.y) * 0.12) * sea;
    vec3 water = mix(uDeep, uDeep * 1.9 + uLow * 0.12, smoothstep(uSea - 0.13, uSea, h));
    col = mix(water, ground, sea);
    gloss = (1.0 - sea) * (1.0 - uLava);
    fire = uLava * (1.0 - sea) * (0.55 + 0.75 * vn(p * 9.0 + uTime * 0.12));
    // ciudades: racimos de luces en tierra firme cuando el planeta tiene dueño
#ifdef DETAIL
    // de cerca se ven los barrios: manzanas grises de día, calles y ventanas encendidas de noche
    float city = smoothstep(0.52, 0.68, fbm(p * 4.6 + uSeed * 2.0, 5) + uMetro * 0.2) * sea * smoothstep(0.62, 0.3, k * (1.0 - uMetro));
    float core = smoothstep(0.35, 0.95, city);
    vec2 a1 = grid(p + w1(p), 13.0), a2 = grid(p, 38.0), a3 = grid(p, 90.0);
    float ave = smoothstep(0.045, 0.012, a1.x), street = smoothstep(0.13, 0.04, a2.x);
    vec3 roof = mix(vec3(0.11, 0.13, 0.17), vec3(0.5, 0.53, 0.56), a2.y * 0.6 + a3.y * 0.4 * fine);
    col = mix(col, mix(roof, vec3(0.05, 0.06, 0.08), max(street, ave) * 0.8), city * (0.55 + 0.35 * core));
    float windows = step(0.42, a3.y) * smoothstep(0.02, 0.2, a3.x) * fine + (1.0 - fine) * 0.35;
    // autopistas que unen las ciudades cruzando el continente
    float way = smoothstep(0.985, 0.998, 1.0 - abs(2.0 * vn(p * 5.0 + uSeed) - 1.0)) * sea * smoothstep(0.5, 0.2, k);
    night = (city * (windows * a2.y * a2.y * 0.3 + street * 0.07 + ave * 0.26) * (0.3 + core) + way * 0.05) * uCity;
#else
    float urban = smoothstep(0.5, 0.72, fbm(p * 5.0 + uSeed * 2.0, 3)) * sea;
    vec3 c = fract(p * 46.0) - 0.5; float lit = step(0.45, h31(floor(p * 46.0)));
    // de lejos cada luz mide menos que un píxel y titilaría: se funden en un resplandor parejo
    night = urban * mix(lit * smoothstep(0.42, 0.08, length(c)), 0.12, smoothstep(0.005, 0.016, px)) * uCity;
#endif
  }
  float cl = 0.0, shade = 0.0;
  if (uClouds > 0.0) {
    vec3 q = spin(vP, uTime * 0.052 + uSeed * TURN);
    vec3 w = vec3(fbm(q * 2.4 + uSeed, 3), fbm(q * 2.4 + 3.3, 3), fbm(q * 2.4 + 8.1, 3));
    cl = smoothstep(0.5, 0.74, fbm(q * 3.0 + w * 1.8 + uSeed * 1.7, 5)) * uClouds;
#ifdef DETAIL
    // la nube proyecta su sombra sobre el suelo, desplazada en contra del sol
    vec3 q2 = spin(normalize(vP + uSun * 0.035), uTime * 0.052 + uSeed * TURN);
    shade = smoothstep(0.5, 0.74, fbm(q2 * 3.0 + w * 1.8 + uSeed * 1.7, 4)) * uClouds;
#endif
  }
#ifdef FIELD
  // tono propio de cada planeta: los de una galaxia se parecen, pero no son copias
  float tone = fract(uSeed * 0.731);
  col = mix(col, col.gbr, tone * 0.3) * (0.82 + 0.4 * fract(uSeed * 1.37));
  col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))) * 0.45, DIM);
#endif
  float ndl = dot(N, uSun), geo = dot(normalize(vN), uSun);
  float day = smoothstep(-0.12, 0.35, geo);
  vec3 lit = col * (max(ndl, 0.0) * 1.55 * day * vec3(1.0, 0.95, 0.86) + vec3(0.05, 0.07, 0.13));
#ifdef DETAIL
  lit *= 1.0 - shade * (1.0 - cl) * 0.5;
#endif
  vec3 H = normalize(uSun + V);
  lit += gloss * day * (pow(max(dot(normalize(vN), H), 0.0), 70.0) * 1.5 + pow(max(dot(normalize(vN), H), 0.0), 9.0) * 0.14) * vec3(1.0, 0.9, 0.75);
  lit += frost * day * pow(max(dot(N, H), 0.0), 24.0) * 0.5;
  // el mar no es un espejo liso: de cerca, el sol se rompe en destellos sobre las olas
  if (gloss > 0.0 && fine > 0.0) { float chop = vn(p * 150.0 + uTime * 0.5) * vn(p * 95.0 - uTime * 0.4); lit += gloss * fine * day * smoothstep(0.42, 0.7, chop) * pow(max(dot(normalize(vN), H), 0.0), 14.0) * vec3(1.4, 1.25, 1.0); }
  // luz de relleno fría por el lado contrario al sol: la cara en sombra no se queda en negro
  lit += col * vec3(0.16, 0.24, 0.46) * max(dot(N, normalize(vec3(-uSun.x, 0.55, -uSun.z))), 0.0) * (1.0 - day * 0.7) * (1.0 - DIM);
  lit = mix(lit, vec3(1.0, 0.98, 0.96) * (max(geo, 0.0) * 1.05 + 0.05), cl * 0.92);
  lit += uGlow * fire * 2.2;
  lit += mix(uGlow, uOwner, 0.35) * night * (1.0 - day * 0.8) * (1.0 - cl) * 5.0;
  float rim = pow(clamp(1.0 - dot(normalize(vN), V), 0.0, 1.0), 3.2);
  lit += mix(vec3(0.3, 0.5, 0.9), uOwner, uOwned) * rim * (0.3 + day * 0.75) * HALO;
#ifdef DUSK
  // sol bajo: el borde que le da la cara se enciende en dorado
  lit += vec3(1.0, 0.62, 0.28) * rim * 1.5 * smoothstep(0.1, 0.9, geo) * (1.0 - uOwned * 0.6) + col * vec3(1.0, 0.86, 0.66) * max(ndl, 0.0) * 0.7;
#endif
#ifdef DETAIL
  float dusk = smoothstep(-0.12, 0.02, geo) * smoothstep(0.16, 0.04, geo);
  // atardecer en la línea de sombra, tormentas en el lado oscuro y auroras cerca de los polos
  lit += vec3(1.0, 0.36, 0.12) * dusk * (0.025 + rim * 0.75 + cl * 0.09);
  float bolt = step(0.994, h31(floor(p * 5.0) + floor(uTime * 6.0)));
  lit += vec3(0.6, 0.75, 1.0) * bolt * cl * (1.0 - day) * 0.9;
  float ring = smoothstep(0.075, 0.0, abs(abs(p.y) - 0.86 - 0.05 * sin(atan(p.z, p.x) * 3.0 + uTime * 0.3)));
  float veil = vn(vec3(atan(p.z, p.x) * 9.0, uTime * 0.35, p.y * 4.0));
  lit += mix(vec3(0.15, 1.0, 0.55), uOwner, uOwned * 0.7) * ring * veil * veil * (1.0 - day) * 1.1;
  // daño: la corteza se oscurece y se abren grietas de magma que laten
  if (uDamage > 0.02) {
    float vein = 1.0 - abs(fbm(p * 4.5 + 11.0, 5) - 0.5) * 2.0;
    float crack = smoothstep(0.97 - uDamage * 0.14, 0.995, vein);
    lit *= 1.0 - uDamage * 0.45;
    lit += vec3(2.6, 0.9, 0.25) * crack * (0.75 + 0.25 * sin(uTime * (3.0 + uDamage * 6.0))) * smoothstep(0.0, 0.25, uDamage);
  }
#endif
  gl_FragColor = vec4(lit * (1.0 - DIM * 0.45), 1.0);
#ifdef PHOTO
  gl_FragColor.rgb = pow(gl_FragColor.rgb / (1.0 + gl_FragColor.rgb * 0.35), vec3(0.4545));
#endif
}`;

export const AIR = /* glsl */ `
uniform vec3 uSun;
${OWN}
varying vec3 vP; varying vec3 vN; varying vec3 vW;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float k = max(-dot(normalize(vN), V), 0.0);
  float a = smoothstep(0.0, 0.62, k); a *= a;
  float day = 0.35 + 0.65 * smoothstep(-0.5, 0.6, dot(normalize(vN), uSun));
  vec3 tone = mix(vec3(0.3, 0.5, 0.95), uOwner, uOwned);
#ifdef DUSK
  float dusk = smoothstep(0.15, 0.95, dot(normalize(vN), uSun)); tone = mix(tone, vec3(1.5, 0.92, 0.42), dusk * 0.75 * (1.0 - uOwned * 0.8)) * (1.0 + dusk * 0.7);
#endif
  gl_FragColor = vec4(tone * a * day * 1.25 * HALO * (1.0 - DIM * 0.6), 1.0);
}`;

const DOME = /* glsl */ `
uniform vec3 uOwner; uniform float uTime, uHit, uOn; varying vec3 vP; varying vec3 vN; varying vec3 vW;
float hex(vec2 p) { p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(fract(p) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float f = pow(clamp(1.0 - abs(dot(normalize(vN), V)), 0.0, 1.0), 2.4);
  vec3 a = abs(vP); vec2 uv = a.y > a.x && a.y > a.z ? vP.xz : a.x > a.z ? vP.zy : vP.xy;
  float line = smoothstep(0.1, 0.0, hex(uv * 6.5));
  float wave = 0.5 + 0.5 * sin(vP.y * 9.0 - uTime * 2.2);
  float v = f * 0.95 + line * (0.1 + 0.2 * wave + uHit * 0.45) + uHit * 0.07;
  gl_FragColor = vec4(mix(uOwner, vec3(1.0), 0.15 + uHit * 0.2) * v * uOn, 1.0);
}`;

export interface PlanetMesh {
  group: THREE.Group;
  setOwner(color: THREE.Color, owned: boolean): void;
  setShield(on: boolean): void;
  hit(): void;
  update(t: number, dt: number): void;
}

export function buildPlanet(world: World, radius: number, seed: number, sun: THREE.Vector3): PlanetMesh {
  const p = PALETTE[world],
    group = new THREE.Group();
  const c = (hex: string) => ({ value: new THREE.Color(hex) });
  const common = {
    uSun: { value: sun },
    uOwner: { value: new THREE.Color('#ffffff') },
    uOwned: { value: 0 },
    uTime: { value: 0 },
    uScale: { value: 1 },
  };
  const surface = new THREE.ShaderMaterial({
    defines: { DUSK: '' },
    vertexShader: VERT,
    fragmentShader: SURFACE,
    uniforms: {
      ...common,
      uDeep: c(p.deep),
      uLow: c(p.low),
      uHigh: c(p.high),
      uPeak: c(p.peak),
      uGlow: c(p.glow),
      uSea: { value: p.sea },
      uClouds: { value: p.clouds },
      uBands: { value: p.bands },
      uLava: { value: world === 'lava' ? 1 : 0 },
      uSeed: { value: (seed % 97) * 1.37 },
      uCity: { value: 0 },
    },
  });
  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const;
  const air = new THREE.ShaderMaterial({
    defines: { DUSK: '' },
    vertexShader: VERT,
    fragmentShader: AIR,
    uniforms: common,
    side: THREE.BackSide,
    ...add,
  });
  const dome = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: DOME,
    uniforms: { ...common, uHit: { value: 0 }, uOn: { value: 0 } },
    ...add,
  });
  const sphere = new THREE.SphereGeometry(1, 72, 48);
  const body = new THREE.Mesh(sphere, surface),
    halo = new THREE.Mesh(sphere, air),
    shell = new THREE.Mesh(sphere, dome);
  body.scale.setScalar(radius);
  halo.scale.setScalar(radius * 1.17);
  shell.scale.setScalar(radius * 1.42);
  shell.visible = false;
  group.add(body, halo, shell);
  const target = { color: new THREE.Color('#ffffff'), owned: 0, shield: 0 };
  return {
    group,
    setOwner(color, owned) {
      target.color.copy(color);
      target.owned = owned ? 0.8 : 0;
    },
    setShield(on) {
      target.shield = on ? 1 : 0;
    },
    hit() {
      dome.uniforms.uHit.value = 1;
    },
    update(t, dt) {
      const k = 1 - Math.exp(-dt * 4);
      common.uTime.value = t;
      common.uOwner.value.lerp(target.color, k);
      common.uOwned.value += (target.owned - common.uOwned.value) * k;
      surface.uniforms.uCity.value += ((target.owned > 0 ? 1 : 0) - surface.uniforms.uCity.value) * k * 0.5;
      dome.uniforms.uOn.value += (target.shield - dome.uniforms.uOn.value) * k;
      dome.uniforms.uHit.value *= Math.exp(-dt * 3);
      shell.visible = dome.uniforms.uOn.value > 0.02;
    },
  };
}
