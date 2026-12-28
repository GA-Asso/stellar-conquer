// Lo que el comandante enseña en el Universo: volar, leer una ficha, elegir un planeta ajeno y conquistarlo.
import { tr } from '../i18n';
import type { GuideStep } from '../ui/guide';

/** `visiting`: hay una ficha abierta; `find`: busca un elemento del HUD */
export const universeTour = (
  commander: string,
  side: string,
  visiting: () => boolean,
  find: (q: string) => Element | null,
  touch = false,
): GuideStep[] => [
  {
    say: tr(
      'Soy {0} y comando la flota de {1}. Cada planeta que ves es un proyecto real de Stellar. Vamos a ganarlos para nuestro bando.',
      commander,
      side,
    ),
  },
  touch
    ? {
        say: tr(
          'Primero, a volar. Arrastra este círculo para mover la nave: cuanto más lejos, más rápido. O toca un planeta y va sola.',
        ),
        target: () => find('.stick'),
        done: visiting,
      }
    : { say: tr('Primero, a volar. Pulsa cualquier planeta y tu nave irá sola hasta él.'), done: visiting },
  {
    say: tr(
      'Esta ficha te cuenta qué hace el proyecto y quién lo controla. El color de su halo también dice de quién es.',
    ),
    target: () => find('#u-panel.on'),
  },
  {
    say: tr('Busquemos uno que no sea nuestro. Pulsa «Siguiente objetivo» y te llevo al más fácil de cerca.'),
    target: () => find('#u-next'),
    done: () => !!find('#u-siege'),
  },
  {
    id: 'siege',
    say: tr(
      '¡Ese! Pulsa «Conquistar este planeta». Con tu huella creas una wallet gratis y la victoria queda en Stellar. También puedes practicar sin ella.',
    ),
    target: () => find('#u-siege'),
    done: () => false,
    lost: () => !find('#u-siege'),
  },
  {
    say: tr('Así se pelea por un planeta. Los que ganes en Stellar producen recursos: recógelos en «Mis planetas».'),
    target: () => find('#u-mine'),
  },
  {
    say: tr(
      '¿Muy seguro de ti? En las batallas cortas puedes apostar monedas de prueba a que ganas. Es opcional: puedes saltarlo y jugar gratis siempre.',
    ),
    target: () => find('#u-duels'),
  },
  {
    say: tr(
      'La antena gigante del centro del mapa es el Observatorio Raven: reúne todo el ecosistema de Stellar, con proyectos, financiación, auditorías y más.',
    ),
    target: () => find('.u-label.k-atlas'),
  },
  {
    say: tr(
      'Y cuando quieras una batalla enorme, entra a «Guerra total». Si te pierdes, en Ayuda puedes llamarme otra vez. ¡A conquistar!',
    ),
    target: () => find('#u-war'),
  },
];
