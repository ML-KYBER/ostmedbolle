import { openDialogue } from './dialogue.js';
import { el, reduced, sleep, streetLayer, townSymbol } from './figures.js';
import { showRooms } from '../street/street.js';

const ASKED = 'bmo-herold';
const QUESTION =
  'Velkommen til Bolleborgen. Her ligger Bollekortet. Vil du ind på kortet, eller se byen først?';

let figure = null;
let asking = null;

export function mountHerald() {
  if (figure?.isConnected) return figure;
  const layer = streetLayer();
  if (!layer) return null;
  figure = el('button', 'by-herold');
  figure.type = 'button';
  figure.setAttribute('aria-label', 'Herolden: Spørg ham igen');
  figure.append(townSymbol('herold', '0 0 120 160'));
  figure.addEventListener('click', () => askAgain());
  layer.append(figure);
  return figure;
}

async function trumpet() {
  const herald = mountHerald();
  if (!herald || reduced()) return;
  await herald.animate(
    [
      { translate: '0 0', rotate: '0deg' },
      { translate: '0 -12px', rotate: '-5deg', offset: 0.3 },
      { translate: '0 0', rotate: '0deg', offset: 0.5 },
      { translate: '0 -9px', rotate: '5deg', offset: 0.75 },
      { translate: '0 0', rotate: '0deg' },
    ],
    { duration: 900, easing: 'ease-out' },
  ).finished;
  await sleep(150);
}

async function ask() {
  await trumpet();
  try {
    localStorage.setItem(ASKED, '1');
  } catch {}
  const answer = await openDialogue({
    speaker: 'Herolden',
    portrait: 'herold',
    text: QUESTION,
    choices: [
      { id: 'kort', label: 'Til kortet' },
      { id: 'sale', label: 'Se byen' },
    ],
  });
  if (answer === 'kort') {
    for (let tries = 0; tries < 20 && document.querySelector('.dialogue'); tries++) await sleep(50);
    document.querySelector('a.uk.port.kortknap')?.click();
    return 'kort';
  }
  if (answer === 'sale') {
    await showRooms();
    return 'sale';
  }
  return null;
}

function askAgain() {
  asking ??= ask().finally(() => {
    asking = null;
  });
  return asking;
}

export function askAtCastle() {
  let asked = false;
  try {
    asked = Boolean(localStorage.getItem(ASKED));
  } catch {}
  if (asked && !asking) {
    mountHerald();
    return Promise.resolve(null);
  }
  return askAgain();
}
