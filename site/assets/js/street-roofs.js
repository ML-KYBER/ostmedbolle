import { currentStop } from './gade.js';

const root = document.documentElement;
const WAITING = ['velkomst', 'velk-port', 'velk-rejs'];
const SETTLE_MS = 240;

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
const rise = vb => [
  { opacity: 0, transform: `translateY(${pct(8, vb.height)}) scale(0.6)` },
  { opacity: 0.95, transform: `translateY(${pct(-6, vb.height)}) scale(0.95)`, offset: 0.3 },
  { opacity: 0, transform: `translateY(${pct(-34, vb.height)}) scale(1.45)` },
];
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
  'boers-viser-m': { o: [160, 54], k: turn(0, 1080), d: 2600 },
  'boers-viser-t': { o: [160, 54], k: turn(0, 360), d: 2600 },
  'galaksen-kikkert': { o: [164, 70], k: turn(0, -7, 0, 5, 0), d: 6400, loop: true },
  'galaksen-glimt-1': { o: [68, 100], k: twinkle, d: 1500, loop: true },
  'galaksen-glimt-2': { o: [262, 94], k: twinkle, d: 1500, delay: 380, loop: true },
  'galaksen-glimt-3': { o: [96, 70], k: twinkle, d: 1500, delay: 760, loop: true },
  'galaksen-glimt-4': { o: [226, 84], k: twinkle, d: 1500, delay: 1140, loop: true },
  'jul-roeg-1': { o: [249.8, 39.8], k: rise, d: 3200, loop: true },
  'jul-roeg-2': { o: [262.3, 19.8], k: rise, d: 3200, delay: 1070, loop: true },
  'jul-roeg-3': { o: [280, -4], k: rise, d: 3200, delay: 2140, loop: true },
  'indeks-fane': { o: [160, -28], k: turn(0, 12, -5, 9, 0), d: 4200, loop: true },
  'regnskab-bjaelke': { o: [160, -32], k: turn(0, 7, 0, -7, 0), d: 4000, loop: true },
  'regnskab-skaal-v': { k: lift(0, -3.9, 0, 3.9, 0), d: 4000, loop: true },
  'regnskab-skaal-h': { k: lift(0, 3.9, 0, -3.9, 0), d: 4000, loop: true },
  'bydel-flag-1': { o: [86, 19], k: wave, d: 1500, loop: true },
  'bydel-flag-2': { o: [160, 18.9], k: wave, d: 1500, delay: 200, loop: true },
  'bydel-flag-3': { o: [234, 18.2], k: wave, d: 1500, delay: 400, loop: true },
  'bag-roeg-1': { o: [252, 68.5], k: drift, d: 3200, loop: true },
  'bag-roeg-2': { o: [264, 47.5], k: drift, d: 3200, delay: 1070, loop: true },
  'bag-roeg-3': { o: [281.5, 23.8], k: drift, d: 3200, delay: 2140, loop: true },
  'horoskop-top': {
    o: [160, 16],
    k: soft([
      { transform: 'none' },
      { transform: 'rotate(45deg) scale(1.3)' },
      { transform: 'rotate(90deg)' },
    ]),
    d: 2600,
    loop: true,
  },
  'horoskop-maane': { o: [123.1, 132.4], k: turn(0, -9, 0, 7, 0), d: 5200, loop: true },
  'horoskop-glimt-1': { o: [214, 128], k: twinkle, d: 1500, loop: true },
  'horoskop-glimt-2': { o: [186, 90], k: twinkle, d: 1500, delay: 500, loop: true },
  'horoskop-glimt-3': { o: [244, 90], k: twinkle, d: 1500, delay: 1000, loop: true },
  'tek-plade': {
    o: [160, 162],
    k: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
    d: 1800,
    loop: true,
  },
  'tek-bas-v': { o: [45, 94], k: thump, d: 520, e: 'ease-out', loop: true },
  'tek-bas-h': { o: [275, 94], k: thump, d: 520, e: 'ease-out', loop: true },
  'tek-lys-v': { o: [48, 52], k: turn(0, -12, 0, 10, 0), d: 2600, loop: true },
  'tek-lys-h': { o: [272, 52], k: turn(0, 12, 0, -10, 0), d: 2600, loop: true },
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
  let target = owner(stops[currentStop()]);
  let active = null;
  let timer = 0;
  let blink = 0;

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
        if (motion.loop) old.effect.updateTiming({ iterations: Infinity });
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
      running.set(svg, animation);
      const done = () => running.get(svg) === animation && running.delete(svg);
      animation.addEventListener('finish', done);
      animation.addEventListener('cancel', done);
    }
    const kasino = li.querySelector('.h-kasino');
    if (kasino) {
      kasino.classList.add('blink');
      blink = setInterval(() => kasino.classList.toggle('skift'), 420);
    }
  };

  const rest = li => {
    for (const { svg } of parts(li)) {
      const animation = running.get(svg);
      if (!animation || animation.effect.getTiming().iterations !== Infinity) continue;
      const { currentIteration } = animation.effect.getComputedTiming();
      if (currentIteration == null) animation.cancel();
      else animation.effect.updateTiming({ iterations: currentIteration + 1 });
    }
    clearInterval(blink);
    blink = 0;
    li.querySelector('.h-kasino')?.classList.remove('blink', 'skift');
  };

  const ready = () => !WAITING.some(name => root.classList.contains(name));
  const sync = () => {
    clearTimeout(timer);
    timer = 0;
    if (target === active) return;
    if (active) rest(active);
    active = null;
    if (!target || !ready()) return;
    active = target;
    play(active);
  };
  const onStep = event => {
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
  section.addEventListener('gade:skridt', onStep);
  timer = setTimeout(sync, SETTLE_MS);

  return {
    dispose() {
      clearTimeout(timer);
      clearInterval(blink);
      watch.disconnect();
      section.removeEventListener('gade:skridt', onStep);
      for (const animation of running.values()) animation.cancel();
      running.clear();
      section.querySelector('.h-kasino')?.classList.remove('blink', 'skift');
    },
  };
}
