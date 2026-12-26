import { currentStop } from './street.js';
import { stillLamps, watchMovers } from './pause.js';
import { pct } from './roof-frames.js';
import { MOTIONS } from './roof-motions.js';

const root = document.documentElement;
const WAITING = ['velkomst', 'velk-port', 'velk-rejs'];
const SETTLE_MS = 240;
const PASSING_PX_MS = 0.15;
const RECHECK_MS = 80;
const WIND_DOWN_MS = 2000;
const BLINK_MS = 420;

const partsOf = house => {
  const shadows = house.matches('.skyggeborg')
    ? house.parentElement.querySelectorAll('.skygge, .afgrund')
    : [];
  return [house, ...shadows]
    .flatMap(item => [...item.querySelectorAll('.lag use[href*="#tp-"]')])
    .map(use => ({ svg: use.parentElement, key: use.getAttribute('href').split('#tp-')[1] }));
};

const animate = (svg, { origin, frames, duration, delay = 0, easing = 'linear', loop }) => {
  const box = svg.viewBox.baseVal;
  if (origin)
    svg.style.transformOrigin = `${pct(origin[0] - box.x, box.width)} ${pct(origin[1] - box.y, box.height)}`;
  return svg.animate(typeof frames === 'function' ? frames(box) : frames, {
    duration,
    delay,
    easing,
    iterations: loop ? Infinity : 1,
  });
};

const createLights = awake => {
  let timer = 0;
  return {
    on(house) {
      const casino = house.querySelector('.h-kasino');
      if (!casino) return;
      casino.classList.add('blink');
      let step = 0;
      timer = setInterval(() => {
        if (!awake()) return;
        step = (step + 1) % 3;
        casino.classList.toggle('skift', step === 1);
        casino.classList.toggle('skift-to', step === 2);
      }, BLINK_MS);
    },
    off(place) {
      clearInterval(timer);
      place.querySelector('.h-kasino')?.classList.remove('blink', 'skift', 'skift-to');
    },
  };
};

const createRoofs = section => {
  const running = new Map();
  const winding = new WeakSet();
  const awake = () => section.classList.contains('vaagen');
  const wanted = svg => awake() && !svg.closest('.ude');
  const lights = createLights(awake);

  const keepGoing = animation => {
    animation.effect.updateTiming({ iterations: Infinity });
    animation.updatePlaybackRate(1);
    winding.delete(animation);
  };
  const start = (svg, motion) => {
    const animation = animate(svg, motion);
    if (!wanted(svg)) animation.pause();
    running.set(svg, animation);
    const done = () => running.get(svg) === animation && running.delete(svg);
    animation.addEventListener('finish', done);
    animation.addEventListener('cancel', done);
  };
  const windDown = animation => {
    const { currentIteration } = animation.effect.getComputedTiming();
    if (currentIteration == null) {
      animation.cancel();
      return;
    }
    animation.effect.updateTiming({ iterations: currentIteration + 1 });
    winding.add(animation);
    const left = animation.effect.getComputedTiming().endTime - animation.currentTime;
    if (left > WIND_DOWN_MS) animation.updatePlaybackRate(left / WIND_DOWN_MS);
  };

  return {
    play(house) {
      for (const { svg, key } of partsOf(house)) {
        const motion = MOTIONS[key];
        if (!motion) continue;
        const old = running.get(svg);
        if (!old) start(svg, motion);
        else if (motion.loop) keepGoing(old);
      }
      lights.on(house);
    },
    rest(house) {
      for (const { svg } of partsOf(house)) {
        const animation = running.get(svg);
        if (animation?.effect.getTiming().iterations === Infinity) windDown(animation);
      }
      lights.off(house);
    },
    doze() {
      for (const [svg, animation] of running) {
        const on = wanted(svg);
        if (on && animation.playState === 'paused') animation.play();
        else if (!on && animation.playState === 'running') animation.pause();
      }
    },
    passBy(node, out) {
      for (const [svg, animation] of running) {
        if (!node.contains(svg)) continue;
        if (!out) {
          if (wanted(svg) && animation.playState === 'paused') animation.play();
        } else if (winding.has(animation)) animation.cancel();
        else if (animation.playState === 'running') animation.pause();
      }
    },
    dispose() {
      for (const animation of running.values()) animation.cancel();
      running.clear();
      lights.off(section);
    },
  };
};

const createPace = () => {
  let seen = { p: 0, at: 0, pace: 0 };
  return {
    step(p) {
      const at = performance.now();
      const gap = at - seen.at;
      const now = gap > 0 && gap < 200 ? Math.abs(p - seen.p) / gap : 0;
      seen = { p, at, pace: seen.pace * 0.6 + now * 0.4 };
    },
    walking: () => performance.now() - seen.at < RECHECK_MS && seen.pace > PASSING_PX_MS,
  };
};

const ready = () => !WAITING.some(name => root.classList.contains(name));

const watchClass = (node, act) => {
  const watch = new MutationObserver(act);
  watch.observe(node, { attributes: true, attributeFilter: ['class'] });
  return watch;
};

export function setupRoofs({ section, calm }) {
  const list = section.querySelector('.univers-kort');
  if (!list || calm.matches) return { dispose() {} };
  const stops = [...list.querySelectorAll('.uk')];
  const houseAt = index => stops[index]?.closest('.univers-kort > li') || null;
  const roofs = createRoofs(section);
  const pace = createPace();
  let target = houseAt(currentStop());
  let active = null;
  let timer = 0;

  const leave = () => {
    if (active) roofs.rest(active);
    active = null;
  };
  const sync = () => {
    clearTimeout(timer);
    timer = 0;
    if (target === active) return;
    leave();
    if (!target || !ready()) return;
    if (pace.walking()) {
      timer = setTimeout(sync, RECHECK_MS);
      return;
    }
    active = target;
    roofs.play(active);
  };
  const onStep = event => {
    pace.step(event.detail.at);
    const house = houseAt(event.detail.stop);
    if (house === target) return;
    target = house;
    if (active !== house) leave();
    clearTimeout(timer);
    timer = setTimeout(sync, SETTLE_MS);
  };
  const watch = watchClass(root, () => target !== active && ready() && sync());
  const doze = watchClass(section, roofs.doze);
  const lamps = stillLamps(section);
  const movers = watchMovers(section.querySelector('.gade-strip') || list, roofs.passBy);
  section.addEventListener('street:step', onStep);
  timer = setTimeout(sync, SETTLE_MS);

  return {
    dispose() {
      clearTimeout(timer);
      watch.disconnect();
      doze.disconnect();
      movers.dispose();
      lamps.dispose();
      section.removeEventListener('street:step', onStep);
      roofs.dispose();
    },
  };
}
