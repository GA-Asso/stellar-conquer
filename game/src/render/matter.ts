// Acabado común de todo lo sólido del juego (naves, estaciones, robots, rocas): relieve y rugosidad por ruido, sombra en
// los huecos y luz de borde. Se añade una sola vez al material estándar de Three.js, así que no hay que tocar cada modelo.
// Un material que ya trae su propio relieve lo apaga con `defines.PLAIN`; `defines.NO_RIM` quita la luz de borde.
import * as THREE from 'three';

/** ruido de valor en el espacio, barato: ocho puntos y una mezcla suave */
export const VALUE3 = /* glsl */ `
float mh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float mn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(mh(i), mh(i + vec3(1,0,0)), f.x), mix(mh(i + vec3(0,1,0)), mh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(mh(i + vec3(0,0,1)), mh(i + vec3(1,0,1)), f.x), mix(mh(i + vec3(0,1,1)), mh(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/** inclina la normal según cambia `h` de un píxel a otro: relieve sin textura ni coordenadas */
export const RELIEF = /* glsl */ `
vec3 relieve(vec3 n, vec3 at, float h, float k) { vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n + g * k + n * 1e-9); }`;

const swap = (src: string, at: string, more: string, before = false) => {
  const tag = `#include <${at}>`;
  if (!src.includes(tag)) throw new Error(`matter: falta ${at}`); // una versión nueva de Three.js lo movió
  return src.replace(tag, before ? `${more}\n${tag}` : `${tag}\n${more}`);
};

let done = false;
/** hay que llamarla antes de dibujar nada; llamarla otra vez no hace nada */
export function installMatter() {
  if (done) return;
  done = true;
  const lib = THREE.ShaderLib.physical;
  lib.vertexShader = swap(
    swap(lib.vertexShader, 'common', '#ifndef PLAIN\nvarying vec3 vMatter;\n#endif'),
    'project_vertex',
    `
    #ifndef PLAIN
      // en unidades del mundo, pero pegado al objeto: el grano mide igual en una nave pequeña que en una estación
      vMatter = transformed * length(modelMatrix[0].xyz);
      #ifdef USE_INSTANCING
        vMatter = vMatter * length(instanceMatrix[0].xyz) + fract(instanceMatrix[3].xyz * 0.173) * 9.0;
      #endif
    #endif`,
  );
  let f = swap(lib.fragmentShader, 'common', `#ifndef PLAIN\nvarying vec3 vMatter;\n${VALUE3}\n${RELIEF}\n#endif`);
  f = swap(
    f,
    'roughnessmap_fragment',
    `
    #ifndef PLAIN
      // lo que no cabe en un píxel solo parpadearía: el detalle entra al acercarse
      float mPx = length(fwidth(vMatter)), mNear = smoothstep(0.22, 0.05, mPx), mFine = smoothstep(0.05, 0.012, mPx), mWide = 0.5, mGrain = 0.5;
      if (mNear > 0.0) mWide = mix(0.5, mn(vMatter * 2.3), mNear);
      if (mFine > 0.0) mGrain = mix(0.5, mn(vMatter * 13.0) * 0.6 + mn(vMatter * 31.0) * 0.4, mFine);
      // el metal liso no tiene grano: solo cambia su brillo. La piedra y la pintura sí se manchan
      float mBare = 1.0 - 0.8 * metalness;
      roughnessFactor = clamp(roughnessFactor * (0.74 + 0.36 * mWide + 0.18 * mGrain), 0.04, 1.0);
      diffuseColor.rgb *= mix(1.0, 0.88 + 0.16 * mWide + 0.08 * mGrain, mBare);
    #endif`,
  );
  f = swap(
    f,
    'normal_fragment_maps',
    `
    #ifndef PLAIN
      if (mFine > 0.0) normal = relieve(normal, -vViewPosition, mGrain * 0.012 * roughnessFactor * mBare, 1.0);
    #endif`,
  );
  f = swap(
    f,
    'aomap_fragment',
    `
    // el sol sobre metal liso no debe pasar de blanco: el destello se comprime en vez de quemar media plancha
    reflectedLight.directSpecular /= 1.0 + 0.55 * max(reflectedLight.directSpecular.r, max(reflectedLight.directSpecular.g, reflectedLight.directSpecular.b));
    #ifndef PLAIN
      { float mAo = 0.72 + 0.4 * mWide * mix(1.0, 0.6 + 0.8 * mGrain, 0.5); reflectedLight.indirectDiffuse *= min(mAo, 1.0); reflectedLight.indirectSpecular *= min(mAo, 1.0); }
    #endif`,
  );
  // Fresnel: el contorno recoge la luz del cielo. Con niebla toma su color; en el espacio, un azul frío
  f = swap(
    f,
    'opaque_fragment',
    `
    #ifndef NO_RIM
      { float mRim = pow(clamp(1.0 - abs(dot(normal, geometryViewDir)), 0.0, 1.0), 3.5);
        #ifdef USE_FOG
          vec3 mSky = mix(vec3(0.34, 0.52, 1.0), fogColor * 2.2, 0.75);
        #else
          vec3 mSky = vec3(0.34, 0.52, 1.0);
        #endif
        // más por el lado que mira arriba, como un cielo de verdad
        float mUp = 0.55 + 0.45 * dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
        outgoingLight += mSky * (0.25 + diffuseColor.rgb) * mRim * mUp * 0.6; }
    #endif`,
    true,
  );
  lib.fragmentShader = f;
}

/** pone a todo lo sólido de un objeto a dar y recibir sombra; luces, llamas y vidrios se quedan fuera */
export function castAll(root: THREE.Object3D) {
  root.traverse(o => {
    const m = o as THREE.Mesh,
      mat = m.material as THREE.MeshStandardMaterial | undefined;
    if (m.isMesh && mat?.isMeshStandardMaterial && !mat.transparent) m.castShadow = m.receiveShadow = true;
  });
}

/** sombra suave de una luz direccional que solo cubre lo que se ve: `half` es medio lado de la zona, en unidades del mundo */
export function softSun(light: THREE.DirectionalLight, dir: THREE.Vector3, half: number, size = 2048) {
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  light.shadow.radius = 2.4;
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.12;
  const cam = light.shadow.camera,
    step = ((half * 2) / size) * 8;
  Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: 1, far: half * 6 });
  cam.updateProjectionMatrix();
  /** la lleva a otro sitio a saltos de unos pocos puntos: si la siguiera sin parar, los bordes temblarían */
  return (x: number, z: number, y = 0) => {
    light.target.position.set(Math.round(x / step) * step, Math.round(y / step) * step, Math.round(z / step) * step);
    light.target.updateMatrixWorld();
    light.position.copy(light.target.position).addScaledVector(dir, half * 3);
  };
}
