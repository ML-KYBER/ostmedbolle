const ENTERED = 'bmo-by';
const SETTLE_MS = 720;
const CASTLE_MS = 900;
const MIN_DROP_AT = 1300;
const DROP_MS = 650;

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

function dust(section, x, y) {
  const layer = document.createElement('div');
  layer.className = 'velk-stoev';
  layer.setAttribute('aria-hidden', 'true');
  const puffs = [];
  for (let index = 0; index < 6; index++) {
    const puff = document.createElement('i');
    puff.style.left = `${x - 7}px`;
    puff.style.top = `${y - 14}px`;
    layer.append(puff);
    const side = index % 2 ? 1 : -1;
    puffs.push(
      puff.animate(
        [
          { translate: '0 0', scale: 0.4, opacity: 0.9 },
          {
            translate: `${side * (22 + index * 9)}px ${-6 - (index % 3) * 8}px`,
            scale: 1.3,
            opacity: 0,
          },
        ],
        { duration: 650, easing: 'ease-out', fill: 'both' },
      ),
    );
  }
  section.append(layer);
  return puffs;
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
    .querySelectorAll('.velk-skyer, .velk-scene, .velk-plads, .velk-stoev, .velk-glut')
    .forEach(node => node.remove());
  section.querySelector('.bollenaut')?.classList.remove('velk-falder', 'gaar');
  section.querySelector('.velk-boller')?.remove();
  try {
    localStorage.setItem(ENTERED, '1');
  } catch {}
  root.classList.remove('velkomst', 'velk-port', 'velk-rejs');
}

export async function playReveal() {
  const section = document.querySelector('.gade');
  const walker = section?.querySelector('.bollenaut');
  if (!section || !walker) return;
  const animations = [];
  const track = animation => {
    animations.push(animation);
    return animation;
  };
  walker.getAnimations().forEach(animation => animation.cancel());
  section.style.setProperty('--velk-lift', '0px');
  root.classList.add('velk-rejs');
  if (reduced()) return cleanup(section, animations);
  const width = section.clientWidth;
  const ground = parseFloat(getComputedStyle(section.querySelector('.gade-jord')).height) || 100;
  const houses = [...section.querySelectorAll('.univers-kort > li')].filter(house => {
    const box = house.getBoundingClientRect();
    return box.right > 0 && box.left < width;
  });
  const stagger = Math.min(240, 1100 / Math.max(houses.length, 1));
  houses.forEach((house, index) => {
    const lift = house.getBoundingClientRect().height + ground + 30;
    const delay = 250 + index * stagger;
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
    track(fade(lamp, 0, 1, 500, 500 + rank * stagger));
  });
  const lastAt = 250 + Math.max(houses.length - 1, 0) * stagger + SETTLE_MS;
  for (const selector of ['.gade-skyline']) {
    const node = section.querySelector(selector);
    if (node) track(fade(node, 0, 1, 900, 200));
  }
  for (const selector of ['.gade-pynt', '.gade-forgrund', '.gade > p', '.gade-pil']) {
    const node = section.querySelector(selector);
    if (node) track(fade(node, 0, 1, 700, Math.max(MIN_DROP_AT, lastAt - 300)));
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
    track(scene.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }));
  const dropAt = Math.max(MIN_DROP_AT, lastAt - 150);
  let over = false;
  const finishing = (async () => {
    await sleep(dropAt);
    if (over) return;
    const home = walker.getBoundingClientRect();
    const distance = home.bottom + home.height + 40;
    walker.classList.add('velk-falder');
    const fall = track(
      walker.animate(
        [
          { translate: `-50% ${-distance}px`, scale: '1 1' },
          { translate: '-50% 0', scale: '1 1', offset: 0.7 },
          { translate: '-50% 0', scale: '1.28 0.7', offset: 0.82 },
          { translate: '-50% 0', scale: '0.94 1.1', offset: 0.92 },
          { translate: '-50% 0', scale: '1 1' },
        ],
        { duration: DROP_MS + 330, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'backwards' },
      ),
    );
    setTimeout(
      () => !over && dust(section, home.left + home.width / 2, home.bottom).forEach(track),
      DROP_MS * 0.82,
    );
    await fall.finished.catch(() => {});
    await sleep(500);
  })();
  let skipped = false;
  let skipNow = () => {};
  const skipping = new Promise(resolve => (skipNow = resolve));
  const skip = event => {
    if (event.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    event.preventDefault?.();
    event.stopPropagation();
    skipped = true;
    skipNow();
  };
  addEventListener('keydown', skip, true);
  addEventListener('pointerdown', skip, true);
  await Promise.race([finishing, skipping]);
  over = true;
  removeEventListener('keydown', skip, true);
  removeEventListener('pointerdown', skip, true);
  if (skipped) animations.forEach(animation => animation.finish());
  cleanup(section, animations);
  if (skipped) {
    const quiet = event => {
      event.stopPropagation();
      event.preventDefault();
    };
    addEventListener('click', quiet, true);
    setTimeout(() => removeEventListener('click', quiet, true), 450);
  }
}
