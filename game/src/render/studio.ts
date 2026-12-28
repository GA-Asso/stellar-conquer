// Lo que reflejan los metales: un estudio pintado en código (sin archivos). Fondo azul muy oscuro, una pantalla grande y
// cálida del lado del sol, tiras largas y frías que dibujan el volumen, y un relleno violeta muy leve por detrás. El metal se
// reconoce por el contraste de lo que refleja: con una habitación pareja parecería plástico gris.
import * as THREE from 'three';

const frag = /* glsl */ `
varying vec3 vDir; uniform samplerCube uSky;
/** pantalla de luz: hacia dónde está, su tamaño en ancho y alto (tangentes) y lo borroso del canto */
float card(vec3 d, vec3 at, vec2 size, float soft) {
  vec3 n = normalize(at), r = normalize(cross(vec3(0.0, 1.0, 0.0), n)), u = cross(n, r); float z = dot(d, n);
  vec2 q = abs(vec2(dot(d, r), dot(d, u)) / max(z, 0.001)) - size;
  return step(0.0, z) * smoothstep(soft, 0.0, q.x) * smoothstep(soft, 0.0, q.y);
}
void main() {
  vec3 d = normalize(vDir); float up = d.y;
  vec3 c = mix(vec3(0.10, 0.13, 0.26), vec3(0.42, 0.52, 0.80), smoothstep(-0.15, 0.9, up));
  c = mix(c, vec3(0.07, 0.05, 0.14), smoothstep(0.0, -0.7, up));
  c += vec3(0.42, 0.52, 0.86) * exp(-abs(up) * 9.0) * 0.8;                                 // línea del horizonte
  c += vec3(6.4, 5.7, 4.6) * card(d, vec3(-0.6, 0.8, 0.4), vec2(0.5, 0.3), 0.3);        // el sol, como pantalla grande
  c += vec3(4.4, 5.6, 7.6) * card(d, vec3(0.95, 0.3, 0.35), vec2(0.08, 0.95), 0.06);        // tiras frías
  c += vec3(4.0, 5.0, 7.0) * card(d, vec3(0.2, 0.45, -1.0), vec2(1.1, 0.07), 0.06);
  c += vec3(3.2, 4.0, 5.6) * card(d, vec3(-0.35, 0.12, 1.0), vec2(0.9, 0.045), 0.05);
  c += vec3(0.75, 0.55, 1.35) * card(d, vec3(-0.9, -0.15, -0.6), vec2(0.5, 0.4), 0.4);         // relleno violeta
  c = c * 0.6 + textureCube(uSky, d).rgb * 2.4;                                                // y encima, la nebulosa
  gl_FragColor = vec4(c, 1.0);
}`;

export function studio(renderer: THREE.WebGLRenderer, sky: THREE.CubeTexture | THREE.Texture): THREE.Texture {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    toneMapped: false,
    uniforms: { uSky: { value: sky } },
    fragmentShader: frag,
    vertexShader:
      'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat),
    gen = new THREE.PMREMGenerator(renderer),
    out = gen.fromScene(new THREE.Scene().add(ball), 0.012).texture;
  ball.geometry.dispose();
  mat.dispose();
  gen.dispose();
  return out;
}
