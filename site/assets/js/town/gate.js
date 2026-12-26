import { wait } from '../core/timing.js';
import { askToCount } from './counter.js';
import { consentChoice } from '../privacy/consent.js';
import { make } from '../core/elements.js';
import { reduced, streetLayer, townSymbol } from './figures.js';
import { liftWalker, makeRoomForDialogue } from './gate-lift.js';
import { barrier, buildScene, planGate } from './gate-scene.js';
import { listenForSkip, march } from './reveal.js';

const RECHECK_MS = 1500;
const PASS_SHARE = 0.45;

let figure = null;
let recheck = 0;

function glide(walker, from, to, duration) {
  walker.classList.add('gaar');
  document.documentElement.classList.add('velk-gaar');
  const animation = walker.animate(
    [{ translate: `calc(-50% + ${from}px) 0` }, { translate: `calc(-50% + ${to}px) 0` }],
    {
      duration: reduced() ? 0 : duration,
      easing: 'cubic-bezier(0.4, 0, 0.3, 1)',
      fill: 'forwards',
    },
  );
  animation.finished.then(
    () => walker.classList.remove('gaar'),
    () => {},
  );
  return animation;
}

function stepAside(taeller) {
  taeller.animate(
    [
      { translate: '0 0', opacity: 1 },
      { translate: '0 -10px', opacity: 1, offset: 0.3 },
      { translate: '30px 0', opacity: 0 },
    ],
    { duration: reduced() ? 0 : 700, easing: 'ease-in-out', fill: 'forwards' },
  );
}

async function walkToGate(walker, from, to) {
  const walk = glide(walker, from, to, 1700);
  const skip = () => walk.finish();
  addEventListener('keydown', skip, true);
  addEventListener('pointerdown', skip, true);
  await walk.finished.catch(() => {});
  removeEventListener('keydown', skip, true);
  removeEventListener('pointerdown', skip, true);
  walker.classList.remove('gaar');
}

async function greet(taeller) {
  await wait(450);
  taeller.animate(
    [
      { translate: '0 0' },
      { translate: '0 -10px' },
      { translate: '0 0' },
      { translate: '0 -6px' },
      { translate: '0 0' },
    ],
    { duration: 420, easing: 'ease-out' },
  );
  await wait(500);
}

export async function playGate() {
  const section = document.querySelector('.gade');
  const walker = section?.querySelector('.bollenaut');
  if (!section || !walker) return null;
  const plan = planGate(section, walker);
  const entry = -plan.walkerWidth - plan.homeX;
  const known = consentChoice();
  if (known) {
    buildScene(section, plan, false);
    return {
      answer: known,
      proceed: () => march(section, walker, entry, plan.homeX * PASS_SHARE),
    };
  }
  const { bom, taeller } = buildScene(section, plan, true);
  const toStop = plan.stopX - plan.homeX;
  await walkToGate(walker, entry, toStop);
  if (!reduced()) await greet(taeller);
  const asking = askToCount();
  const lifted = makeRoomForDialogue(section, walker);
  const answer = await asking;
  const stage = await lifted;
  let rushed = false;
  let wake = () => {};
  const waking = new Promise(resolve => (wake = resolve));
  const stopListening = listenForSkip(() => {
    rushed = true;
    wake();
  });
  section.style.setProperty('--velk-lift', '0px');
  if (stage.lift) liftWalker(walker, stage.lift, 0, 800);
  bom.classList.add('oppe');
  stepAside(taeller);
  await Promise.race([wait(reduced() ? 0 : 900), waking]);
  stopListening();
  return {
    answer: answer ?? null,
    proceed: () => {
      const walk = march(section, walker, toStop, plan.passX);
      if (rushed) {
        walk.finish();
        walk.skipped = true;
      }
      return walk;
    },
  };
}

function stepAway() {
  const gone = figure;
  figure = null;
  clearInterval(recheck);
  document.querySelector('.by-bom[data-tael]')?.remove();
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
  layer.append(barrier('by-bom'), figure);
  layer.querySelector('.by-bom').setAttribute('data-tael', '');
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
