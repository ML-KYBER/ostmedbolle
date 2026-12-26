import { make } from './elements.js';
import { clamp } from './numbers.js';
import { wait } from './timing.js';

const root = document.documentElement;

const lightUp = glow =>
  glow.animate(
    [
      { opacity: 0, scale: 0.3, rotate: '0deg' },
      { opacity: 1, scale: 1, offset: 0.35 },
      { opacity: 1, offset: 0.7 },
      { opacity: 0, scale: 1.15, rotate: '50deg' },
    ],
    { delay: 350, duration: 2700, easing: 'ease-in-out' },
  );

const createStar = ([x, y]) => {
  const star = make('i', 'star');
  star.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  star.style.setProperty('--z', `${Math.round(6 + Math.random() * 12)}px`);
  star.style.animationDelay = `-${(Math.random() * 1.2).toFixed(2)}s`;
  return star;
};

const twinkle = (star, i, count) => {
  star.animate(
    [
      { scale: 0, rotate: '-90deg' },
      { scale: 1.35, rotate: '0deg', offset: 0.4 },
      { scale: 1, rotate: '0deg' },
    ],
    {
      delay: 900 + (i / count) * 1100 + Math.random() * 150,
      duration: 650,
      easing: 'cubic-bezier(.3,.7,.4,1)',
      fill: 'forwards',
    },
  );
  star.animate(
    { scale: [1, 0] },
    { delay: 3000 + i * 15, duration: 450, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' },
  );
};

const addStars = (sky, [centerX, centerY], downTo) => {
  const width = innerWidth;
  const height = innerHeight;
  const distance = ([x, y]) => Math.hypot(x - centerX, y - centerY);
  const spots = Array.from({ length: Math.round(clamp((width * height) / 50000, 10, 26)) }, () => [
    Math.random() * width,
    Math.random() * height * downTo,
  ]);
  spots.sort((first, second) => distance(first) - distance(second));
  spots.forEach((spot, i) => {
    const star = createStar(spot);
    sky.append(star);
    twinkle(star, i, spots.length);
  });
};

const turnOver = async (logo, { lift, depth }, swap) => {
  const flat = `${depth}translateY(0) rotateY(0deg)`;
  const onEdge = degrees => `${depth}translateY(${lift}) rotateY(${degrees}deg)`;
  const away = logo.animate(
    { transform: [flat, onEdge(90)] },
    { duration: 420, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards', composite: 'add' },
  );
  await away.finished;
  swap();
  const back = logo.animate(
    { transform: [onEdge(-90), flat] },
    { duration: 750, easing: 'cubic-bezier(.25,1.6,.45,1)', composite: 'add' },
  );
  away.cancel();
  await back.finished;
};

/** The button's answer to a click while the sky is already turning. */
export const shake = button =>
  button.animate(
    { rotate: ['0deg', '-16deg', '13deg', '-8deg', '0deg'] },
    { duration: 420, easing: 'ease-out' },
  );

/**
 * From day to night or back. The logo turns over and is the moon or the sun for a while, the sky lights up
 * behind it, the page changes its colours, and the logo turns back in its new dress.
 *
 * @param {object} turn
 * @param {boolean} turn.dark
 * @param {HTMLElement} turn.logo
 * @param {string} turn.nextLogo The picture to have ready before the logo turns back.
 * @param {HTMLElement} turn.orb The moon or the sun.
 * @param {string} turn.lift How high the logo goes while it turns.
 * @param {string} [turn.depth] A perspective, where the page has none of its own.
 * @param {number} [turn.glow] How wide the light is, in widths of the logo.
 * @param {number} [turn.starsDownTo] How far down the screen there are stars, from 0 to 1.
 * @param {() => unknown} turn.recolor
 */
export const turnSky = async ({
  dark,
  logo,
  nextLogo,
  orb,
  lift,
  depth = '',
  glow = 1,
  starsDownTo = 1,
  recolor,
}) => {
  const sky = make('div', dark ? 'sky' : 'sky am');
  const light = make('i', 'glow');
  const started = performance.now();
  const until = ms => wait(ms - (performance.now() - started));
  try {
    const box = logo.getBoundingClientRect();
    const center = [box.left + box.width / 2, box.top + box.height / 2];
    const picture = new Image();
    picture.src = nextLogo;
    sky.setAttribute('aria-hidden', 'true');
    sky.style.setProperty('--o', `${Math.round(box.width * glow)}px`);
    light.style.translate = `${center[0]}px ${center[1]}px`;
    sky.append(light);
    document.body.append(sky);
    root.classList.add(dark ? 'dusk' : 'dawn');
    lightUp(light);
    if (dark) addStars(sky, center, starsDownTo);
    setTimeout(() => root.classList.remove('dusk', 'dawn'), 3000);
    await turnOver(logo, { lift, depth }, () => logo.prepend(orb));
    await until(1600);
    const recolored = recolor();
    await until(2600);
    await Promise.race([picture.decode().catch(() => {}), wait(250)]);
    await turnOver(logo, { lift, depth }, () => orb.remove());
    await recolored;
  } finally {
    sky.remove();
    orb.remove();
    root.classList.remove('dusk', 'dawn');
  }
};
