import { currentStop } from './gade.js';
import { stillLamps, watchMovers } from './street-pause.js';

const root = document.documentElement;
const WAITING = ['velkomst', 'velk-port', 'velk-rejs'];
const SETTLE_MS = 240;
const PASSING_PX_MS = 0.15;
const RECHECK_MS = 80;
const WIND_DOWN_MS = 2000;

const pct = (value, size) => `${((value / size) * 100).toFixed(3)}%`;
const soft = frames =>
  frames.map((frame, i) => (i < frames.length - 1 ? { ...frame, easing: 'ease-in-out' } : frame));
const turn = (...steps) => soft(steps.map(deg => ({ transform: `rotate(${deg}deg)` })));
const lift =
  (...steps) =>
  vb =>
    soft(steps.map(dy => ({ transform: dy ? `translateY(${pct(dy, vb.height)})` : 'none' })));

const twinkle = soft([
  { transform: 'none', opacity: 1 },
  { transform: 'scale(0.35) rotate(45deg)', opacity: 0.45 },
  { transform: 'none', opacity: 1 },
]);
const drift = vb => [
  { opacity: 1, transform: 'none', easing: 'ease-in' },
  { opacity: 0, transform: `translateY(${pct(-30, vb.height)}) scale(1.4)`, offset: 0.62 },
  {
    opacity: 0,
    transform: `translateY(${pct(10, vb.height)}) scale(0.5)`,
    offset: 0.63,
    easing: 'ease-out',
  },
  { opacity: 1, transform: 'none' },
];
const wave = soft([
  { transform: 'none' },
  { transform: 'skewY(-6deg) scaleX(0.9)', offset: 0.35 },
  { transform: 'skewY(4deg) scaleX(0.97)', offset: 0.7 },
  { transform: 'none' },
]);
const hop = vb => [
  { transform: 'none', easing: 'ease-out' },
  { transform: `translateY(${pct(-7, vb.height)})`, offset: 0.12, easing: 'ease-in' },
  { transform: 'none', offset: 0.24 },
  { transform: 'none' },
];
const thump = [
  { transform: 'none' },
  { transform: 'scale(1.12)', offset: 0.16 },
  { transform: 'none' },
];
const glow = (low = 0.4) => soft([{ opacity: 1 }, { opacity: low }, { opacity: 1 }]);
const flicker = soft([
  { opacity: 1 },
  { opacity: 0.5, offset: 0.3 },
  { opacity: 0.9, offset: 0.45 },
  { opacity: 0.6, offset: 0.7 },
  { opacity: 1 },
]);
const pop = vb => [
  { opacity: 0, transform: `translateY(${pct(4, vb.height)}) scale(0.4)` },
  { opacity: 1, transform: 'none', offset: 0.35 },
  { opacity: 0, transform: `translateY(${pct(-16, vb.height)}) scale(1.3)` },
];
const flap = vb =>
  soft([
    { transform: 'none' },
    { transform: `translateY(${pct(-6, vb.height)}) scaleX(0.62)` },
    { transform: 'none' },
  ]);
const notch = soft([
  { transform: 'none' },
  { transform: 'none', offset: 0.35 },
  { transform: 'rotate(5deg)', offset: 0.45 },
  { transform: 'rotate(5deg)', offset: 0.6 },
  { transform: 'rotate(-4deg)', offset: 0.72 },
  { transform: 'rotate(-4deg)', offset: 0.86 },
  { transform: 'none' },
]);
const hoist = vb =>
  soft([
    { transform: 'none' },
    { transform: 'none', offset: 0.2 },
    { transform: `translateY(${pct(-60, vb.height)})`, offset: 0.45 },
    { transform: `translateY(${pct(-60, vb.height)})`, offset: 0.75 },
    { transform: 'none' },
  ]);
const slide = shift =>
  soft([
    { transform: 'none' },
    { transform: 'none', offset: 0.15 },
    { transform: `translateX(${shift}%)`, offset: 0.4 },
    { transform: `translateX(${shift}%)`, offset: 0.65 },
    { transform: 'none', offset: 0.9 },
    { transform: 'none' },
  ]);
const flip = [
  { transform: 'none' },
  { transform: 'none', offset: 0.44 },
  { transform: 'scaleY(0.06)', offset: 0.5 },
  { transform: 'none', offset: 0.56 },
  { transform: 'none' },
];
const WINDOW_X = [0, -20.75, -44.69, -65.44];
const WINDOW_Y = [0, 0.84, 1.66, 2.5];
const rollDown = (() => {
  const frames = [];
  const lap = 1 / 3;
  for (let l = 0; l < 3; l++) {
    const start = l * lap;
    const at = i => `translate(${WINDOW_X[i]}%, ${WINDOW_Y[i] + l * 10}%) rotate(${i * -150}deg)`;
    frames.push({ offset: start, opacity: 0, transform: at(0) });
    frames.push({ offset: start + 0.03, opacity: 1, transform: at(0), easing: 'ease-in-out' });
    for (let i = 1; i < 4; i++) {
      frames.push({ offset: start + 0.03 + i * 0.07, opacity: 1, transform: at(i) });
      if (i < 3) {
        frames.push({
          offset: start + 0.06 + i * 0.07,
          opacity: 1,
          transform: at(i),
          easing: 'ease-in-out',
        });
      }
    }
    frames.push({ offset: start + 0.3, opacity: 0, transform: at(3) });
  }
  frames.push({ offset: 1, opacity: 0, transform: 'translate(-65.44%, 22.5%) rotate(-450deg)' });
  return frames;
})();
const reel = (spin, cycle = 7000) => ({
  k: [
    { transform: 'translateY(-88.889%)', easing: 'cubic-bezier(0.12, 0.62, 0.22, 1)' },
    { transform: 'none', offset: spin / cycle },
    { transform: 'none' },
  ],
  d: cycle,
  loop: true,
});

const MOTION = {
  'boers-viser-m': { o: [160, 169], k: turn(0, 1080), d: 2600 },
  'boers-viser-t': { o: [160, 169], k: turn(0, 360), d: 2600 },
  'boers-klokke': { o: [212, 555], k: turn(0, 9, 0, -7, 0), d: 2200, loop: true },
  'boers-ticker': {
    k: [{ transform: 'none' }, { transform: 'translateX(-50%)' }],
    d: 9000,
    loop: true,
  },
  'galaksen-planeter': {
    o: [-19, 421],
    k: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
    d: 24000,
    loop: true,
  },
  'galaksen-kuppel': { o: [160, 196], k: notch, d: 9000, loop: true },
  'galaksen-kikkert': { o: [176, 142], k: turn(0, -4, 0, 3, 0), d: 6400, loop: true },
  'galaksen-glimt-1': { o: [90, 140], k: twinkle, d: 1500, loop: true },
  'galaksen-glimt-2': { o: [112, 82], k: twinkle, d: 1500, delay: 380, loop: true },
  'galaksen-glimt-3': { o: [236, 156], k: twinkle, d: 1500, delay: 760, loop: true },
  'galaksen-glimt-4': { o: [272, 172], k: twinkle, d: 1500, delay: 1140, loop: true },
  'taarnet-flag': { o: [160, 20], k: wave, d: 1700, loop: true },
  'taarnet-bolle': { o: [264.7, 187.5], k: rollDown, d: 10800, loop: true },
  'indeks-fane': { o: [160, 28], k: turn(0, 12, -5, 9, 0), d: 4200, loop: true },
  'indeks-kurv': { o: [160, 118], k: hoist, d: 6000, loop: true },
  'regnskab-bjaelke': { o: [160, 10.4], k: turn(0, 7, 0, -7, 0), d: 4000, loop: true },
  'regnskab-skaal-v': { o: [122.6, 10.4], k: lift(0, -4.6, 0, 4.6, 0), d: 4000, loop: true },
  'regnskab-skaal-h': { o: [197.4, 10.4], k: lift(0, 4.6, 0, -4.6, 0), d: 4000, loop: true },
  'regnskab-kugler-1': { o: [122.6, 121], k: slide(18.75), d: 5200, loop: true },
  'regnskab-kugler-2': { o: [211.3, 134], k: slide(-21.875), d: 5200, delay: 1300, loop: true },
  'bydel-flag-1': { o: [86, 22], k: wave, d: 1500, loop: true },
  'bydel-flag-2': { o: [160, 22], k: wave, d: 1500, delay: 200, loop: true },
  'bydel-flag-3': { o: [234, 22], k: wave, d: 1500, delay: 400, loop: true },
  'bydel-banner-1': { o: [86, 114], k: turn(0, 2.5, 0, -2.5, 0), d: 3600, loop: true },
  'bydel-banner-2': { o: [160, 114], k: turn(0, 2.5, 0, -2.5, 0), d: 3600, delay: 300, loop: true },
  'bydel-banner-3': { o: [234, 114], k: turn(0, 2.5, 0, -2.5, 0), d: 3600, delay: 600, loop: true },
  'bydel-tal-v': { o: [90, 391], k: flip, d: 4200, loop: true },
  'bydel-tal-h': { o: [160, 391], k: flip, d: 4200, delay: 350, loop: true },
  'bydel-fakkel-v': { k: flicker, d: 1300, loop: true },
  'bydel-fakkel-h': { k: flicker, d: 1500, delay: 400, loop: true },
  'bag-roeg-1': { o: [340, -10], k: drift, d: 3200, loop: true },
  'bag-roeg-2': { o: [350, -31], k: drift, d: 3200, delay: 1070, loop: true },
  'bag-roeg-3': { o: [362, -57], k: drift, d: 3200, delay: 2140, loop: true },
  'bag-kringle': { o: [-26, 208], k: turn(0, 6, 0, -6, 0), d: 3000, loop: true },
  'bag-ovn': { k: flicker, d: 1700, loop: true },
  'horoskop-top': {
    o: [160, 19],
    k: soft([
      { transform: 'none' },
      { transform: 'rotate(45deg) scale(1.3)' },
      { transform: 'rotate(90deg)' },
    ]),
    d: 2600,
    loop: true,
  },
  'horoskop-maane': { o: [95, 130.5], k: turn(0, -9, 0, 7, 0), d: 5200, loop: true },
  'horoskop-glimt-1': { o: [236, 136], k: twinkle, d: 1500, loop: true },
  'horoskop-glimt-2': { o: [216, 108], k: twinkle, d: 1500, delay: 500, loop: true },
  'horoskop-glimt-3': { o: [262, 154], k: twinkle, d: 1500, delay: 1000, loop: true },
  'horoskop-hvirvel': {
    o: [125, 456],
    k: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
    d: 12000,
    e: 'steps(12)',
    loop: true,
  },
  'tek-plade': {
    o: [160, 116],
    k: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
    d: 1800,
    loop: true,
  },
  'tek-pickup': { o: [212, 72], k: turn(0, 3, 0, -2, 0), d: 3600, loop: true },
  'tek-bas-v': { o: [-18, 301], k: thump, d: 520, e: 'ease-out', loop: true },
  'tek-bas-h': { o: [338, 301], k: thump, d: 520, e: 'ease-out', loop: true },
  'tek-lys-v': { o: [62, 45], k: turn(0, -12, 0, 10, 0), d: 2600, loop: true },
  'tek-lys-h': { o: [258, 45], k: turn(0, 12, 0, -10, 0), d: 2600, loop: true },
  'kasino-rulle-1': reel(1300),
  'kasino-rulle-2': reel(1700),
  'kasino-rulle-3': reel(2100),
  'borg-kompas': {
    o: [300, 392],
    k: soft([
      { transform: 'rotate(0deg)' },
      { transform: 'rotate(740deg)', offset: 0.5 },
      { transform: 'rotate(705deg)', offset: 0.72 },
      { transform: 'rotate(727deg)', offset: 0.88 },
      { transform: 'rotate(720deg)' },
    ]),
    d: 2800,
  },
  'borg-pin-1': { k: hop, d: 3200, loop: true },
  'borg-pin-2': { k: hop, d: 3200, delay: 170, loop: true },
  'borg-pin-3': { k: hop, d: 3200, delay: 340, loop: true },
  'borg-pin-4': { k: hop, d: 3200, delay: 510, loop: true },
  'borg-pin-5': { k: hop, d: 3200, delay: 680, loop: true },
  'borg-sol': {
    o: [586, 356],
    k: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(30deg)' }],
    d: 2400,
    loop: true,
  },
  'borg-solbolle': { o: [586, 394], k: turn(0, -4, 0, 4, 0), d: 3600, loop: true },
  'borg-solur': {
    o: [586, 470.4],
    k: soft([
      { transform: 'none' },
      { transform: 'rotate(72deg)', offset: 0.39 },
      { transform: 'none' },
    ]),
    d: 5200,
    loop: true,
  },
  'borg-orm-1': { k: lift(0, -3, 0, 3, 0), d: 2400, loop: true },
  'borg-orm-2': { k: lift(0, -3, 0, 3, 0), d: 2400, delay: 180, loop: true },
  'borg-orm-3': { k: lift(0, -3, 0, 3, 0), d: 2400, delay: 360, loop: true },
  'borg-orm-4': { k: lift(0, -3, 0, 3, 0), d: 2400, delay: 540, loop: true },
  'kiosk-hjelm': { o: [120, 60], k: turn(0, -3, 0, 3, 0), d: 4200, loop: true },
  'kiosk-hat': {
    o: [195, 273],
    k: vb =>
      soft([
        { transform: 'none' },
        { transform: `translateY(${pct(-10, vb.height)}) rotate(-16deg)`, offset: 0.3 },
        { transform: `translateY(${pct(-10, vb.height)}) rotate(-16deg)`, offset: 0.65 },
        { transform: 'none' },
      ]),
    d: 1500,
    delay: 300,
  },
  'skygge-glod': { k: glow(), d: 2600, loop: true },
  'skygge-runer': {
    k: soft([{ opacity: 0.35 }, { opacity: 1 }, { opacity: 0.35 }]),
    d: 3000,
    delay: 400,
    loop: true,
  },
  'skygge-lanterne': { o: [104, 236], k: turn(0, 9, 0, -9, 0), d: 3400, loop: true },
  'skygge-bobler': { o: [470, 366], k: pop, d: 1600, loop: true },
  'skygge-glod-1': { o: [330, 300], k: drift, d: 3600, loop: true },
  'skygge-glod-2': { o: [520, 310], k: drift, d: 3600, delay: 1200, loop: true },
  'skygge-glod-3': { o: [720, 300], k: drift, d: 3600, delay: 2400, loop: true },
  'skygge-flagermus-1': { o: [380, 150], k: flap, d: 640, loop: true },
  'skygge-flagermus-2': { o: [640, 110], k: flap, d: 560, delay: 150, loop: true },
  'skyggeborg-vinduer-1': { k: flicker, d: 2600, loop: true },
  'skyggeborg-vinduer-2': { k: flicker, d: 3100, delay: 500, loop: true },
  'skyggeborg-linse': {
    o: [480, 330],
    k: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
    d: 6000,
    loop: true,
  },
  'skyggeborg-noeglehul': { k: glow(0.3), d: 1800, loop: true },
  'skyggeborg-flag-1': { o: [386, 236], k: turn(0, 4, 0, -4, 0), d: 3000, loop: true },
  'skyggeborg-flag-2': { o: [574, 236], k: turn(0, -4, 0, 4, 0), d: 3000, delay: 300, loop: true },
  'skyggeborg-sider': { k: lift(0, -9, 0, 9, 0), d: 4200, loop: true },
  'skyggeborg-pen': { o: [480, 6], k: twinkle, d: 1600, loop: true },
  'skyggeborg-glod': { k: glow(0.35), d: 2200, delay: 300, loop: true },
  'afgrund-revner': { k: glow(0.45), d: 2800, delay: 200, loop: true },
  'afgrund-hule': { k: glow(0.55), d: 2000, loop: true },
  'afgrund-glod-1': { o: [150, 300], k: drift, d: 3600, loop: true },
  'afgrund-glod-2': { o: [490, 302], k: drift, d: 3600, delay: 1200, loop: true },
  'afgrund-glod-3': { o: [760, 296], k: drift, d: 3600, delay: 2400, loop: true },
  'afgrund-flagermus-1': { o: [340, 156], k: flap, d: 600, loop: true },
  'afgrund-flagermus-2': { o: [880, 187], k: flap, d: 680, delay: 200, loop: true },
};

export function setupRoofs({ section, calm }) {
  const list = section.querySelector('.univers-kort');
  if (!list || calm.matches) return { dispose() {} };
  const stops = [...list.querySelectorAll('.uk')];
  const owner = stop => stop?.closest('.univers-kort > li') || null;
  const running = new Map();
  const winding = new WeakSet();
  let target = owner(stops[currentStop()]);
  let active = null;
  let timer = 0;
  let blink = 0;
  let seen = { p: 0, at: 0, pace: 0 };

  const parts = li =>
    [
      li,
      ...(li.matches('.skyggeborg') ? li.parentElement.querySelectorAll('.skygge, .afgrund') : []),
    ]
      .filter(Boolean)
      .flatMap(item => [...item.querySelectorAll('.lag use[href*="#tp-"]')])
      .map(use => ({
        svg: use.parentElement,
        key: use.getAttribute('href').split('#tp-')[1],
      }));

  const play = li => {
    for (const { svg, key } of parts(li)) {
      const motion = MOTION[key];
      if (!motion) continue;
      const old = running.get(svg);
      if (old) {
        if (motion.loop) {
          old.effect.updateTiming({ iterations: Infinity });
          old.updatePlaybackRate(1);
          winding.delete(old);
        }
        continue;
      }
      const vb = svg.viewBox.baseVal;
      if (motion.o)
        svg.style.transformOrigin = `${pct(motion.o[0] - vb.x, vb.width)} ${pct(motion.o[1] - vb.y, vb.height)}`;
      const animation = svg.animate(typeof motion.k === 'function' ? motion.k(vb) : motion.k, {
        duration: motion.d,
        delay: motion.delay || 0,
        easing: motion.e || 'linear',
        iterations: motion.loop ? Infinity : 1,
      });
      if (!wanted(svg)) animation.pause();
      running.set(svg, animation);
      const done = () => running.get(svg) === animation && running.delete(svg);
      animation.addEventListener('finish', done);
      animation.addEventListener('cancel', done);
    }
    const kasino = li.querySelector('.h-kasino');
    if (kasino) {
      kasino.classList.add('blink');
      let step = 0;
      blink = setInterval(() => {
        if (!awake()) return;
        step = (step + 1) % 3;
        kasino.classList.toggle('skift', step === 1);
        kasino.classList.toggle('skift-to', step === 2);
      }, 420);
    }
  };

  const rest = li => {
    for (const { svg } of parts(li)) {
      const animation = running.get(svg);
      if (!animation || animation.effect.getTiming().iterations !== Infinity) continue;
      const { currentIteration } = animation.effect.getComputedTiming();
      if (currentIteration == null) animation.cancel();
      else {
        animation.effect.updateTiming({ iterations: currentIteration + 1 });
        winding.add(animation);
        const left = animation.effect.getComputedTiming().endTime - animation.currentTime;
        if (left > WIND_DOWN_MS) animation.updatePlaybackRate(left / WIND_DOWN_MS);
      }
    }
    clearInterval(blink);
    blink = 0;
    li.querySelector('.h-kasino')?.classList.remove('blink', 'skift', 'skift-to');
  };

  const awake = () => section.classList.contains('vaagen');
  const walking = () => performance.now() - seen.at < RECHECK_MS && seen.pace > PASSING_PX_MS;
  const wanted = svg => awake() && !svg.closest('.ude');
  const ready = () => !WAITING.some(name => root.classList.contains(name));
  const sync = () => {
    clearTimeout(timer);
    timer = 0;
    if (target === active) return;
    if (active) rest(active);
    active = null;
    if (!target || !ready()) return;
    if (walking()) {
      timer = setTimeout(sync, RECHECK_MS);
      return;
    }
    active = target;
    play(active);
  };
  const onStep = event => {
    const at = performance.now();
    const gap = at - seen.at;
    const inst = gap > 0 && gap < 200 ? Math.abs(event.detail.p - seen.p) / gap : 0;
    seen = { p: event.detail.p, at, pace: seen.pace * 0.6 + inst * 0.4 };
    const li = owner(stops[event.detail.index]);
    if (li === target) return;
    target = li;
    if (active && active !== li) {
      rest(active);
      active = null;
    }
    clearTimeout(timer);
    timer = setTimeout(sync, SETTLE_MS);
  };
  const watch = new MutationObserver(() => target !== active && ready() && sync());
  watch.observe(root, { attributes: true, attributeFilter: ['class'] });
  const doze = new MutationObserver(() => {
    for (const [svg, animation] of running) {
      const on = wanted(svg);
      if (on && animation.playState === 'paused') animation.play();
      else if (!on && animation.playState === 'running') animation.pause();
    }
  });
  doze.observe(section, { attributes: true, attributeFilter: ['class'] });
  const lamps = stillLamps(section);
  const movers = watchMovers(section.querySelector('.gade-strip') || list, (node, out) => {
    for (const [svg, animation] of running) {
      if (!node.contains(svg)) continue;
      if (!out) {
        if (wanted(svg) && animation.playState === 'paused') animation.play();
      } else if (winding.has(animation)) animation.cancel();
      else if (animation.playState === 'running') animation.pause();
    }
  });
  section.addEventListener('gade:skridt', onStep);
  timer = setTimeout(sync, SETTLE_MS);

  return {
    dispose() {
      clearTimeout(timer);
      clearInterval(blink);
      watch.disconnect();
      doze.disconnect();
      movers.dispose();
      lamps.dispose();
      section.removeEventListener('gade:skridt', onStep);
      for (const animation of running.values()) animation.cancel();
      running.clear();
      section.querySelector('.h-kasino')?.classList.remove('blink', 'skift', 'skift-to');
    },
  };
}
