import { wait } from '../core/timing.js';
import { askToCount } from './counter.js';
import { consentChoice } from '../privacy/consent.js';
import { make } from '../core/elements.js';
import { reduced, streetLayer, townSymbol } from './figures.js';

const RECHECK_MS = 1500;

let figure = null;
let recheck = 0;

function barrier() {
  const holder = make('div', 'by-bom');
  holder.append(
    townSymbol('bom-post', { viewBox: '0 0 240 160' }),
    townSymbol('bom-arm', { viewBox: '0 0 240 160', class: 'bom-arm' }),
  );
  holder.setAttribute('aria-hidden', 'true');
  return holder;
}

function stepAway() {
  const gone = figure;
  figure = null;
  clearInterval(recheck);
  document.querySelector('.by-bom')?.remove();
  if (!gone) return;
  gone.querySelector('.taeller-boble')?.remove();
  if (reduced()) return gone.remove();
  gone
    .animate(
      [
        { rotate: '0deg' },
        { rotate: '-8deg', offset: 0.25 },
        { rotate: '0deg', offset: 0.5 },
        { translate: '-30vw 0', opacity: 0 },
      ],
      {
        duration: 1400,
        easing: 'ease-in-out',
      },
    )
    .finished.then(
      () => gone.remove(),
      () => gone.remove(),
    );
}

async function ask() {
  const answer = await askToCount();
  if (answer) stepAway();
  return answer;
}

function stand() {
  const layer = streetLayer();
  if (!layer || figure || consentChoice()) return;
  figure = make('button', 'by-taeller');
  figure.type = 'button';
  figure.setAttribute('aria-label', 'Tælleren: Må vi tælle med?');
  figure.append(
    townSymbol('taeller', { viewBox: '0 0 120 160' }),
    make('span', 'taeller-boble', 'Må vi tælle med?'),
  );
  figure.addEventListener('click', () => ask());
  layer.append(barrier(), figure);
  if (!reduced())
    figure.animate(
      [
        { opacity: 0, scale: 0.7 },
        { opacity: 1, scale: 1 },
      ],
      {
        duration: 400,
        easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)',
      },
    );
  recheck = setInterval(() => {
    if (consentChoice()) stepAway();
  }, RECHECK_MS);
}

export const standByGate = stand;

export function setupCounter() {
  stand();
  import('./herald.js').then(module => module.mountHerald()).catch(() => {});
}

export async function counterSpeaks() {
  for (let tries = 0; tries < 20 && document.querySelector('.bollenaut.gaar'); tries++)
    await wait(400);
  if (consentChoice()) return null;
  return ask();
}
