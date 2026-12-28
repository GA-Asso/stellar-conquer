import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hotMaterial } from '../src/render/glow';
import { FLARES, grain, Mist, type MistLook } from '../src/render/mist';

const look = (): MistLook => ({
  air: new THREE.Color(),
  light: new THREE.Color(),
  density: 0.01,
  base: 0,
  fall: 5,
  bottom: -5,
  top: 5,
  reach: 100,
  scale: 20,
  sun: new THREE.DirectionalLight(),
});

describe('niebla volumétrica', () => {
  it('el ruido se repite sin costura', () => {
    const n = 32,
      g = grain(n),
      at = (x: number, y: number, z: number) => g[x + y * n + z * n * n];
    let inside = 0,
      seam = 0;
    for (let y = 0; y < n; y++)
      for (let z = 0; z < n; z++) {
        inside = Math.max(inside, Math.abs(at(15, y, z) - at(16, y, z)));
        seam = Math.max(seam, Math.abs(at(31, y, z) - at(0, y, z)));
      }
    expect(seam).toBeLessThan(inside * 2 + 20);
    expect(Math.max(...g) - Math.min(...g)).toBeGreaterThan(90);
  });
  it('los destellos se apagan solos y nunca pasan del tope', () => {
    const m = new Mist(new THREE.Texture());
    for (let i = 0; i < 50; i++) m.flash(new THREE.Vector3(i, 0, 0), new THREE.Color('red'), 3, 0.2);
    expect(m.lit).toBe(FLARES);
    expect(m.on).toBe(true);
    m.tick(0.3);
    expect(m.lit).toBe(0);
    expect(m.on).toBe(false);
  });
  it('en un equipo lento se quita sola; un tirón suelto no la quita', () => {
    const m = new Mist(new THREE.Texture());
    m.set(look());
    for (let i = 0; i < 200; i++) m.tick(i % 60 ? 0.016 : 0.2);
    expect(m.on).toBe(true);
    for (let i = 0; i < 200; i++) m.tick(0.05);
    expect(m.on).toBe(false);
    m.set(look());
    expect(m.on).toBe(false);
  });
  it('una pantalla que se cierra no quita la niebla de la siguiente', () => {
    const m = new Mist(new THREE.Texture()),
      old = m.set(look()),
      now = m.set(look());
    m.drop(old);
    expect(m.current).toBe(now);
    m.drop(now);
    expect(m.current).toBeNull();
  });
});

it('el material de los disparos encuentra dónde engancharse en esta versión de Three.js', () => {
  const s = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.basic.vertexShader,
    fragmentShader: THREE.ShaderLib.basic.fragmentShader,
  };
  hotMaterial(new THREE.Color('red')).onBeforeCompile(s as never, null as never);
  expect(s.vertexShader).toContain('vHotN = normalMatrix');
  expect(s.fragmentShader).toContain('float hot =');
});
