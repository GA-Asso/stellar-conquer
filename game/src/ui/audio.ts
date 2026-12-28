// Música y voces. Hay una pieza por pantalla, que se repite fundiendo el final con el principio, y una grabación por frase
// de cada comandante, en los dos idiomas. Nada se descarga hasta que hace falta, y el navegador no deja sonar nada hasta
// el primer toque: la música lo espera.
import './audio.css';
import { lang, tr } from '../i18n';
import type { FactionId } from '../world/factions';
import LINES from './voices.json';

export type Track = 'universe' | 'conquest' | 'war';
export type Channel = 'music' | 'voice';
type Prefs = Record<Channel, boolean>;

const KEY = 'stellar-conquer.sound',
  FADE = 3,
  DUCK = 0.4,
  TICK = 100;
const NAMES: Record<FactionId, [string, string]> = {
  nova: ['Zenit', 'Nova'],
  pulsar: ['Magnar', 'Pulsar'],
  quasar: ['Aurum', tr('Quásar')],
};
const prefs: Prefs = { music: true, voice: true };
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) ?? '{}'));
} catch {
  /* sin almacenamiento: suena todo */
}

export const audible = (c: Channel) => prefs[c];

/** archivo con la voz de una frase ya traducida; null si no está grabada */
export function voiceFile(text: string, side: FactionId): string | null {
  const id = text === 'intro' ? 'a0' : Object.entries(LINES).find(([es]) => tr(es, ...NAMES[side]) === text)?.[1];
  return id ? `voz/${lang}/${side}/${id}.mp3` : null;
}

let voice: HTMLAudioElement | null = null;
export function hush() {
  voice?.pause();
  voice = null;
}
export function speak(text: string, side: FactionId) {
  hush();
  const file = prefs.voice ? voiceFile(text, side) : null;
  if (!file) return;
  const a = (voice = new Audio(import.meta.env.BASE_URL + file));
  a.addEventListener('ended', () => {
    if (voice === a) voice = null;
  });
  // sin permiso para sonar todavía, espera al primer toque; sin conexión, queda el texto
  a.play().catch((e: Error) => {
    if (voice === a && e.name !== 'NotAllowedError') voice = null;
  });
}

let track: Track | null = null,
  timer = 0,
  sharp = false;
/** la pieza que suena y, durante un fundido, la que se va */
let playing: HTMLAudioElement[] = [];

function begin(t: Track) {
  const a = new Audio(`${import.meta.env.BASE_URL}musica/${t}.mp3`);
  // una entrada marcada suena entera desde el primer instante; si la descarga tarda, salta a donde ya debería ir
  const cue = sharp,
    since = performance.now();
  sharp = false;
  a.volume = cue ? 1 : 0;
  playing.unshift(a);
  if (cue)
    a.addEventListener(
      'playing',
      () => {
        const late = (performance.now() - since) / 1000;
        if (late > 0.12 && late < 20) a.currentTime = late;
      },
      { once: true },
    );
  a.play().catch(() => {
    playing = playing.filter(x => x !== a);
  });
}
function tick() {
  const goal = voice && !voice.paused ? DUCK : 1,
    step = TICK / 1000 / FADE;
  const [now, ...old] = playing;
  if (now) {
    now.volume = now.volume < goal ? Math.min(goal, now.volume + step) : Math.max(goal, now.volume - step * 4);
    if (now.duration && now.currentTime > now.duration - FADE && track) begin(track);
  }
  for (const a of old) {
    a.volume = Math.max(0, a.volume - step * (track === 'conquest' ? 4 : 1));
    if (!a.volume || a.ended) {
      a.pause();
      playing = playing.filter(x => x !== a);
    }
  }
}
function run() {
  clearInterval(timer);
  timer = 0;
  if (!track || !prefs.music || document.hidden) {
    playing.forEach(a => a.pause());
    return;
  }
  // al volver a la pestaña sigue donde se quedó
  if (playing.length)
    playing.forEach(
      a =>
        void a.play().catch(() => {
          /* espera al siguiente toque */
        }),
    );
  else begin(track);
  timer = window.setInterval(tick, TICK);
}

/** adelanta la descarga de una pieza que tiene que entrar a tiempo */
export function warmMusic(t: Track) {
  if (prefs.music)
    void fetch(`${import.meta.env.BASE_URL}musica/${t}.mp3`).catch(() => {
      /* se baja al sonar */
    });
}
/** cambia de pieza; null la apaga. `cue`: entra de golpe, para ir a la par de una cinemática */
export function setMusic(t: Track | null, cue = false) {
  if (t === track) return;
  track = t;
  sharp = cue;
  if (t && playing.length && prefs.music && !document.hidden) begin(t);
  else {
    playing.forEach(a => a.pause());
    playing = [];
    run();
  }
}

function set(c: Channel, on: boolean) {
  prefs[c] = on;
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* sin almacenamiento */
  }
  if (c === 'voice' && !on) hush();
  if (c === 'music') run();
}

const ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="on" d="M16 8.500a5 5 0 0 1 0 7M18.800 5.800a9 9 0 0 1 0 12.400"/><path class="off" d="m16.500 9.500 5 5m0-5-5 5"/><path class="box" d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/></svg>';
/** botón que calla o devuelve todo; funciona en cualquier pantalla sin conectarlo */
export const soundButton = (cls: string) =>
  `<button class="${cls} snd" data-sound="all" aria-label="${tr('Sonido')}" title="${tr('Sonido')}" aria-pressed="${prefs.music || prefs.voice}">${ICON}</button>`;
/** interruptores de música y voces, por separado */
export const soundSwitches = () =>
  `<div class="snd-row">${(['music', 'voice'] as const).map(c => `<button class="u-btn" data-sound="${c}" aria-pressed="${prefs[c]}"><i></i>${c === 'music' ? tr('Música') : tr('Voces')}</button>`).join('')}</div>`;

if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const b = (e.target as Element).closest?.<HTMLElement>('[data-sound]');
    if (!b) return;
    const c = b.dataset.sound as Channel | 'all';
    if (c === 'all') {
      const on = !(prefs.music || prefs.voice);
      set('music', on);
      set('voice', on);
    } else set(c, !prefs[c]);
    document
      .querySelectorAll<HTMLElement>('[data-sound]')
      .forEach(x =>
        x.setAttribute(
          'aria-pressed',
          String(x.dataset.sound === 'all' ? prefs.music || prefs.voice : prefs[x.dataset.sound as Channel]),
        ),
      );
  });
  // lo que el navegador no dejó empezar arranca con el primer toque. Con el dedo, el permiso llega al levantarlo
  for (const k of ['pointerup', 'click', 'keydown'])
    addEventListener(
      k,
      () => {
        if (voice?.paused)
          void voice.play().catch(() => {
            /* espera al siguiente */
          });
        if (track && prefs.music && !document.hidden && !playing.some(a => !a.paused)) {
          playing = [];
          run();
        }
      },
      true,
    );
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) voice?.pause();
    else void voice?.play().catch(hush);
    run();
  });
}

/** tres notas al completar algo; se apagan con la música */
let bell: AudioContext | null = null;
export function chime() {
  if (!prefs.music) return;
  try {
    bell ??= new AudioContext();
    void bell.resume();
    const t0 = bell.currentTime + 0.02;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = bell!.createOscillator(),
        g = bell!.createGain(),
        t = t0 + i * 0.09;
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g).connect(bell!.destination);
      o.start(t);
      o.stop(t + 1);
    });
  } catch {
    /* sin sonido */
  }
}
