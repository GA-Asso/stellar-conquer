// El paisaje de un mundo: suelo, cielo, plantas y agua. Está pensado para gastar poco: el cielo se pinta una sola vez, las
// plantas van en una llamada de dibujo por clase y el relieve fino lo pone el sombreador, no la malla.
import * as THREE from 'three';
import type { MistLook } from '../render/mist';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE } from '../conquest/planet';
import { dice, EDGE, HALF, type Ground, PAD } from './ground';
import { buildWater, CAUSTIC, type Relief } from './water';
import type { Land, Prop } from './worlds';

/** sol bajo y casi de frente al salir de la nave: alarga las sombras, recorta los contornos y deja su camino en el agua */
export const SUN = new THREE.Vector3(-0.36, 0.27, -0.9).normalize();
/** la luz del sol bajo tira a dorado, sin perder el tono de cada mundo */
const golden = (land: Land) =>
  new THREE.Color(land.sky.sun).lerp(new THREE.Color(land.sky.cold ? '#8fb4ff' : '#ffae5c'), 0.45);
const SEGMENTS = 176;

/** ruido barato en el plano, para el grano del suelo y las olas */
const GRAIN = `float gh(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`;

/** un color claro bajo este sol pasaría del blanco y el resplandor borraría la escena: se limita su brillo */
function matte(hex: string, top = 0.3): THREE.Color {
  const c = new THREE.Color(hex),
    l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  return c.multiplyScalar(Math.min(1, top / Math.max(l, 0.01)));
}

/** altura del suelo y sitio para la hierba, en una textura que leen el agua y la hierba; un punto por vértice del suelo */
function reliefMap(
  land: Land,
  ground: Ground,
  pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  n: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
): Relief {
  const W = SEGMENTS + 1,
    data = new Uint16Array(W * W * 4),
    half = THREE.DataUtils.toHalfFloat,
    dry = (land.sea ?? -Infinity) + 0.5;
  for (let i = 0; i < W * W; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i),
      far = Math.hypot(x, z) > EDGE + 30;
    data[i * 4] = half(y);
    data[i * 4 + 1] = half(far || y < dry || n.getY(i) < 0.8 || ground.busy(x, z) ? 0 : 1);
  }
  const map = new THREE.DataTexture(data, W, W, THREE.RGBAFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return { map, uv: `(@ / ${(HALF * 2).toFixed(1)} + 0.5) * ${(SEGMENTS / W).toFixed(6)} + ${(0.5 / W).toFixed(6)}` };
}

/** cuánto cielo ve cada punto del suelo: las hondonadas y el pie de las paredes quedan más oscuros */
function skyView(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array {
  const W = SEGMENTS + 1,
    step = (HALF * 2) / SEGMENTS,
    out = new Float32Array(W * W),
    y = (i: number, j: number) => pos.getY(THREE.MathUtils.clamp(j, 0, W - 1) * W + THREE.MathUtils.clamp(i, 0, W - 1));
  for (let j = 0; j < W; j++)
    for (let i = 0; i < W; i++) {
      const h = y(i, j);
      let shut = 0;
      for (const [a, b] of [
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1],
        [-1, 0],
        [-1, -1],
        [0, -1],
        [1, -1],
      ]) {
        let top = 0;
        for (const d of [1, 2, 4]) top = Math.max(top, (y(i + a * d, j + b * d) - h) / (d * step * Math.hypot(a, b)));
        shut += top / Math.hypot(1, top);
      }
      out[j * W + i] = 1 - shut / 8;
    }
  return out;
}

function soil(land: Land, ground: Ground, time: { value: number }): { mesh: THREE.Mesh; relief: Relief } {
  const geo = new THREE.PlaneGeometry(HALF * 2, HALF * 2, SEGMENTS, SEGMENTS).rotateX(-Math.PI / 2),
    pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, ground.height(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const [low, mid, high, side] = land.ground.map(c => matte(c)),
    c = new THREE.Color(),
    color = new Float32Array(pos.count * 3),
    n = geo.attributes.normal;
  const base = land.sea ?? -land.amp * 0.3,
    span = land.amp * 0.55 + land.ridge * 0.5,
    ss = THREE.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    const k = (pos.getY(i) - base) / span;
    c.copy(low)
      .lerp(mid, ss(k, 0.05, 0.45))
      .lerp(high, ss(k, 0.6, 1.25))
      .lerp(side, 1 - ss(n.getY(i), 0.62, 0.86));
    c.toArray(color, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.setAttribute('aSky', new THREE.BufferAttribute(skyView(pos), 1));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const sea = land.sea ?? -1e3,
    water = land.liquid && land.liquid.glow < 0.4 ? 1 : 0;
  const soft = (land.soft ?? 1).toFixed(2);
  mat.defines!.PLAIN = '';
  mat.defines!.NO_RIM = '';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: time, uSunC: { value: new THREE.Color(land.sky.sun) }, uRock: { value: side } });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vGround; varying vec3 vUpN; attribute float aSky; varying float vSky;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position; vUpN = normal; vSky = aSky;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vGround, vUpN; varying float vSky; uniform float uTime; uniform vec3 uSunC, uRock;\n${GRAIN}\n${water ? CAUSTIC : ''}\nfloat wet, stone, close;
        // relieve de cerca: terrones, piedrecitas sueltas y grano; en la roca, vetas inclinadas
        float bump(vec2 p, float y) { float clod = gn(p * 1.7) * 0.5 + gn(p * 4.3 + 5.0) * 0.26, pebble = smoothstep(0.7, 0.86, gn(p * 5.3 + 31.0)) * 0.2, grit = gn(p * 17.0) * 0.1;
          float vein = gn(vec2(y * 3.4 + gn(p * 0.8) * 2.0, (p.x + p.y) * 0.35)) * 0.8 + gn(vec2(y * 9.0, p.x - p.y)) * 0.25;
          return mix(clod + pebble + grit, vein + grit, stone); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 gp = vGround.xz; close = smoothstep(95.0, 8.0, vViewPosition.z);
        float g1 = gn(gp * 0.13), g2 = gn(gp * 0.9 + 7.0), g3 = gn(gp * 7.0), steep = 1.0 - normalize(vUpN).y;
        // la roca asoma en las cuestas, con el borde roto por el ruido
        stone = smoothstep(0.16, 0.3, steep + (g2 - 0.5) * 0.14 + (g3 - 0.5) * 0.05);
        diffuseColor.rgb = mix(diffuseColor.rgb, uRock * (0.75 + 0.5 * gn(vec2(vGround.y * 1.9 + g2 * 1.4, g1 * 3.0))), stone * 0.75);
        diffuseColor.rgb *= 0.62 + 0.42 * g1 + 0.24 * g2 + 0.18 * g3 * close * ${soft};
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.22, 1.06, 0.78), smoothstep(0.5, 0.8, gn(gp * 0.05 + 40.0)) * (1.0 - stone) * 0.7);
        float peb = smoothstep(0.7, 0.86, gn(gp * 5.3 + 31.0)) * close * (1.0 - stone); diffuseColor.rgb = mix(diffuseColor.rgb, uRock * 1.15, peb * 0.4 * ${soft});
        // cerca del agua la tierra está mojada: más oscura y brillante
        wet = smoothstep(${(sea + 1).toFixed(2)}, ${(sea + 0.1).toFixed(2)}, vGround.y + (g2 - 0.5) * 0.5); diffuseColor.rgb *= 1.0 - wet * 0.42;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.98 - 0.2 * g3 * stone, 0.3 + 0.25 * g3, wet * 0.85);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (close > 0.0) { vec2 e = vec2(0.045, 0.0); float h0 = bump(gp, vGround.y);
          vec2 slope = vec2(bump(gp + e, vGround.y) - h0, bump(gp + e.yx, vGround.y) - h0) / e.x;
          normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz * mix(0.2 * ${soft}, 0.42 * ${soft}, stone) * close * (1.0 - wet * 0.6)); }`,
      )
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        { float ao = clamp(vSky * vSky * (0.82 + 0.3 * mix(1.0, gn(gp * 1.7) + 0.4, close)), 0.0, 1.0); reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1.0, ao, 0.45); }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `${
          water
            ? `
        // cáusticas: en el fondo y, más tenues, en lo que asoma junto a la orilla
        { float under = ${sea.toFixed(3)} - vGround.y, lit = under > 0.0 ? smoothstep(0.0, 0.35, under) * smoothstep(5.0, 0.8, under) : smoothstep(-1.4, 0.0, under) * 0.22;
          if (lit > 0.0 && vViewPosition.z < 90.0) outgoingLight += uSunC * (diffuseColor.rgb + 0.06) * caustic(gp, uTime * 0.55) * lit * 2.4 * smoothstep(90.0, 45.0, vViewPosition.z); }`
            : ''
        }
        #include <opaque_fragment>`,
      );
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return { mesh, relief: reliefMap(land, ground, pos, n) };
}

/** alfombra de hierba: solo existe alrededor de quien mira. Cada mata elige su sitio en una casilla que se repite, y la
 *  tarjeta gráfica la posa sobre el suelo: moverse no cuesta nada */
function meadow(land: Land, relief: Relief, time: { value: number }, at: { value: THREE.Vector3 }): THREE.Mesh | null {
  const tuft = land.props.find(x => x.kind === 'tuft');
  if (!tuft) return null;
  const N = 11000,
    SPAN = 58,
    r = dice(land.seed * 211),
    geo = new THREE.InstancedBufferGeometry(),
    v: number[] = [],
    up: number[] = [],
    seed = new Float32Array(N * 4);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + 0.4,
      w = 0.035,
      x = Math.sin(a) * 0.1,
      z = Math.cos(a) * 0.1,
      dx = Math.cos(a) * w,
      dz = -Math.sin(a) * w,
      h = 0.75 + i * 0.12,
      lean = 0.22 + i * 0.05;
    // dos tramos por hoja: se dobla en lugar de inclinarse como un palo
    const p = [
      [x - dx, 0, z - dz],
      [x + dx, 0, z + dz],
      [x + dx * 0.7 + Math.sin(a) * lean * 0.3, h * 0.55, z + dz * 0.7 + Math.cos(a) * lean * 0.3],
      [x - dx * 0.7 + Math.sin(a) * lean * 0.3, h * 0.55, z - dz * 0.7 + Math.cos(a) * lean * 0.3],
      [x + Math.sin(a) * lean, h, z + Math.cos(a) * lean],
    ];
    for (const k of [0, 1, 2, 0, 2, 3, 3, 2, 4]) {
      v.push(...p[k]);
      up.push(0, 1, 0);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3));
  for (let i = 0; i < N; i++) seed.set([r(), r(), r(), r()], i * 4);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = N;
  const mat = new THREE.MeshStandardMaterial({ color: matte(tuft.color, 0.3), roughness: 0.8, side: THREE.DoubleSide });
  mat.defines!.PLAIN = '';
  mat.defines!.NO_RIM = '';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, {
      uTime: time,
      uAt: at,
      tRelief: { value: relief.map },
      uDirt: { value: matte(land.ground[1], 0.3) },
    });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute vec4 aSeed; uniform float uTime; uniform vec3 uAt; uniform sampler2D tRelief; varying vec2 vBlade;\n${GRAIN}`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec2 home = uAt.xz + mod(aSeed.xy * ${SPAN.toFixed(1)} - uAt.xz, ${SPAN.toFixed(1)}) - ${(SPAN / 2).toFixed(1)};
        vec4 land = texture2D(tRelief, ${relief.uv.replaceAll('@', 'home')});
        float patchy = smoothstep(0.34, 0.6, gn(home * 0.11) * 0.7 + aSeed.z * 0.35), edge = smoothstep(${(SPAN / 2).toFixed(1)}, ${(SPAN / 2 - 9).toFixed(1)}, length(home - uAt.xz));
        float size = step(0.98, land.g) * patchy * edge * (0.45 + 0.75 * aSeed.w * aSeed.w + 0.35 * gn(home * 0.4));
        float ang = aSeed.z * 6.28318; vec3 transformed = position * size; transformed.xz = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * transformed.xz;
        float gust = sin(uTime * 1.6 + home.x * 0.22 + home.y * 0.13) * 0.5 + sin(uTime * 3.1 + home.x * 0.7) * 0.2; transformed.xz += vec2(0.9, 0.4) * gust * position.y * position.y * size * 0.22;
        // se aparta de los pies
        vec2 away = home - uAt.xz; float press = smoothstep(1.5, 0.2, length(away)) * smoothstep(1.6, 0.4, uAt.y - land.r); transformed.xz += normalize(away + 1e-4) * press * position.y * 0.5; transformed.y *= 1.0 - press * 0.6;
        transformed += vec3(home.x, land.r - 0.03, home.y); vBlade = vec2(position.y, aSeed.w);`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBlade; uniform vec3 uDirt;')
      // el pie, en sombra y del color de la tierra; la punta, más clara
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = mix(uDirt * 0.42, mix(diffuseColor.rgb, uDirt * 1.25, vBlade.y * 0.5) * (0.85 + 0.55 * vBlade.x), smoothstep(0.0, 0.55, vBlade.x));',
      )
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);',
      );
  };
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.receiveShadow = true;
  return m;
}

/** el cielo entero, con su luna y sus nubes, en un cubo que se calcula una vez */
function paintSky(renderer: THREE.WebGLRenderer, land: Land): THREE.WebGLCubeRenderTarget {
  const cube = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType }),
    c = (hex: string) => ({ value: new THREE.Color(hex) }),
    r = dice(land.seed);
  const moon = new THREE.Vector3(0.5 + r() * 0.5, 0.42 + r() * 0.2, -0.9).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: c(land.sky.top),
      uLow: c(land.sky.low),
      uSunC: c(land.sky.sun),
      uGold: { value: golden(land).lerp(new THREE.Color(land.sky.cold ? '#5f93ff' : '#ff8f3d'), 0.5) },
      uMoonC: c(land.sky.moon),
      uSun: { value: SUN },
      uMoon: { value: moon },
      uClouds: { value: land.sky.clouds },
      uSeed: { value: land.seed },
    },
    vertexShader:
      'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop, uLow, uSunC, uGold, uMoonC, uSun, uMoon; uniform float uClouds, uSeed; ${NOISE}
      void main() { vec3 d = normalize(vD); float up = max(d.y, 0.0), s = max(dot(d, uSun), 0.0);
        vec3 col = mix(uLow, uTop, pow(smoothstep(0.0, 0.75, up), 0.62)) * 0.62;
        // el horizonte se enciende alrededor del sol
        col = mix(col, uGold * 1.05, (0.05 + 0.75 * pow(s, 5.0)) * exp(-up * 3.4) * smoothstep(0.0, 0.9, dot(d, uSun)));
        // un mundo vecino, enorme, medio hundido en el aire
        vec3 a = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0))), b = cross(a, uMoon); vec2 q = vec2(dot(d, a), dot(d, b)) / 0.27; float m = dot(q, q);
        if (m < 1.0 && dot(d, uMoon) > 0.0) { vec3 n = a * q.x + b * q.y - uMoon * sqrt(1.0 - m); float lit = smoothstep(-0.15, 0.9, dot(n, normalize(uSun + vec3(0.0, 0.3, 0.0))));
          float band = fbm(vec3(q.x * 1.2, q.y * 6.0, uSeed) + fbm(vec3(q * 3.0, uSeed), 3), 5); vec3 body = mix(uMoonC * 0.45, mix(uMoonC, vec3(1.0), 0.45), smoothstep(0.3, 0.7, band)) * (0.12 + lit);
          col = mix(col, body, smoothstep(1.0, 0.97, m) * (0.45 + 0.4 * smoothstep(0.05, 0.6, up))); }
        // aro inclinado del vecino
        vec2 w = vec2(q.x * 0.94 + q.y * 0.34, (q.y * 0.94 - q.x * 0.34) * 4.6); float rr = length(w);
        if (dot(d, uMoon) > 0.0 && !(m < 1.0 && w.y > 0.0)) col += uMoonC * smoothstep(1.35, 1.42, rr) * smoothstep(2.05, 1.95, rr) * (0.18 + 0.22 * vn(vec3(rr * 22.0, 1.0, 1.0)));
        col += uSunC * (pow(s, 900.0) * 3.0 + pow(s, 60.0) * 0.3) + uGold * pow(s, 7.0) * 0.16;
        vec2 p = d.xz / (up + 0.16); float cl = fbm(vec3(p * 1.1, uSeed) + fbm(vec3(p * 2.0, uSeed + 4.0), 3) * 0.8, 6);
        cl = smoothstep(0.78, 1.12, cl + 0.2 + uClouds * 0.12) * smoothstep(0.02, 0.22, up);
        // las nubes, por debajo doradas y con el borde encendido cerca del sol
        col = mix(col, mix(mix(uLow, vec3(1.0), 0.35), uGold * 1.25, 0.12 + 0.7 * pow(s, 3.0)) * (0.62 + 0.5 * s), cl * 0.8);
        col += uGold * pow(s, 10.0) * cl * (1.0 - cl) * 1.6;
        gl_FragColor = vec4(d.y < 0.0 ? uLow * 0.62 : col, 1.0); }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
  new THREE.CubeCamera(0.1, 100, cube).update(renderer, new THREE.Scene().add(dome));
  dome.geometry.dispose();
  mat.dispose();
  return cube;
}

/** pinta una pieza de un tono: así toda la planta es una sola malla */
function tone(g: THREE.BufferGeometry, from: number, to = from): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g,
    p = out.attributes.position,
    c = new Float32Array(p.count * 3);
  out.computeBoundingBox();
  const { min, max } = out.boundingBox!;
  for (let i = 0; i < p.count; i++)
    c.fill(from + (to - from) * ((p.getY(i) - min.y) / (max.y - min.y || 1)), i * 3, i * 3 + 3);
  out.deleteAttribute('uv');
  out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  out.computeVertexNormals();
  return out;
}
/** cada planta o piedra mide más o menos 1 y se apoya en y = 0 */
function shape(kind: Prop): THREE.BufferGeometry {
  const r = dice(kind.length * 7 + kind.charCodeAt(0)),
    parts: THREE.BufferGeometry[] = [],
    cone = (a: number, b: number, h: number, seg: number) => new THREE.CylinderGeometry(a, b, h, seg);
  if (kind === 'rock') {
    const g = new THREE.IcosahedronGeometry(0.6, 1),
      p = g.attributes.position,
      v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 0.78 + 0.35 * Math.abs(Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 6 - v.x * 3));
      p.setXYZ(i, v.x * k * 1.15, v.y * k * 0.85 + 0.25, v.z * k);
    }
    parts.push(tone(g, 0.6, 1.15));
  } else if (kind === 'crystal')
    for (let i = 0; i < 6; i++) {
      const h = i ? 0.35 + r() * 0.5 : 1.25,
        w = h * 0.16,
        a = i * 1.26,
        lean = i ? 0.35 + r() * 0.4 : 0.06;
      for (const g of [
        cone(w, w * 0.6, h * 0.75, 6).translate(0, h * 0.375, 0),
        cone(0, w, h * 0.3, 6).translate(0, h * 0.9, 0),
      ])
        parts.push(
          tone(g, 0.5, 1.2)
            .rotateZ(-lean)
            .rotateY(a)
            .translate(Math.cos(a) * 0.12, -0.05, -Math.sin(a) * 0.12),
        );
    }
  else if (kind === 'bulb') {
    // árbol de copas redondas
    parts.push(tone(cone(0.035, 0.09, 0.8, 6).translate(0, 0.4, 0), 0.22, 0.35));
    for (const [x, y, z, s] of [
      [0, 0.92, 0, 0.36],
      [0.27, 0.72, 0.08, 0.23],
      [-0.22, 0.76, -0.15, 0.25],
      [-0.03, 0.68, 0.27, 0.2],
    ])
      parts.push(tone(new THREE.IcosahedronGeometry(s, 1).scale(1, 0.78, 1).translate(x, y, z), 0.45, 1.15));
  } else if (kind === 'pine') {
    parts.push(tone(cone(0.03, 0.06, 0.4, 5).translate(0, 0.2, 0), 0.25));
    for (let i = 0; i < 4; i++)
      parts.push(
        tone(
          cone(0.02, 0.3 - i * 0.062, 0.36, 7)
            .rotateY(i)
            .translate(0, 0.38 + i * 0.21, 0),
          0.4,
          1.1,
        ),
      );
  } else if (kind === 'basalt')
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        d = Math.sqrt(i) * 0.15,
        h = (1.15 - d * 1.5) * (0.65 + r() * 0.5);
      parts.push(tone(cone(0.13, 0.14, h, 6).translate(Math.cos(a) * d, h / 2 - 0.08, Math.sin(a) * d), 0.45, 1.1));
    }
  else if (kind === 'tuft')
    for (let i = 0; i < 6; i++) {
      // mata de hierba: una hoja, un triángulo
      const a = i * 1.05 + r(),
        h = 0.5 + r() * 0.6,
        blade = new THREE.BufferGeometry();
      blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.06, 0, 0, 0.06, 0, 0, 0, h, 0], 3));
      blade.computeVertexNormals();
      parts.push(
        tone(blade, 0.4, 1.35)
          .rotateX(0.2 + r() * 0.4)
          .rotateY(a)
          .translate(Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1),
      );
    }
  else if (kind === 'flask') {
    // frasco silvestre: vidrio de color y corcho
    parts.push(
      tone(
        new THREE.LatheGeometry(
          [
            [0, 0],
            [0.34, 0.02],
            [0.4, 0.14],
            [0.36, 0.4],
            [0.15, 0.62],
            [0.13, 0.85],
            [0.19, 0.87],
            [0.19, 0.92],
            [0, 0.92],
          ].map(([a, b]) => new THREE.Vector2(a, b)),
          12,
        ),
        0.5,
        1.25,
      ),
      tone(cone(0.14, 0.11, 0.16, 8).translate(0, 0.98, 0), 0.3),
    );
  } else
    for (let i = 0; i < 7; i++) {
      // coral: brazos con la punta hinchada
      const a = i * 0.9,
        h = 0.45 + r() * 0.5,
        lean = 0.15 + r() * 0.5;
      parts.push(
        tone(cone(0.045, 0.07, h, 6).translate(0, h / 2, 0), 0.4, 0.9)
          .rotateZ(-lean)
          .rotateY(a),
        tone(new THREE.IcosahedronGeometry(0.1, 1).translate(0, h, 0), 0.95, 1.3)
          .rotateZ(-lean)
          .rotateY(a),
      );
    }
  return mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)))!;
}

function plant(land: Land, ground: Ground, group: THREE.Group) {
  const r = dice(land.seed * 97),
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    p = new THREE.Vector3(),
    s = new THREE.Vector3(),
    c = new THREE.Color();
  for (const x of land.props) {
    const color = matte(x.color, 0.4),
      hard = x.kind === 'crystal' || x.kind === 'flask',
      grass = x.kind === 'tuft';
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      side: grass ? THREE.DoubleSide : THREE.FrontSide,
      roughness: hard ? 0.2 : 0.85,
      metalness: hard ? 0.15 : 0,
      emissive: color,
      emissiveIntensity: x.glow ?? 0,
    });
    const mesh = new THREE.InstancedMesh(shape(x.kind), mat, x.n);
    let n = 0;
    for (let tries = 0; n < x.n && tries < x.n * 12; tries++) {
      // en grupos: queda más natural que repartidas por igual
      const a = r() * Math.PI * 2,
        d = Math.sqrt(r()) * (EDGE + 22),
        cx = Math.cos(a) * d,
        cz = Math.sin(a) * d;
      for (let k = 1 + Math.floor(r() * (grass ? 14 : 4)); k > 0 && n < x.n; k--) {
        const px = cx + (r() - 0.5) * 16,
          pz = cz + (r() - 0.5) * 16,
          y = ground.height(px, pz);
        // la película se rueda alrededor de la pista: ahí solo crece hierba
        if (
          ground.busy(px, pz) ||
          (!grass && Math.hypot(px - PAD.x, pz - PAD.z + 10) < 36) ||
          y < (land.sea ?? -Infinity) + (x.kind === 'coral' ? -0.6 : 0.4) ||
          Math.abs(ground.height(px + 1.5, pz) - y) > 2
        )
          continue;
        const size = x.size * (0.55 + r() ** 2 * 1.1);
        mesh.setMatrixAt(
          n,
          m.compose(
            p.set(px, y - 0.08 * size, pz),
            q.setFromEuler(e.set((r() - 0.5) * 0.2, r() * 7, (r() - 0.5) * 0.2)),
            s.setScalar(size),
          ),
        );
        mesh.setColorAt(n++, c.copy(color).offsetHSL((r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.1));
      }
    }
    mesh.count = n;
    mesh.receiveShadow = true;
    mesh.castShadow = !grass;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
}

/** motas de luz que flotan alrededor de quien mira */
function motes(color: string, height: number): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const n = 90,
    pos = new Float32Array(n * 3).map(() => Math.random()),
    geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uT: { value: 0 },
        uAt: { value: new THREE.Vector3() },
        uC: { value: new THREE.Color(color) },
        uS: { value: height },
      },
      vertexShader: `uniform float uT, uS; uniform vec3 uAt; varying float vA; void main() { vec3 b = vec3(70.0, 22.0, 70.0), q = position * b + vec3(sin(uT * 0.3 + position.x * 60.0) * 2.0, uT * 0.35, cos(uT * 0.25 + position.z * 50.0) * 2.0);
      vec3 p = uAt + mod(q - uAt, b) - b * 0.5; vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = uS * 0.22 / -m.z; vA = (0.5 + 0.5 * sin(uT * 1.7 + position.y * 80.0)) * smoothstep(40.0, 20.0, -m.z) * smoothstep(1.5, 5.0, -m.z); }`,
      fragmentShader:
        'uniform vec3 uC; varying float vA; void main() { float d = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(uC * d * d * vA * 0.8, 1.0); }',
    }),
  );
  p.frustumCulled = false;
  return p;
}

export interface Landscape {
  group: THREE.Group;
  mist: MistLook;
  tick(t: number, around: THREE.Vector3): void;
  dispose(): void;
}
export function buildLandscape(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  land: Land,
  ground: Ground,
): Landscape {
  const group = new THREE.Group(),
    time = { value: 0 },
    sky = paintSky(renderer, land),
    haze = new THREE.Color(land.sky.low);
  const at = { value: new THREE.Vector3() },
    { mesh, relief } = soil(land, ground, time),
    grass = meadow(land, relief, time, at);
  group.add(mesh);
  if (grass) group.add(grass);
  plant(land, ground, group);
  const dust = motes(land.accent, renderer.domElement.height);
  group.add(dust);
  const water = land.liquid
    ? buildWater({
        ...land.liquid,
        level: land.sea!,
        half: HALF,
        relief,
        time,
        grain: GRAIN,
        hide: () => (grass ? [grass, dust] : [dust]),
      })
    : null;
  if (water) group.add(water);
  const sun = new THREE.DirectionalLight(golden(land), 4.6),
    air = new THREE.HemisphereLight(
      haze.clone().lerp(new THREE.Color('#ffffff'), 0.4),
      new THREE.Color(land.ground[0]),
      0.8,
    );
  // la sombra solo cubre lo que rodea al jugador: con un mapa pequeño basta
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 2.6;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.08;
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 10, far: 420 });
  group.add(sun, sun.target, air);
  scene.background = sky.texture;
  scene.fog = new THREE.FogExp2(haze.clone().multiplyScalar(0.55), 0.0036);
  // niebla baja: se junta en las hondonadas y sobre el agua, y el sol la cruza entre árboles y robots
  const low = land.sea ?? 0,
    mist: MistLook = {
      air: haze.clone().multiplyScalar(0.2),
      light: new THREE.Color(land.sky.sun).lerp(haze, 0.6).multiplyScalar(0.62),
      density: 0.014,
      base: low,
      fall: 6.5,
      bottom: low - 12,
      top: low + 34,
      reach: 260,
      scale: 42,
      sun,
      glow: {
        color: golden(land).lerp(new THREE.Color('#ff9a4a'), 0.35).lerp(haze, 0.2).multiplyScalar(0.8),
        far: 190,
        rays: 0.55,
      },
    };
  return {
    group,
    mist,
    tick(t, around) {
      time.value = t;
      at.value.copy(around);
      dust.material.uniforms.uT.value = t;
      dust.material.uniforms.uAt.value.copy(around);
      // de cuatro en cuatro metros: si la siguiera sin parar, los bordes de las sombras temblarían
      sun.target.position.set(Math.round(around.x / 4) * 4, around.y, Math.round(around.z / 4) * 4);
      sun.position.copy(sun.target.position).addScaledVector(SUN, 210);
    },
    dispose() {
      sky.dispose();
      relief.map.dispose();
      (water as { dispose?(): void } | null)?.dispose?.();
      sun.shadow.map?.dispose();
    },
  };
}
