// Agua de los mundos: refleja lo que hay encima, deja ver el fondo en la orilla, hace espuma al tocar tierra y proyecta
// cáusticas (la red de luz que se mueve en el fondo). El reflejo se dibuja en pequeño y un cuadro sí y otro no.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/** red de luz del agua, 0..1; `p` en metros */
export const CAUSTIC = /* glsl */ `
float caustic(vec2 p, float t) {
  vec2 q = mod(p * 0.9, 6.28318) - 250.0, i = q; float c = 1.0;
  for (int n = 0; n < 3; n++) { float a = t * (1.0 - 3.5 / float(n + 1));
    i = q + vec2(cos(a - i.x) + sin(a + i.y), sin(a - i.y) + cos(a + i.x));
    c += 1.0 / max(length(vec2(q.x * 0.005 / (abs(sin(i.x + a)) + 1e-3), q.y * 0.005 / (abs(cos(i.y + a)) + 1e-3))), 1e-3); }
  c = clamp(1.17 - pow(c / 3.0, 1.4), -1.2, 1.2); return min(pow(abs(c), 8.0), 1.0);
}`;

export interface Relief {
  /** altura en el rojo y cuánta hierba cabe en el verde */ map: THREE.DataTexture;
  /** GLSL: metros → coordenada de la textura */ uv: string;
}

export function buildWater(o: {
  color: string;
  glow: number;
  level: number;
  half: number;
  relief: Relief;
  time: { value: number };
  grain: string;
  hide: () => THREE.Object3D[];
}): THREE.Mesh {
  const mirror = new Reflector(new THREE.PlaneGeometry(o.half * 2, o.half * 2), {
    textureWidth: 640,
    textureHeight: 360,
    clipBias: 0.02,
    multisample: 0,
  });
  const old = mirror.material as THREE.ShaderMaterial,
    matrix = old.uniforms.textureMatrix,
    seen = { value: mirror.getRenderTarget().texture };
  old.dispose();
  const mat = new THREE.MeshStandardMaterial({
    color: o.color,
    emissive: o.color,
    emissiveIntensity: o.glow,
    roughness: 0.16 + o.glow * 0.6,
    metalness: 0,
    transparent: true,
  });
  mat.defines!.PLAIN = '';
  mat.defines!.NO_RIM = '';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, {
      uTime: o.time,
      tMirror: seen,
      uMirror: matrix,
      tRelief: { value: o.relief.map },
      uGlow: { value: o.glow },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSea; varying vec4 vMir; uniform mat4 uMirror;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSea = vec2(position.x, -position.y); vMir = uMirror * vec4(position, 1.0);',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vSea; varying vec4 vMir; uniform float uTime, uGlow; uniform sampler2D tMirror, tRelief;\n${o.grain}
        float wave(vec2 p) { return gn(p * 0.35 + uTime * 0.35) + 0.5 * gn(p * 0.9 - uTime * 0.5) + 0.22 * gn(p * 2.6 + vec2(uTime * 0.9, -uTime * 0.6)); }
        vec2 slope; float deep;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        deep = ${o.level.toFixed(3)} - texture2D(tRelief, ${o.relief.uv.replaceAll('@', 'vSea')}).r;
        // la malla del suelo hace esquinas en la orilla: el ruido las rompe
        deep += (gn(vSea * 0.9) - 0.5) * 0.3 + (gn(vSea * 2.7) - 0.5) * 0.12 - 0.2;
        diffuseColor.rgb *= mix(1.25, 0.55, smoothstep(0.2, 3.5, deep));
        diffuseColor.a = mix(0.32, 0.93, smoothstep(0.0, 2.4, deep));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float w0 = wave(vSea), far = smoothstep(140.0, 25.0, vViewPosition.z); slope = vec2(wave(vSea + vec2(0.3, 0.0)) - w0, wave(vSea + vec2(0.0, 0.3)) - w0) * mix(0.35, 1.0, far);
        normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz * 0.55);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        { vec2 m = vMir.xy / max(vMir.w, 1e-3) + slope * vec2(0.09, 0.16); vec3 seen = min(texture2D(tMirror, clamp(m, 0.002, 0.998)).rgb, vec3(4.0));
          float f = 0.03 + 0.97 * pow(clamp(1.0 - dot(normal, geometryViewDir), 0.0, 1.0), 4.0); f = clamp(f, 0.0, 0.85) * (1.0 - uGlow * 0.8);
          outgoingLight = mix(outgoingLight, seen, f); diffuseColor.a = max(diffuseColor.a, f);
          // el camino del sol brilla sin quemar la imagen
          outgoingLight = outgoingLight / (1.0 + max(max(outgoingLight.r, outgoingLight.g) - 0.9, 0.0) * 0.55);
          // espuma: dos ondas que llegan a la orilla y se deshacen
          float edge = smoothstep(0.55, 0.0, deep), lace = gn(vSea * 3.1 + uTime * 0.25), beat = 0.5 + 0.5 * sin(deep * 13.0 + uTime * 1.5 + gn(vSea * 0.6) * 5.0);
          float foam = smoothstep(0.55, 0.85, edge * (0.45 + 0.4 * beat) + lace * 0.42) * edge;
          outgoingLight = mix(outgoingLight, vec3(0.62) + diffuse * 0.5, foam * 0.7); diffuseColor.a = max(diffuseColor.a, foam * 0.8) * smoothstep(0.0, 0.07, deep); }
        #include <opaque_fragment>`,
      );
  };
  mirror.material = mat;
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = o.level;
  const draw = mirror.onBeforeRender;
  let n = 0;
  mirror.onBeforeRender = (...a) => {
    if (n++ % 2) return;
    // en el reflejo no se echan de menos la hierba ni las motas, y dibujarlas dos veces sí se nota en el gasto
    const off = o.hide().filter(x => x.visible);
    for (const x of off) x.visible = false;
    draw.apply(mirror, a);
    for (const x of off) x.visible = true;
  };
  return mirror;
}
