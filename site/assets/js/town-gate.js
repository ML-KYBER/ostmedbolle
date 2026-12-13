import { askToCount } from './counter-npc.js';
import { consentChoice } from './consent.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const RECHECK_MS = 1500;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let figure = null;
let recheck = 0;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function sheetHref() {
  const known = document.querySelector('use[href*="gade.svg"]')?.getAttribute('href');
  return known ? known.split('#')[0] : 'assets/gade.svg?v=2';
}

function symbol(id, box, className) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  if (className) svg.setAttribute('class', className);
  svg.setAttribute('viewBox', box);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `${sheetHref()}#${id}`);
  svg.append(use);
  return svg;
}

function barrier(className) {
  const holder = el('div', className);
  holder.append(symbol('bom-post', '0 0 240 160'), symbol('bom-arm', '0 0 240 160', 'bom-arm'));
  holder.setAttribute('aria-hidden', 'true');
  return holder;
}

function streetLayer() {
  const strip = document.querySelector('.gade-strip');
  if (!strip) return null;
  let layer = strip.querySelector('.by-figurer');
  if (!layer) {
    layer = el('div', 'by-figurer');
    strip.append(layer);
  }
  return layer;
}

function geometry(section, walker) {
  const width = section.clientWidth;
  const walkerWidth = walker.getBoundingClientRect().width;
  const logo = document.querySelector('main > .logo');
  const crest = logo ? logo.offsetTop + logo.offsetHeight : 90;
  const height = innerHeight;
  const cap = width <= 480 ? (height <= 640 ? 0.5 : 0.62) : 0.45;
  let tall = Math.min(walkerWidth * 1.55, 230, Math.max(height * (1 - cap) - 40 - crest, 60));
  const room = width - 24 - walkerWidth;
  if (tall * 2.2 > room) tall = Math.max(room / 2.2, 70);
  const left = (width - (walkerWidth + tall * 2.2)) / 2;
  const home = walker.getBoundingClientRect();
  return {
    width,
    walkerWidth,
    tall,
    barrierX: left + walkerWidth + tall * 0.02,
    taellerX: left + walkerWidth + tall * 1.44,
    stopX: left + walkerWidth / 2,
    homeX: home.left + home.width / 2,
  };
}

function buildScene(section, plan) {
  const layer = el('div', 'velk-scene');
  layer.style.setProperty('--tk', `${plan.tall.toFixed(1)}px`);
  layer.style.setProperty('--bx', `${plan.barrierX.toFixed(1)}px`);
  layer.style.setProperty('--tx', `${plan.taellerX.toFixed(1)}px`);
  const bom = barrier('vp-bom');
  const taeller = el('div', 'vp-taeller');
  taeller.append(symbol('taeller', '0 0 120 160'));
  layer.append(bom, taeller);
  const clouds = el('div', 'velk-skyer');
  clouds.setAttribute('aria-hidden', 'true');
  for (let index = 1; index <= 9; index++)
    clouds.append(symbol(index % 2 ? 'sky-1' : 'sky-2', '0 0 200 90', `velk-sky k${index}`));
  const plaza = el('div', 'velk-plads');
  section.append(clouds, plaza, layer);
  return { layer, bom, taeller };
}

function glide(walker, from, to, duration, walking, rise = 0) {
  const frames = [
    { translate: `calc(-50% + ${from}px) ${-rise}px` },
    { translate: `calc(-50% + ${to}px) ${-rise}px` },
  ];
  if (walking) walker.classList.add('gaar');
  const animation = walker.animate(frames, {
    duration: reduced() ? 0 : duration,
    easing: 'cubic-bezier(0.4, 0, 0.3, 1)',
    fill: 'forwards',
  });
  animation.finished.then(
    () => walker.classList.remove('gaar'),
    () => {},
  );
  return animation;
}

async function raise(section, walker, standX) {
  let box = null;
  for (let tries = 0; tries < 40 && !box; tries++) {
    box = document.querySelector('.dialogue');
    if (!box) await sleep(50);
  }
  const state = { lift: 0 };
  if (!box) return state;
  const ground = parseFloat(getComputedStyle(section.querySelector('.gade-jord')).height) || 100;
  let first = true;
  const fit = () => {
    if (!box.isConnected || box.classList.contains('ud')) return;
    const bottom = parseFloat(getComputedStyle(box).bottom) || 12;
    const top = innerHeight - bottom - box.offsetHeight;
    const feet = innerHeight - ground + 4;
    const lift = Math.max(0, Math.round(feet - (top - 8)));
    if (lift === state.lift && !first) return;
    section.style.setProperty('--velk-lift', `${lift}px`);
    walker.animate(
      [
        { translate: `calc(-50% + ${standX}px) ${-state.lift}px` },
        { translate: `calc(-50% + ${standX}px) ${-lift}px` },
      ],
      {
        duration: reduced() ? 0 : first ? 800 : 300,
        easing: 'cubic-bezier(0.5, 0, 0.2, 1)',
        fill: 'forwards',
      },
    );
    state.lift = lift;
    first = false;
  };
  fit();
  const refit = event => event.detail?.element === box && fit();
  const release = event => {
    if (event.detail?.element !== box) return;
    document.removeEventListener('dialogue:resize', refit);
    document.removeEventListener('dialogue:close', release);
  };
  document.addEventListener('dialogue:resize', refit);
  document.addEventListener('dialogue:close', release);
  return state;
}

export async function playGate() {
  const section = document.querySelector('.gade');
  const walker = section?.querySelector('.bollenaut');
  if (!section || !walker) return null;
  const plan = geometry(section, walker);
  const { bom, taeller } = buildScene(section, plan);
  const toStop = plan.stopX - plan.homeX;
  const away = plan.width + plan.walkerWidth - plan.homeX;
  const walkIn = glide(walker, -plan.walkerWidth - plan.homeX, toStop, 1700, true);
  const skip = () => walkIn.finish();
  addEventListener('keydown', skip, true);
  addEventListener('pointerdown', skip, true);
  await walkIn.finished.catch(() => {});
  removeEventListener('keydown', skip, true);
  removeEventListener('pointerdown', skip, true);
  walker.classList.remove('gaar');
  if (!reduced()) {
    await sleep(450);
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
    await sleep(500);
  }
  let answer = consentChoice();
  let lifted = Promise.resolve({ lift: 0 });
  if (answer) {
    if (!reduced()) {
      await taeller.animate(
        [{ rotate: '0deg' }, { rotate: '-7deg' }, { rotate: '6deg' }, { rotate: '0deg' }],
        {
          duration: 700,
        },
      ).finished;
    }
  } else {
    const asking = askToCount();
    lifted = raise(section, walker, toStop);
    answer = await asking;
  }
  const stage = await lifted;
  bom.classList.add('oppe');
  await sleep(reduced() ? 0 : 900);
  const through = glide(walker, toStop, away, 1900, true, stage.lift);
  const hurry = () => through.finish();
  addEventListener('keydown', hurry, true);
  addEventListener('pointerdown', hurry, true);
  await through.finished.catch(() => {});
  removeEventListener('keydown', hurry, true);
  removeEventListener('pointerdown', hurry, true);
  walker.classList.remove('gaar');
  return answer ?? null;
}

function stepAway() {
  const gone = figure;
  figure = null;
  clearInterval(recheck);
  document.querySelector('.by-bom[data-tael]')?.remove();
  if (!gone) return;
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
  figure = el('button', 'by-taeller');
  figure.type = 'button';
  figure.setAttribute('aria-label', 'Tælleren: Må vi tælle med?');
  figure.append(symbol('taeller', '0 0 120 160'), el('span', 'taeller-boble', 'Må vi tælle med?'));
  figure.firstElementChild.setAttribute('aria-hidden', 'true');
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

export const standByGate = () => stand();

export function setupCounter() {
  stand();
  import('./herald.js').then(module => module.mountHerald()).catch(() => {});
}

export async function counterSpeaks() {
  for (let tries = 0; tries < 20 && document.querySelector('.bollenaut.gaar'); tries++)
    await sleep(400);
  if (consentChoice()) return null;
  return ask();
}
