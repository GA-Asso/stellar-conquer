import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { installMatter } from '../src/render/matter';
import { lift } from '../src/world/berth';
import { ahead, nose } from '../src/world/helm';

describe('timón de la nave', () => {
  it('el morro sigue el giro de la cámara y sube con la inclinación', () => {
    const v = nose(0, 0);
    expect(v.x).toBeCloseTo(0); expect(v.z).toBeCloseTo(-1);
    // girar a la derecha (yaw baja) lleva el morro hacia +x
    expect(nose(-Math.PI / 2, 0).x).toBeCloseTo(1);
    expect(nose(0.7, 0.5).y).toBeGreaterThan(0);
    expect(nose(1.3, 0.4).length()).toBeCloseTo(1);
  });
  it('la mira elige lo que está delante, no lo que está detrás ni a un lado', () => {
    const eye = new THREE.Vector3(0, 4, 0), dir = nose(0, 0);
    const front = { x: 5, z: -300, size: 9 }, back = { x: 0, z: 60, size: 9 }, side = { x: 200, z: -100, size: 9 };
    expect(ahead(eye, dir, [back, side, front])?.body).toBe(front);
    expect(ahead(eye, dir, [back, side])).toBeNull();
  });
  it('entre dos planetas en línea gana el más cercano, y lo demasiado lejano no cuenta', () => {
    const eye = new THREE.Vector3(0, 4, 0), dir = nose(0, 0), near = { x: 0, z: -120, size: 9 }, far = { x: 0, z: -400, size: 9 };
    expect(ahead(eye, dir, [far, near])?.body).toBe(near);
    expect(ahead(eye, dir, [{ x: 0, z: -2000, size: 9 }])).toBeNull();
  });
  it('volando con la nave se pasa más pegado a los planetas, pero sin tocarlos', () => {
    const p = [{ x: 0, z: 0, size: 10 }];
    expect(lift(0, 0, p, 5)).toBeCloseTo(15);
    expect(lift(0, 0, p)).toBeGreaterThan(lift(0, 0, p, 5));
  });
});

describe('acabado de los materiales', () => {
  it('entra en el material estándar de esta versión de Three.js, y una sola vez', () => {
    installMatter(); const once = THREE.ShaderLib.physical.fragmentShader; installMatter();
    expect(THREE.ShaderLib.physical.fragmentShader).toBe(once);
    expect(once.split('mRim').length).toBeGreaterThan(2);
    // los materiales propios siguen encontrando dónde engancharse
    for (const tag of ['color_fragment', 'roughnessmap_fragment', 'normal_fragment_maps', 'aomap_fragment', 'emissivemap_fragment', 'opaque_fragment']) expect(once).toContain(`#include <${tag}>`);
  });
});
