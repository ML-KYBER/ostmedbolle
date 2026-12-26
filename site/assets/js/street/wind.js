import { randomBetween } from '../core/random.js';

const EVERY = [11, 19];
const FIRST = [5, 9];
const SWEEP_MS = 1500;
const QUICK = 1.7;
const QUICK_MS = 1900;
const WINDY = /#tp-[a-z]+-(flag|banner|fane|kringle|roeg)/;

const turn = (...steps) =>
  steps.map((deg, i) => ({
    transform: `rotate(${deg}deg)`,
    ...(i < steps.length - 1 && { easing: 'ease-in-out' }),
  }));

const THINGS = [
  ['.liv.krone', turn(0, 1.8, -0.9, 0.5, 0), 3200],
  ['.ting.gran', turn(0, 1.1, -0.5, 0.3, 0), 3200],
  ['.ting.ampel', turn(0, 6, -4, 2.4, -1, 0), 3000],
];

export function setupWind(world) {
  const { strip, list } = world;
  const blown = new Map();
  let quick = [];
  let timer = 0;
  let lull = 0;
  let reeds = null;

  const gather = () =>
    (reeds = THINGS.flatMap(([selector, frames, duration]) =>
      [...strip.querySelectorAll(selector)].map(el => ({
        el,
        frames,
        duration,
        x: world.spot(el),
      })),
    ));

  const endless = run =>
    run.playState === 'running' && run.effect.getTiming().iterations === Infinity;
  const loops = () =>
    [...(list.querySelectorAll('.uk')[world.stop()]?.querySelectorAll('.lag use') || [])]
      .filter(use => WINDY.test(use.getAttribute('href')))
      .flatMap(use => use.parentElement.getAnimations())
      .filter(endless);
  const calm = () => {
    clearTimeout(lull);
    for (const run of quick)
      if (run.playState !== 'idle' && run.effect.getTiming().iterations === Infinity)
        run.updatePlaybackRate(1);
    quick = [];
  };
  const hurry = () => {
    quick = loops();
    for (const run of quick) run.updatePlaybackRate(QUICK);
    lull = setTimeout(calm, QUICK_MS);
  };
  const gust = () => {
    const left = world.left();
    const width = world.width();
    for (const reed of reeds || gather()) {
      if (reed.x < left - 40 || reed.x > left + width + 40 || reed.el.getAnimations().length)
        continue;
      const run = reed.el.animate(reed.frames, {
        duration: reed.duration,
        delay: ((reed.x - left) / width) * SWEEP_MS,
      });
      blown.set(run, reed.x);
      const done = () => blown.delete(run);
      run.finished.then(done, done);
    }
    calm();
    lull = setTimeout(hurry, (world.walkerOn() / width) * SWEEP_MS);
  };
  const still = () => {
    calm();
    for (const run of [...blown.keys()]) run.cancel();
  };
  const prune = () => {
    for (const [run, x] of [...blown]) if (world.far(x)) run.cancel();
  };
  const arm = wait => {
    clearTimeout(timer);
    timer = world.live() ? setTimeout(tick, wait) : 0;
  };
  const tick = () => {
    timer = 0;
    if (!world.live()) return;
    if (!world.quiet() || world.walking()) return arm(2000);
    gust();
    arm(randomBetween(...EVERY) * 1000);
  };

  world.onLive(on => (on ? arm(randomBetween(...FIRST) * 1000) : (clearTimeout(timer), still())));
  world.onResize(() => (reeds = null));
  world.onStep(prune);
  world.onDoor(still);
  arm(randomBetween(...FIRST) * 1000);

  return {
    vind: {
      show: gust,
      dispose() {
        clearTimeout(timer);
        still();
      },
    },
  };
}
