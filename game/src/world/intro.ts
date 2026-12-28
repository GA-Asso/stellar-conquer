// Presentación del comandante al elegir bando: tres primeros planos, su transformación en video y la pose con su nombre.
// Dura unos siete segundos y se puede saltar. Los planos cubren la descarga del video; si no llega a tiempo, se pasa a la pose.
import './intro.css';
import { tr } from '../i18n';
import { audible, hush, speak } from '../ui/audio';
import { COMMANDERS } from '../ui/guide';
import { factionOf, type FactionId } from './factions';
import { calm } from './launch';
import novaCut from './img/nova.webp';
import pulsarCut from './img/pulsar.webp';
import quasarCut from './img/quasar.webp';
import novaBig from './img/nova@2x.webp';
import pulsarBig from './img/pulsar@2x.webp';
import quasarBig from './img/quasar@2x.webp';
import novaShot from './intro/nova.webp';
import pulsarShot from './intro/pulsar.webp';
import quasarShot from './intro/quasar.webp';
import novaFine from './intro/nova.avif';
import pulsarFine from './intro/pulsar.avif';
import quasarFine from './intro/quasar.avif';
import novaClip from './intro/nova.mp4';
import pulsarClip from './intro/pulsar.mp4';
import quasarClip from './intro/quasar.mp4';

const ART: Record<FactionId, { cut: string; big: string; shot: string; fine: string; clip: string }> = {
  nova: { cut: novaCut, big: novaBig, shot: novaShot, fine: novaFine, clip: novaClip },
  pulsar: { cut: pulsarCut, big: pulsarBig, shot: pulsarShot, fine: pulsarFine, clip: pulsarClip },
  quasar: { cut: quasarCut, big: quasarBig, shot: quasarShot, fine: quasarFine, clip: quasarClip },
};
const VOICE: Record<FactionId, string> = {
  nova: tr('Soy Zenit. Contigo llegaremos a donde nadie ha llegado.'),
  pulsar: tr('Soy Magnar. Golpeamos primero y no soltamos nada.'),
  quasar: tr('Soy Aurum. Lo que levantemos juntos va a resistir.'),
};
/** duración de cada plano y de la pose, en ms */
const CUT = 620,
  POSE = 3000,
  SPOKEN = 4600,
  FADE = 420;

/** adelanta la descarga del video mientras el jugador elige bando */
export function warmIntro(side: FactionId) {
  if (calm() || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const v = document.createElement('video');
  v.preload = 'auto';
  v.muted = true;
  v.src = ART[side].clip;
  v.load();
}

/** presenta al comandante y resuelve cuando la pantalla ya está cubierta, lista para lo que sigue */
export function playIntro(side: FactionId): Promise<void> {
  if (calm()) return Promise.resolve();
  return new Promise(done => {
    const f = factionOf(side)!,
      c = COMMANDERS[side],
      art = ART[side],
      d = document.createElement('div');
    d.className = `in in-${side}`;
    d.style.setProperty('--me', f.color);
    d.style.setProperty('--n', String(c.name.length));
    d.innerHTML = `<div class="in-cuts">${[0, 1, 2].map(i => `<i style="--i:${i};background-image:url(${art.shot});background-image:image-set(url('${art.fine}') type('image/avif'), url('${art.shot}') type('image/webp'))"></i>`).join('')}</div>
      <video class="in-clip" src="${art.clip}" muted playsinline preload="auto" aria-hidden="true"></video>
      <section class="in-pose"><b aria-hidden="true">${[...c.name].map((x, i) => `<span style="--i:${i}">${x}</span>`).join('')}</b><img src="${art.cut}" srcset="${art.cut} 1200w, ${art.big} 2400w" sizes="min(90vh, 122vw)" alt="">
        <div><small>${c.of}</small><h2>${c.name}</h2><p>${VOICE[side]}</p></div></section>
      <i class="in-flash"></i><button class="in-skip">${tr('Saltar')}</button>`;
    document.body.append(d);
    const clip = d.querySelector('video')!;
    clip.muted = true; // sin esto algunos navegadores no lo dejan arrancar solo
    let timer = 0,
      over = false;
    const go = (phase: 'cuts' | 'clip' | 'pose') => {
      d.dataset.phase = phase;
    };
    const end = () => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      hush();
      removeEventListener('keydown', key, true);
      d.classList.add('out');
      setTimeout(() => {
        done();
        d.classList.add('gone');
        setTimeout(() => d.remove(), 500);
      }, FADE);
    };
    const pose = () => {
      if (over || d.dataset.phase === 'pose') return;
      clearTimeout(timer);
      go('pose');
      speak('intro', side);
      timer = window.setTimeout(end, audible('voice') ? SPOKEN : POSE);
    };
    const film = () => {
      if (clip.readyState < 3) {
        pose();
        return;
      }
      go('clip');
      timer = window.setTimeout(pose, 5000); // por si el video se detiene a medias
      clip.play().catch(pose);
    };
    // ninguna tecla llega a lo que hay detrás
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.key === 'Tab') return;
      e.stopImmediatePropagation();
      if (['Escape', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        end();
      }
    };
    clip.addEventListener('ended', pose);
    addEventListener('keydown', key, true);
    d.querySelector('button')!.addEventListener('click', end);
    go('cuts');
    timer = window.setTimeout(film, CUT * 3);
  });
}
