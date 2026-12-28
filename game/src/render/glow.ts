// Material de los disparos: núcleo al rojo blanco que hace brillar el resplandor y una funda de color que se apaga hacia
// el borde. Sigue siendo un `MeshBasicMaterial`: color y opacidad se cambian igual que siempre.
import * as THREE from 'three';

/** `core`: cuánto quema el centro. Sirve para tubos (rayos) y bolas (plasma) */
export function hotMaterial(color: THREE.Color, core = 1): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  m.onBeforeCompile = s => {
    s.uniforms.uCore = { value: core };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHotN, vHotV;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvHotN = normalMatrix * normal; vHotV = mvPosition.xyz;',
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHotN, vHotV; uniform float uCore;')
      .replace(
        '#include <opaque_fragment>',
        `
      float hot = clamp(abs(dot(normalize(vHotN + vec3(1e-6)), normalize(vHotV))), 0.0, 1.0), top = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
      outgoingLight = outgoingLight * hot * hot + mix(outgoingLight, vec3(top), 0.45) * pow(hot, 9.0) * uCore;
      #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'hot';
  return m;
}
