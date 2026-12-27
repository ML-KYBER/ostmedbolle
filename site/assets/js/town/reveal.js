import { clamp } from '../core/numbers.js';
import { wait } from '../core/timing.js';
import { make } from '../core/elements.js';
import { storage } from '../core/storage.js';
import { reduced } from './figures.js';

const ENTERED = 'bmo-by';
const SETTLE_MS = 720;
const CASTLE_MS = 900;
const MIN_UP_AT = 1300;
const WALK_SPEED = 0.32;
const SETTLE_PX = 3;
const LAST_UP = [
  '.gade-mellem',
  '.gade-pynt',
  '.gade-forgrund',
  '.gade > p',
  '.gade-pil.venstre',
  '.gade-pil.hoejre',
];
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta'];

const root = document.documentElement;

function fade(node, from, to, duration, delay = 0) {
  return node.animate([{ opacity: from }, { opacity: to }], {
    duration,
    delay,
    easing: 'ease-out',
    fill: 'backwards',
  });
}

function lightUp(house, delay) {
  const glow = make('i', 'velk-glut');
  house.append(glow);
  return glow.animate([{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0.55 }], {
    duration: 900,
    delay,
    easing: 'ease-out',
    fill: 'both',
  });
}

export function enterTown() {
  storage.set(ENTERED, '1');
  root.classList.remove('velkomst', 'velk-port', 'velk-rejs', 'velk-gaar');
}

function cleanup(section, animations) {
  for (const animation of animations) animation.cancel();
  section.style.removeProperty('--velk-lift');
  section
    .querySelectorAll('.velk-skyer, .velk-scene, .velk-plads, .velk-glut')
    .forEach(node => node.remove());
  const walker = section.querySelector('.bollenaut');
  walker?.getAnimations().forEach(animation => animation.cancel());
  walker?.classList.remove('gaar');
  section.querySelector('.velk-boller')?.remove();
  enterTown();
}

export function listenForSkip(onSkip) {
  const skip = event => {
    if (event.type === 'keydown' && MODIFIERS.includes(event.key)) return;
    event.preventDefault?.();
    event.stopPropagation();
    onSkip();
  };
  addEventListener('keydown', skip, true);
  addEventListener('pointerdown', skip, true);
  return () => {
    removeEventListener('keydown', skip, true);
    removeEventListener('pointerdown', skip, true);
  };
}

export function march(section, walker, from, passX) {
  const duration = reduced() ? 0 : Math.max(900, Math.abs(from) / WALK_SPEED);
  walker.classList.add('gaar');
  root.classList.add('velk-gaar');
  const move = walker.animate(
    [{ translate: `calc(-50% + ${from}px) 0` }, { translate: 'calc(-50% + 0px) 0' }],
    { duration, easing: 'cubic-bezier(0.4, 0, 0.3, 1)', fill: 'forwards' },
  );
  let watching = true;
  const passed = new Promise(resolve => {
    const watch = () => {
      const box = walker.getBoundingClientRect();
      const left = section.getBoundingClientRect().left;
      if (!watching || box.left + box.width / 2 - left >= passX) return resolve();
      requestAnimationFrame(watch);
    };
    watch();
    move.finished.then(resolve, resolve);
  });
  const arrived = move.finished.then(
    async () => {
      watching = false;
      walker.classList.remove('gaar');
      if (reduced()) return;
      await walker.animate(
        [
          { transform: 'translateY(0)' },
          { transform: `translateY(${SETTLE_PX}px)`, offset: 0.4 },
          { transform: 'translateY(0)' },
        ],
        { duration: 320, easing: 'ease-out' },
      ).finished;
    },
    () => {},
  );
  return {
    passed,
    arrived,
    skipped: false,
    finish: () => {
      watching = false;
      move.finish();
      walker.classList.remove('gaar');
    },
  };
}

const raiseHouses = (houses, ground, stagger) =>
  houses.flatMap((house, index) => {
    const lift = house.getBoundingClientRect().height + ground + 30;
    const delay = 150 + index * stagger;
    const rise = house.animate(
      [{ translate: `0 ${lift}px` }, { translate: '0 -16px', offset: 0.72 }, { translate: '0 0' }],
      {
        duration: index ? SETTLE_MS : CASTLE_MS,
        delay,
        easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)',
        fill: 'backwards',
      },
    );
    return [rise, lightUp(house, delay + 450)];
  });

const lightLamps = (section, width, count, stagger) =>
  [...section.querySelectorAll('.gade-pynt .lygte')].map(lamp => {
    const { left } = lamp.getBoundingClientRect();
    const rank = clamp(Math.round((left / width) * count), 0, count);
    return fade(lamp, 0, 1, 500, 400 + rank * stagger);
  });

const showBackdrop = (section, lastAt) => {
  const show = (node, duration, delay) => fade(node, 0, 1, duration, delay);
  return [
    show(section.querySelector('.gade-skyline'), 900, 100),
    ...[...section.querySelectorAll('.gade-bagby, .gade-havn')].map(node => show(node, 900, 250)),
    ...LAST_UP.map(selector =>
      show(section.querySelector(selector), 700, Math.max(MIN_UP_AT, lastAt - 300)),
    ),
  ];
};

const partClouds = (section, width) =>
  [...section.querySelectorAll('.velk-sky')].map((cloud, index) => {
    const side = index % 2 ? 1 : -1;
    return cloud.animate(
      [
        { translate: '0 0', opacity: 0.97 },
        { translate: `${side * width * 0.45}px -6px`, opacity: 0.8, offset: 0.45 },
        { translate: `${side * width * 0.9}px -10px`, opacity: 0 },
      ],
      {
        duration: 1200,
        delay: index * 50,
        easing: 'cubic-bezier(0.4, 0, 0.7, 0.5)',
        fill: 'forwards',
      },
    );
  });

const fadeScene = section => {
  const scene = section.querySelector('.velk-scene');
  if (!scene) return [];
  return [
    scene.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 400,
      delay: 450,
      fill: 'forwards',
    }),
  ];
};

const raiseTown = section => {
  const width = section.clientWidth;
  const ground = parseFloat(getComputedStyle(section.querySelector('.gade-jord')).height) || 100;
  const houses = [...section.querySelectorAll('.univers-kort > li')].filter(house => {
    const box = house.getBoundingClientRect();
    return box.right > 0 && box.left < width;
  });
  const stagger = Math.min(240, 1100 / Math.max(houses.length, 1));
  const lastAt = 150 + Math.max(houses.length - 1, 0) * stagger + SETTLE_MS;
  return {
    upAt: Math.max(MIN_UP_AT, lastAt),
    animations: [
      ...raiseHouses(houses, ground, stagger),
      ...lightLamps(section, width, houses.length, stagger),
      ...showBackdrop(section, lastAt),
      ...partClouds(section, width),
      ...fadeScene(section),
    ],
  };
};

const swallowClicks = () => {
  const quiet = event => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', quiet, true);
  setTimeout(() => removeEventListener('click', quiet, true), 450);
};

export async function playReveal(walk) {
  const section = document.querySelector('.gade');
  if (!section?.querySelector('.bollenaut') || !walk) return;
  let animations = [];
  let skipped = walk.skipped;
  let skipNow = () => {};
  const skipping = new Promise(resolve => (skipNow = resolve));
  const stopListening = listenForSkip(() => {
    skipped = true;
    walk.finish();
    skipNow();
  });
  if (skipped) skipNow();
  await Promise.race([walk.passed, skipping]);
  if (!skipped) {
    section.style.setProperty('--velk-lift', '0px');
    root.classList.add('velk-rejs');
  }
  if (!skipped && reduced()) skipped = true;
  if (!skipped) {
    const town = raiseTown(section);
    animations = town.animations;
    const standing = Promise.all([wait(town.upAt), walk.arrived]).then(() => wait(300));
    await Promise.race([standing, skipping]);
  }
  stopListening();
  if (skipped) {
    walk.finish();
    animations.forEach(animation => animation.finish());
  }
  cleanup(section, animations);
  if (skipped && !reduced()) swallowClicks();
}
