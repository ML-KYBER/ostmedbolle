import { walkSpeed } from './street.js';

const BRAKE_FROM = 0.45;
const BRAKE_TO = 0.35;
const DUST = [
  [0.1, -0.03, 1.5],
  [0.17, -0.07, 1.9],
  [0.06, -0.09, 1.3],
];

const sway = lean =>
  [0, 9, -6, 3.5, -1.5, 0].map((deg, i, all) => ({
    transform: `rotate(${deg * lean}deg)`,
    ...(i < all.length - 1 && { easing: 'ease-in-out' }),
  }));

export function setupFeel(world, layer) {
  const { strip, list, walker } = world;
  let signs = null;
  let before = null;
  let squash = null;
  let settled = -1;
  let seen = 0;
  let pace = 0;
  let peak = 0;
  let braked = false;
  const puffs = DUST.map(() => {
    const dot = document.createElement('i');
    dot.className = 'liv-stoev';
    layer.append(dot);
    return dot;
  });

  const gather = () =>
    (signs = [...strip.querySelectorAll('.ting.ampel')].map(el => ({ el, x: world.spot(el) })));
  const pass = (from, to) => {
    for (const sign of signs || gather()) {
      if (world.far(sign.x)) sign.run?.cancel();
      if ((from - sign.x) * (to - sign.x) > 0 || sign.el.getAnimations().length) continue;
      sign.run = sign.el.animate(sway(to > from ? 1 : -1), { duration: 2400 });
    }
  };

  const dust = heading => {
    if (walker.classList.contains('hopper')) return;
    const u = world.unit();
    const x = world.walkerOn();
    const y = world.ground() + u * 0.02;
    puffs.forEach((dot, i) => {
      const [far, up, grow] = DUST[i];
      dot.animate(
        [
          {
            transform: `translate3d(${x + heading * u * 0.12}px,${y}px,0) scale(0.5)`,
            opacity: 0.9,
          },
          {
            transform: `translate3d(${x + heading * u * (0.12 + far)}px,${y + u * up}px,0) scale(${grow})`,
            opacity: 0,
          },
        ],
        { duration: 440, delay: i * 40, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      );
    });
  };

  const onStep = () => {
    const now = performance.now();
    const at = world.walkerAt();
    if (before !== null && world.live()) {
      if (at !== before) pass(before, at);
      const dt = now - seen;
      if (dt > 0 && dt < 100) {
        const speed = ((at - before) / dt) * 1000;
        pace += (speed - pace) * 0.4;
        const fast = Math.abs(pace);
        peak = Math.max(peak * 0.985, fast);
        if (!braked && peak > walkSpeed() * BRAKE_FROM && fast < peak * BRAKE_TO) {
          braked = true;
          dust(Math.sign(pace) || 1);
        } else if (braked && fast > peak * 0.7) braked = false;
      }
    }
    before = at;
    seen = now;
    if (world.stop() !== settled) settled = -1;
  };

  const settle = () => {
    pace = 0;
    peak = 0;
    braked = false;
    const stop = world.stop();
    if (stop === settled || !world.quiet()) return;
    const house = list.querySelectorAll('.uk')[stop];
    if (!house?.classList.contains('hus')) return;
    settled = stop;
    squash?.cancel();
    house.style.transformOrigin = '50% 100%';
    squash = house.animate(
      [
        { transform: 'none', easing: 'ease-out' },
        { transform: 'scale(1.012, 0.974)', offset: 0.3, easing: 'ease-in-out' },
        { transform: 'scale(0.997, 1.008)', offset: 0.66, easing: 'ease-in-out' },
        { transform: 'none' },
      ],
      { duration: 420 },
    );
    const run = squash;
    const clear = () => {
      if (squash === run) squash = null;
      house.style.removeProperty('transform-origin');
    };
    run.finished.then(clear, clear);
  };

  world.onStep(onStep);
  world.onRest(settle);
  world.onResize(() => (signs = null));
  world.onDoor(() => squash?.cancel());
  world.onLive(on => !on && squash?.cancel());

  return {
    skilt: {
      show: () => (signs || gather()).forEach(sign => pass(sign.x - 1, sign.x + 1)),
      dispose() {},
    },
    saet: {
      show() {
        settled = -1;
        settle();
      },
      dispose() {
        squash?.cancel();
      },
    },
    stoev: {
      show: () => dust(1),
      dispose() {
        for (const dot of puffs) dot.remove();
      },
    },
  };
}
