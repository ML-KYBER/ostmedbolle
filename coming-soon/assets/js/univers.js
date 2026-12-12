import { copenhagenToday } from '../../jul/doors.js';
import { state } from './state.js';
import { setupGade } from './gade.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const DURATION = 1000;
const clamp = value => Math.min(1, Math.max(0, value));

const doorSticker = () => {
  const { month, day } = copenhagenToday();
  if (month !== 12) return '';
  return day >= 25 ? 'Alle låger er åbne' : `Låge ${day} er åben`;
};

const addSticker = () => {
  const text = doorSticker();
  const card = document.querySelector('.uk.syl');
  if (!text || !card) return;
  const sticker = document.createElement('i');
  sticker.className = 'laage';
  sticker.setAttribute('aria-hidden', 'true');
  sticker.textContent = text;
  card.append(sticker);
};

const lift = [
  { opacity: 1, transform: 'translateY(0) scale(1)' },
  { opacity: 0, transform: 'translateY(-5vh) scale(0.965)', visibility: 'hidden', offset: 0.55 },
  { opacity: 0, transform: 'translateY(-9vh) scale(0.94)', visibility: 'hidden' },
];
const rise = [
  { opacity: 0, transform: 'translateY(2.5rem)' },
  { opacity: 1, transform: 'translateY(0)' },
];

const setupHint = (section, go) => {
  const hint = document.querySelector('a.ned');
  if (!hint) return;
  const heading = section.querySelector('#univers-h');
  if (heading) heading.tabIndex = -1;
  hint.addEventListener('click', event => {
    event.preventDefault();
    if (!go?.()) section.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth' });
    heading?.focus({ preventScroll: true });
  });
};

const setupMotto = section => {
  const footer = document.querySelector('footer');
  if (!footer) return;
  let frame = 0;
  const check = () => {
    frame = 0;
    footer.classList.toggle('stil', section.getBoundingClientRect().top < innerHeight * 0.6);
  };
  const ask = () => {
    if (!frame) frame = requestAnimationFrame(check);
  };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  check();
};

const privacyShown = () =>
  state.privacyOpen ||
  document.documentElement.classList.contains('privat-ind') ||
  document.documentElement.classList.contains('privat-ud') ||
  document.querySelector('dialog:modal') !== null;

export function setupUnivers() {
  const main = document.querySelector('main');
  const section = document.querySelector('.univers');
  if (!main || !section) return;
  addSticker();
  setupGade(section);
  setupMotto(section);
  if (!main.animate || reduced.matches) return setupHint(section);
  const hero = [...main.children];
  const head = [...section.querySelectorAll(':scope > h2, :scope > p')];
  const cards = [...section.querySelectorAll('.univers-kort > li')];
  const live = new Map();
  const track = (element, frames) => {
    let animation = live.get(element);
    if (!animation) {
      animation = element.animate(frames, { duration: DURATION, fill: 'both', easing: 'linear' });
      animation.pause();
      live.set(element, animation);
    }
    return animation;
  };
  const pinned = new Set();
  const dropAll = () => {
    for (const animation of live.values()) animation.cancel();
    live.clear();
  };
  let frame = 0;
  const update = () => {
    frame = 0;
    if (main.inert || main.hidden) return;
    if (privacyShown()) return dropAll();
    const progress = clamp(scrollY / ((main.offsetHeight || innerHeight) * 0.72));
    if (progress <= 0) return dropAll();
    for (const element of hero) track(element, lift).currentTime = progress * DURATION;
    head.forEach((element, index) => {
      track(element, rise).currentTime = clamp((progress - 0.12 - index * 0.08) / 0.4) * DURATION;
    });
    cards.forEach((element, index) => {
      track(element, rise).currentTime = pinned.has(element)
        ? DURATION
        : clamp((progress - 0.28 - index * 0.03) / 0.4) * DURATION;
    });
  };
  const ask = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  const firstLink = section.querySelector('a[href], button');
  section.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !event.shiftKey || event.target !== firstLink) return;
    dropAll();
    scrollTo(0, 0);
  });
  section.addEventListener('focusin', event => {
    const card = event.target.closest('.univers-kort > li');
    if (!card) return;
    pinned.add(card);
    const animation = live.get(card);
    if (animation) animation.currentTime = DURATION;
  });
  section.addEventListener('focusout', event => {
    const card = event.target.closest('.univers-kort > li');
    if (card) pinned.delete(card);
  });
  const watcher = new MutationObserver(ask);
  watcher.observe(main, { attributes: true, attributeFilter: ['inert', 'hidden'] });
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  update();
  setupGlide(main, section, update);
}

const GLIDE = 1100;
const ease = t => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const inside = (event, selector) =>
  event.target instanceof Element && event.target.closest(selector);

const setupGlide = (main, section, update) => {
  const root = document.documentElement;
  const busy = () =>
    state.mode !== 'idle' ||
    state.introPlaying ||
    ['playing', 'in-space', 'deep', 'kort'].some(name => root.classList.contains(name));
  const active = () => !main.inert && !main.hidden && !busy() && !privacyShown();
  const target = () =>
    Math.round(
      Math.min(section.getBoundingClientRect().top + scrollY, root.scrollHeight - innerHeight),
    );
  let frame = 0;
  let ended = 0;
  const finish = now => {
    frame = 0;
    ended = now;
    root.classList.remove('glider');
  };
  const stop = () => {
    if (!frame) return;
    cancelAnimationFrame(frame);
    finish(performance.now());
  };
  const glide = to => {
    stop();
    const from = scrollY;
    if (Math.abs(to - from) < 2) return;
    root.classList.add('glider');
    const start = performance.now();
    const step = now => {
      const t = Math.min(1, (now - start) / GLIDE);
      scrollTo(0, from + (to - from) * ease(t));
      update();
      if (t < 1) frame = requestAnimationFrame(step);
      else finish(now);
    };
    frame = requestAnimationFrame(step);
  };
  const move = (down, up) => {
    const y = scrollY;
    const end = target();
    if (down && y < end - 2) return (glide(end), true);
    if (up && y > 2 && y <= end + 2) return (glide(0), true);
    return false;
  };
  let input = 0;
  let held = false;
  let wheel = 0;
  let swipe = null;
  addEventListener(
    'wheel',
    event => {
      const now = performance.now();
      const burst = now - wheel < 160;
      wheel = input = now;
      swipe = null;
      if (!active() || event.ctrlKey || inside(event, 'dialog, .nyhed, .privat')) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (frame || (burst && now - ended < 900)) return event.preventDefault();
      if (move(event.deltaY > 0, event.deltaY < 0)) event.preventDefault();
    },
    { passive: false },
  );
  addEventListener('keydown', event => {
    input = performance.now();
    swipe = null;
    if (!active() || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey)
      return;
    if (inside(event, 'input, textarea, select, [contenteditable], dialog, .nyhed')) return;
    const space = event.key === ' ' && !inside(event, 'a, button, summary');
    const down =
      event.key === 'ArrowDown' || event.key === 'PageDown' || (space && !event.shiftKey);
    const up = event.key === 'ArrowUp' || event.key === 'PageUp' || (space && event.shiftKey);
    if (!down && !up) return;
    if (frame || move(down, up)) event.preventDefault();
  });
  const grab = () => {
    held = true;
    input = performance.now();
    stop();
  };
  const release = () => {
    held = false;
    input = performance.now();
  };
  addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse') return;
    swipe = null;
    grab();
  });
  addEventListener('pointerup', event => event.pointerType === 'mouse' && release());
  addEventListener(
    'touchstart',
    event => {
      const touch = event.touches[0];
      swipe = { x: touch.clientX, y: touch.clientY, way: 0 };
      grab();
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    event => {
      const touch = event.touches[0];
      if (!swipe || !touch) return;
      const dx = touch.clientX - swipe.x;
      const dy = touch.clientY - swipe.y;
      swipe.way = Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx) ? -Math.sign(dy) : 0;
    },
    { passive: true },
  );
  addEventListener('touchend', release, { passive: true });
  addEventListener('touchcancel', release, { passive: true });
  let lastY = scrollY;
  let direction = 0;
  let settle = 0;
  addEventListener(
    'scroll',
    () => {
      if (scrollY !== lastY) direction = Math.sign(scrollY - lastY);
      lastY = scrollY;
      clearTimeout(settle);
      settle = setTimeout(() => {
        if (frame || held || !active() || performance.now() - input > 1500) return;
        const way = swipe ? swipe.way : direction;
        move(way > 0, way < 0);
      }, 160);
    },
    { passive: true },
  );
  const marker = document.createElement('i');
  marker.className = 'snap-top';
  marker.setAttribute('aria-hidden', 'true');
  document.body.prepend(marker);
  const sync = () => root.classList.toggle('snap', active());
  const watcher = new MutationObserver(sync);
  watcher.observe(main, { attributes: true, attributeFilter: ['inert', 'hidden'] });
  watcher.observe(root, { attributes: true, attributeFilter: ['class'] });
  sync();
  setupHint(section, () => active() && (glide(target()), true));
};
