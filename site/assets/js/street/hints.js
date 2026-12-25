import { currentStop } from './street.js';
import { storage } from '../core/utils.js';
import { obstacleBoxes, clash } from './obstacles.js';

const KEY = 'bmo-by-vink';
const TICK = 300;
const SHOWN = 8000;
const IDLE = { hop: 1300, gaa: 1500, ind: 1800 };
const ORDER = ['hop', 'gaa', 'ind'];
const FOCUSED = 'a, button, summary, input, textarea, select';

const read = () => {
  try {
    const value = JSON.parse(storage.get(KEY));
    return value && typeof value === 'object' ? value : {};
  } catch (error) {
    return {};
  }
};

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const cap = (text, className = 'tast') => make('kbd', className, text);

const content = (name, touch) => {
  if (name === 'hop')
    return touch
      ? [make('span', 'pil-op', '↑'), make('span', '', 'Swipe op')]
      : [cap('mellemrum', 'tast bred')];
  if (name === 'gaa')
    return touch ? [make('span', 'pil-sid', '↔'), make('span', '', 'Swipe')] : [cap('←'), cap('→')];
  return [cap('Enter', 'tast bred')];
};

export function setupHints({ section, walker, busy, coarse, calm }) {
  const done = read();
  const expired = {};
  const bubble = make('div', 'by-vink');
  bubble.setAttribute('aria-hidden', 'true');
  section.append(bubble);
  const ground = section.querySelector('.gade-jord');
  let showing = '';
  let since = 0;
  let moved = performance.now();
  let lastP = NaN;
  let travel = 0;
  let timer = 0;

  const wanted = () =>
    ORDER.filter(
      name =>
        !done[name] &&
        !expired[name] &&
        (name !== 'hop' || !calm.matches) &&
        (name !== 'ind' || !coarse.matches),
    );

  const besideWalker = (view, w, h) => {
    const man = walker.getBoundingClientRect();
    const unit = walker.offsetHeight || 100;
    const floor = ground ? ground.getBoundingClientRect().top : man.bottom;
    const topAt = lift => floor - lift * unit - h;
    return [
      ...[0.45, 0.9, 1.35, 1.8, 2.25].flatMap(lift => [
        [man.left - 10 - w, topAt(lift), 'is-right'],
        [man.right + 10, topAt(lift), 'is-left'],
      ]),
      [man.left + man.width / 2 - w / 2, man.top - h - 8, 'is-down'],
      ...[0.45, 0.9].map(lift => [view.left + 8, topAt(lift), 'is-right']),
    ];
  };
  const besideCheese = (view, w, h) => {
    const slice = section.querySelector('.skive[data-ost="gate"]')?.getBoundingClientRect();
    if (!slice) return null;
    const cy = slice.top + slice.height / 2;
    const cx = slice.left + slice.width / 2;
    const tuck = Math.max(view.left + 8, slice.right - w);
    return [
      [slice.left - 8 - w, cy - h / 2, 'is-right'],
      [cx - w / 2, slice.top - 10 - h, 'is-down'],
      [slice.right + 8, cy - h / 2, 'is-left'],
      [cx - w / 2, slice.bottom + 10, 'is-up'],
      [tuck, slice.bottom + 10, 'is-up', cx - tuck],
      [tuck, slice.top - 10 - h, 'is-down', cx - tuck],
    ];
  };
  const besideArrow = (view, w, h) => {
    const arrow = section.querySelector('.gade-pil.hoejre')?.getBoundingClientRect();
    if (!arrow?.width) return null;
    return [
      [arrow.right - w, arrow.top - 10 - h, 'is-down'],
      [arrow.left - 10 - w, arrow.top + arrow.height / 2 - h / 2, 'is-right'],
      ...besideWalker(view, w, h),
    ];
  };
  const optionsFor = { hop: besideCheese, gaa: besideArrow, ind: besideWalker };

  const spot = (name, w, h) => {
    const view = section.getBoundingClientRect();
    const blocks = obstacleBoxes(section);
    for (const el of document.querySelectorAll('footer .mini, footer .motto')) {
      const box = el.getBoundingClientRect();
      if (box.width > 1) blocks.push({ l: box.left, r: box.right, t: box.top, b: box.bottom });
    }
    const fits = (l, t) => {
      const box = { l, r: l + w, t, b: t + h };
      return (
        l >= view.left + 4 &&
        box.r <= view.right - 4 &&
        t >= view.top + 4 &&
        box.b <= view.bottom - 4 &&
        !clash(box, blocks, 3)
      );
    };
    const options = optionsFor[name](view, w, h);
    if (!options) return null;
    for (const [l, t, side, tail] of options) if (fits(l, t)) return { l, t, side, tail };
    return null;
  };

  const hide = () => {
    if (!showing) return;
    showing = '';
    bubble.classList.remove('vist');
  };
  const show = name => {
    if (showing === name) return true;
    bubble.replaceChildren(...content(name, coarse.matches));
    bubble.dataset.vink = name;
    const place = spot(name, bubble.offsetWidth, bubble.offsetHeight);
    if (!place) return false;
    const view = section.getBoundingClientRect();
    bubble.style.setProperty('--x', `${(place.l - view.left).toFixed(0)}px`);
    bubble.style.setProperty('--y', `${(place.t - view.top).toFixed(0)}px`);
    bubble.dataset.side = place.side;
    if (place.tail === undefined) bubble.style.removeProperty('--hale');
    else bubble.style.setProperty('--hale', `${place.tail.toFixed(0)}px`);
    showing = name;
    since = performance.now();
    bubble.classList.add('vist');
    return true;
  };

  const use = name => {
    if (done[name]) return;
    moved = performance.now();
    done[name] = 1;
    storage.set(KEY, JSON.stringify(done));
    if (showing === name) hide();
    if (!wanted().length) dispose();
  };

  const evaluate = () => {
    if (busy() || section.classList.contains('spil-kort')) return hide();
    const now = performance.now();
    if (showing && now - since > SHOWN) {
      expired[showing] = true;
      hide();
      moved = now;
      if (!wanted().length) return dispose();
    }
    if (showing && now - moved < 400) return hide();
    const name = wanted()[0];
    if (!name) return;
    if (name === 'ind' && currentStop() < 0) return;
    if (showing === name) return;
    if (now - moved < IDLE[name]) return;
    show(name);
  };

  const onStep = event => {
    const { p } = event.detail;
    if (Number.isNaN(lastP)) lastP = p;
    const gap = Math.abs(p - lastP);
    if (gap <= 0.5) return;
    lastP = p;
    travel += gap;
    moved = performance.now();
    if (travel > 40) use('gaa');
  };
  const onKey = event => {
    if ((event.key !== 'Enter' && event.key !== 'ArrowDown') || busy()) return;
    const { target } = event;
    if (!(target instanceof Element && target.closest(FOCUSED))) use('ind');
  };
  const onClick = event => {
    if (event.target.closest('.uk')) use('ind');
  };

  section.addEventListener('gade:skridt', onStep);
  addEventListener('keydown', onKey);
  section.querySelector('.univers-kort').addEventListener('click', onClick);
  timer = setInterval(() => document.hidden || evaluate(), TICK);

  function dispose() {
    clearInterval(timer);
    section.removeEventListener('gade:skridt', onStep);
    removeEventListener('keydown', onKey);
    section.querySelector('.univers-kort')?.removeEventListener('click', onClick);
    bubble.remove();
  }

  return { use, dispose };
}
