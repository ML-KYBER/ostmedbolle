import { setupPassers } from './street-passers.js';
import { setupPigeons } from './street-pigeons.js';
import { setupCat } from './street-cat.js';
import { setupWind } from './street-wind.js';
import { setupFeel } from './street-feel.js';

const root = document.documentElement;
const QUIET = ['jagt', 'husintro', 'fra-hus-ud'];
const TIMED = ['cykel', 'maage', 'vind', 'saet'];

const createWorld = ({ section, strip, walker, busy, calm }) => {
  const list = strip.querySelector('.univers-kort');
  const land = list.querySelector('.skygge');
  const lawn = list.querySelector('.park');
  const steps = new Set();
  const rests = new Set();
  const wakes = new Set();
  const sizes = new Set();
  const doors = new Set();
  let stale = true;
  let width = 0;
  let home = 0;
  let unit = 0;
  let ground = 0;
  let end = 0;
  let park = [0, 1];
  let at = 0;
  let left = 0;
  let stop = -1;
  let walking = walker.classList.contains('gaar');

  const measure = () => {
    stale = false;
    width = section.clientWidth;
    const share = parseFloat(getComputedStyle(section).getPropertyValue('--gaa')) / 100 || 0.3;
    home = width * share;
    unit = list.querySelector('.hus')?.offsetWidth || 240;
    ground = section.clientHeight - (section.querySelector('.gade-jord')?.offsetHeight || 100);
    end = land ? land.offsetLeft : strip.scrollWidth;
    park = lawn ? [lawn.offsetLeft, lawn.offsetWidth] : [-1e6, 1];
  };
  const sized = name => () => {
    if (stale) measure();
    return { width, home, unit, ground, end, park }[name];
  };
  const live = () => section.classList.contains('vaagen') && !document.hidden && !calm.matches;
  let awake = live();

  const onStep = event => {
    if (stale) measure();
    left = event.detail.sx;
    at = event.detail.p + home;
    stop = event.detail.index;
    for (const fn of steps) fn();
  };
  const onResize = () => {
    stale = true;
    for (const fn of sizes) fn();
  };
  const onDoor = event => {
    if (event.target.closest?.('.uk')) for (const fn of doors) fn();
  };
  const onLive = () => {
    const now = live();
    if (now === awake) return;
    awake = now;
    for (const fn of wakes) fn(now);
  };
  const feet = new MutationObserver(() => {
    const now = walker.classList.contains('gaar');
    if (now === walking) return;
    walking = now;
    if (now) return;
    for (const fn of rests) fn();
  });
  feet.observe(walker, { attributes: true, attributeFilter: ['class'] });
  const eyes = new MutationObserver(onLive);
  eyes.observe(section, { attributes: true, attributeFilter: ['class'] });
  section.addEventListener('gade:skridt', onStep);
  list.addEventListener('click', onDoor, true);
  addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onLive);
  calm.addEventListener('change', onLive);

  return {
    section,
    strip,
    list,
    walker,
    live,
    quiet: () =>
      live() &&
      !busy() &&
      !QUIET.some(name => root.classList.contains(name)) &&
      !section.classList.contains('disko') &&
      !list.querySelector(':scope > .ind'),
    width: sized('width'),
    unit: sized('unit'),
    ground: sized('ground'),
    end: sized('end'),
    park: sized('park'),
    left: () => (stale ? strip.scrollLeft : left),
    far: x => x < left - width / 2 || x > left + width * 1.5,
    walkerAt: () => at,
    walkerOn: () => at - left,
    stop: () => stop,
    walking: () => walking,
    spot(node, share = 0.5) {
      const box = node.getBoundingClientRect();
      return box.left + box.width * share - strip.getBoundingClientRect().left + strip.scrollLeft;
    },
    onStep: fn => steps.add(fn),
    onRest: fn => rests.add(fn),
    onLive: fn => wakes.add(fn),
    onResize: fn => sizes.add(fn),
    onDoor: fn => doors.add(fn),
    dispose() {
      feet.disconnect();
      eyes.disconnect();
      section.removeEventListener('gade:skridt', onStep);
      list.removeEventListener('click', onDoor, true);
      removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onLive);
      calm.removeEventListener('change', onLive);
    },
  };
};

export function setupLife(ctx) {
  const { section, strip, calm } = ctx;
  if (calm.matches || !strip.querySelector('.univers-kort')) return { dispose() {} };
  const world = createWorld(ctx);
  const sprite =
    section.querySelector('use[href*="kvarter.svg"]')?.getAttribute('href').split('#')[0] ||
    'assets/kvarter.svg';
  const things = {
    ...setupPassers(world, sprite),
    ...setupPigeons(world),
    ...setupCat(world),
    ...setupWind(world),
    ...setupFeel(world, ctx.lag),
  };
  const onAsk = event => {
    const name = event.detail;
    if (TIMED.includes(name) ? world.quiet() : world.live()) things[name]?.show?.();
  };
  section.addEventListener('gade:liv', onAsk);
  return {
    dispose() {
      section.removeEventListener('gade:liv', onAsk);
      for (const thing of Object.values(things)) thing.dispose();
      world.dispose();
    },
  };
}
