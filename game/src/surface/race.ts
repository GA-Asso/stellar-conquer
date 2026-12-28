// Las pruebas de correr y volar contra el reloj de los mundos a pie: cuentan aciertos y tiempo, y lo dicen sobre la cabeza del piloto.
import type * as THREE from 'three';
import { tr } from '../i18n';
import type { buildKit } from './kit';

/** `goal` aciertos en `seconds` segundos */
export function buildRace(kit: ReturnType<typeof buildKit>, group: THREE.Group, goal: number, seconds: number) {
  const tag = kit.tag(group, 4.6, 0, 0);
  const race = {
    on: false,
    won: false,
    lost: false,
    got: 0,
    left: 0,
    /** segundos desde que empezó o terminó */ t: 99,
    goal,
    seconds,
    start() {
      race.on = true;
      race.won = race.lost = false;
      race.got = 0;
      race.left = seconds;
      race.t = 0;
    },
    hit() {
      if (race.on && ++race.got >= goal) {
        race.on = false;
        race.won = true;
        race.t = 0;
      }
    },
    /** un error quita tiempo */ slip(s: number) {
      race.left -= s;
    },
    /** en qué va, para que la tarjeta cambie */ get state() {
      return race.on ? 'on' : race.won ? 'won' : race.lost ? 'lost' : 'idle';
    },
    tick(dt: number, me: THREE.Vector3, what: string) {
      race.t += dt;
      if (race.on && (race.left -= dt) <= 0) {
        race.on = false;
        race.lost = true;
        race.t = 0;
      }
      tag.sprite.position.set(me.x, me.y + 5.3, me.z);
      if (race.on)
        tag.show(
          `${race.got} / ${goal}`,
          `${what} · ${tr('{0} s', Math.max(0, Math.ceil(race.left)))}`,
          race.left < 8 ? '#ff9a8a' : '#ffffff',
          0.4,
        );
      else if (race.t < 5 && race.state !== 'idle')
        tag.show(
          race.won ? tr('¡Lo lograste!') : tr('Se acabó el tiempo'),
          tr('vuelve a la salida'),
          race.won ? '#b8ffcf' : '#ff9a8a',
          0.4,
        );
    },
  };
  return race;
}
