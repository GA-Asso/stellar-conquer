import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { installMatter } from '../src/render/matter';
import { shove } from '../src/world/berth';
import { ahead, byTouchpad, nose } from '../src/world/helm';

describe('timón de la nave', () => {
  it('el morro sigue el giro de la cámara y sube con la inclinación', () => {
    const v = nose(0, 0);
    expect(v.x).toBeCloseTo(0);
    expect(v.z).toBeCloseTo(-1);
    // girar a la derecha (yaw baja) lleva el morro hacia +x
    expect(nose(-Math.PI / 2, 0).x).toBeCloseTo(1);
    expect(nose(0.7, 0.5).y).toBeGreaterThan(0);
    expect(nose(1.3, 0.4).length()).toBeCloseTo(1);
  });
  it('la mira elige lo que está delante, no lo que está detrás ni a un lado', () => {
    const eye = new THREE.Vector3(0, 4, 0),
      dir = nose(0, 0);
    const front = { x: 5, z: -300, size: 9 },
      back = { x: 0, z: 60, size: 9 },
      side = { x: 200, z: -100, size: 9 };
    expect(ahead(eye, dir, [back, side, front])?.body).toBe(front);
    expect(ahead(eye, dir, [back, side])).toBeNull();
  });
  it('entre dos planetas en línea gana el más cercano, y lo demasiado lejano no cuenta', () => {
    const eye = new THREE.Vector3(0, 4, 0),
      dir = nose(0, 0),
      near = { x: 0, z: -120, size: 9 },
      far = { x: 0, z: -400, size: 9 };
    expect(ahead(eye, dir, [far, near])?.body).toBe(near);
    expect(ahead(eye, dir, [{ x: 0, z: -2000, size: 9 }])).toBeNull();
  });
  it('la mira también encuentra planetas por encima y por debajo', () => {
    const eye = new THREE.Vector3(0, 0, 0),
      up = { x: 0, z: -200, y: 80, size: 9 },
      down = { x: 0, z: -200, y: -80, size: 9 };
    expect(ahead(eye, nose(0, Math.atan2(80, 200)), [down, up])?.body).toBe(up);
    expect(ahead(eye, nose(0, -Math.atan2(80, 200)), [down, up])?.body).toBe(down);
  });
});

describe('manos y obstáculos', () => {
  const wheel = (deltaX: number, wheelDeltaY: number, timeStamp: number, deltaMode = 0) => ({
    deltaX,
    wheelDeltaY,
    timeStamp,
    deltaMode,
  });
  it('distingue el trackpad de la rueda de un ratón', () => {
    expect(byTouchpad(wheel(0, -120, 5000))).toBe(false);
    expect(byTouchpad(wheel(0, -240, 5100))).toBe(false);
    expect(byTouchpad(wheel(0, -120, 5200, 1))).toBe(false);
    expect(byTouchpad(wheel(3, -9, 6000))).toBe(true);
    // un paso de 120 en mitad del gesto sigue siendo del trackpad; pasado un rato, ya no
    expect(byTouchpad(wheel(0, -120, 6100))).toBe(true);
    expect(byTouchpad(wheel(0, -120, 9000))).toBe(false);
  });
  it('una estación empuja la nave hacia fuera y lejos de ella no hace nada', () => {
    const posts = [{ x: 0, z: 0, size: 14 }];
    expect(shove(3, 0, posts, 5)).toMatchObject({ x: 19, z: 0 });
    expect(shove(0, 0, posts, 5)!.x).toBe(19);
    expect(shove(0, 40, posts, 5)).toBeNull();
    // volando muy por encima no choca, y cada estación tiene su altura
    expect(shove(3, 0, posts, 5, 60)).toBeNull();
    expect(shove(3, 0, [{ x: 0, y: 900, z: 0, size: 14 }], 5, 904)!.x).toBe(19);
  });
});

describe('acabado de los materiales', () => {
  it('entra en el material estándar de esta versión de Three.js, y una sola vez', () => {
    installMatter();
    const once = THREE.ShaderLib.physical.fragmentShader;
    installMatter();
    expect(THREE.ShaderLib.physical.fragmentShader).toBe(once);
    expect(once.split('mRim').length).toBeGreaterThan(2);
    // los materiales propios siguen encontrando dónde engancharse
    for (const tag of [
      'color_fragment',
      'roughnessmap_fragment',
      'normal_fragment_maps',
      'aomap_fragment',
      'emissivemap_fragment',
      'opaque_fragment',
    ])
      expect(once).toContain(`#include <${tag}>`);
  });
});
