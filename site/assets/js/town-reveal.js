const ENTERED = 'bmo-by';
const SETTLE_MS = 720;
const CASTLE_MS = 900;
const MIN_UP_AT = 1300;
const WALK_SPEED = 0.32;
const SETTLE_PX = 3;
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta'];

const root = document.documentElement;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function fade(node, from, to, duration, delay = 0) {
  return node.animate([{ opacity: from }, { opacity: to }], {
    duration,
    delay,
    easing: 'ease-out',
    fill: 'backwards',
  });
}

function lightUp(house, delay) {
  const glow = document.createElement('i');
  glow.className = 'velk-glut';
  house.append(glow);
  return glow.animate([{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0.55 }], {
    duration: 900,
    delay,
    easing: 'ease-out',
    fill: 'both',
  });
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
  try {
    localStorage.setItem(ENTERED, '1');
  } catch {}
  root.classList.remove('velkomst', 'velk-port', 'velk-rejs', 'velk-gaar');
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

export async function playReveal(walk) {
  const section = document.querySelector('.gade');
  const walker = section?.querySelector('.bollenaut');
  if (!section || !walker || !walk) return;
  const animations = [];
  const track = animation => {
    animations.push(animation);
    return animation;
  };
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
    const width = section.clientWidth;
    const ground = parseFloat(getComputedStyle(section.querySelector('.gade-jord')).height) || 100;
    const houses = [...section.querySelectorAll('.univers-kort > li')].filter(house => {
      const box = house.getBoundingClientRect();
      return box.right > 0 && box.left < width;
    });
    const stagger = Math.min(240, 1100 / Math.max(houses.length, 1));
    houses.forEach((house, index) => {
      const lift = house.getBoundingClientRect().height + ground + 30;
      const delay = 150 + index * stagger;
      track(
        house.animate(
          [
            { translate: `0 ${lift}px` },
            { translate: '0 -16px', offset: 0.72 },
            { translate: '0 0' },
          ],
          {
            duration: index ? SETTLE_MS : CASTLE_MS,
            delay,
            easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)',
            fill: 'backwards',
          },
        ),
      );
      track(lightUp(house, delay + 450));
    });
    const lamps = [...section.querySelectorAll('.gade-pynt .lygte')];
    lamps.forEach(lamp => {
      const box = lamp.getBoundingClientRect();
      const rank = Math.min(
        houses.length,
        Math.max(0, Math.round((box.left / width) * houses.length)),
      );
      track(fade(lamp, 0, 1, 500, 400 + rank * stagger));
    });
    const lastAt = 150 + Math.max(houses.length - 1, 0) * stagger + SETTLE_MS;
    const skyline = section.querySelector('.gade-skyline');
    if (skyline) track(fade(skyline, 0, 1, 900, 100));
    for (const backdrop of section.querySelectorAll('.gade-bagby, .gade-havn'))
      track(fade(backdrop, 0, 1, 900, 250));
    for (const selector of [
      '.gade-mellem',
      '.gade-pynt',
      '.gade-forgrund',
      '.gade > p',
      '.gade-pil',
    ]) {
      const node = section.querySelector(selector);
      if (node) track(fade(node, 0, 1, 700, Math.max(MIN_UP_AT, lastAt - 300)));
    }
    const clouds = [...section.querySelectorAll('.velk-sky')];
    clouds.forEach((cloud, index) => {
      const side = index % 2 ? 1 : -1;
      track(
        cloud.animate(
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
        ),
      );
    });
    const scene = section.querySelector('.velk-scene');
    if (scene)
      track(
        scene.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 400,
          delay: 450,
          fill: 'forwards',
        }),
      );
    const finishing = (async () => {
      await Promise.all([sleep(Math.max(MIN_UP_AT, lastAt)), walk.arrived]);
      await sleep(300);
    })();
    await Promise.race([finishing, skipping]);
  }
  stopListening();
  if (skipped) {
    walk.finish();
    animations.forEach(animation => animation.finish());
  }
  cleanup(section, animations);
  if (skipped && !reduced()) {
    const quiet = event => {
      event.stopPropagation();
      event.preventDefault();
    };
    addEventListener('click', quiet, true);
    setTimeout(() => removeEventListener('click', quiet, true), 450);
  }
}
