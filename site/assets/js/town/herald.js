import { openDialogue } from './dialogue.js';
import { showRooms } from '../street/street.js';

const ASKED = 'bmo-herold';
const SVG_NS = 'http://www.w3.org/2000/svg';
const QUESTION =
  'Velkommen til Bolleborgen. Her ligger Bollekortet. Vil du ind på kortet, eller se byen først?';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let figure = null;
let asking = null;

function sheetHref() {
  const known = document.querySelector('use[href*="gade.svg"]')?.getAttribute('href');
  return known ? known.split('#')[0] : 'assets/gade.svg?v=2';
}

function picture() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 120 160');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `${sheetHref()}#herold`);
  svg.append(use);
  return svg;
}

export function mountHerald() {
  if (figure?.isConnected) return figure;
  const strip = document.querySelector('.gade-strip');
  if (!strip) return null;
  let layer = strip.querySelector('.by-figurer');
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'by-figurer';
    strip.append(layer);
  }
  figure = document.createElement('button');
  figure.type = 'button';
  figure.className = 'by-herold';
  figure.setAttribute('aria-label', 'Herolden: Spørg ham igen');
  figure.append(picture());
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
