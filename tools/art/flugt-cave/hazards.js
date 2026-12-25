import * as art from '../street.js';
import {
  EMBER,
  FONDUE_HOT,
  GLOW,
  HOT,
  curve,
  dot,
  line,
  num,
  oval,
  path,
  ring,
  sample,
  seeded,
  shape,
  soft,
  vertical,
  wave,
  wobble,
  wrap,
} from './paint.js';

const FONDUE_STATES = [
  {
    phase: 0,
    bubbles: [
      [46, 4.6, 0],
      [132, 3.4, 0],
      [172, 2.4, 6],
    ],
  },
  {
    phase: Math.PI,
    bubbles: [
      [60, 3, 4],
      [118, 5, 0],
      [160, 2.6, 0],
    ],
  },
];

export const fondue = state => {
  const { phase, bubbles } = FONDUE_STATES[state];
  const top = wave(200, 40, [
    [2.4, 2, phase],
    [1.1, 5, phase * 0.5],
  ]);
  const surface = sample(200, top, 8);
  const id = `g-fondue-${state + 1}`;
  const swirl = line(
    'M20,78Q40,70 60,78T100,78M120,112Q140,104 160,112T200,112M-30,132Q-10,124 10,132',
    2.4,
    HOT.deep,
    { opacity: '.55' },
  );
  const pop =
    state === 1
      ? line('M92,30l-4,-8M100,28l0,-9M108,30l4,-8', 2.4, EMBER) + dot(100, 16, 2.4, HOT.core)
      : '';
  return (
    vertical(id, 36, 160, [
      [0, HOT.lava],
      [0.2, FONDUE_HOT],
      [0.65, HOT.deep],
      [1, '#4A120E'],
    ]) +
    `<path d="${path(surface)}L${num(surface[surface.length - 1][0])},170L${num(surface[0][0])},170Z" fill="url(#${id})"/>` +
    wrap(200, swirl + pop) +
    line(path(surface.map(([x, y]) => [x, y + 5])), 3.2, HOT.core, { opacity: '.85' }) +
    line(path(surface), 3.4) +
    wrap(
      200,
      bubbles
        .map(([x, rad, lift]) =>
          ring(x, top(x) - rad * 0.6 - lift, rad, lift ? EMBER : HOT.core, 2.2),
        )
        .join(''),
    )
  );
};

const GEYSER_STAGES = [
  { top: 332, w: 16 },
  { top: 250, w: 23 },
  { top: 140, w: 30 },
  { top: 46, w: 34 },
];

export const geyser = stage => {
  const r = seeded(311 + stage);
  const { top, w } = GEYSER_STAGES[stage];
  return (
    shape(curve(wobble(oval(80, 391, 36 + stage * 6, 5, 20), r, 0.8)), FONDUE_HOT, 3) +
    soft(curve(wobble(oval(80, 391, 20 + stage * 4, 3.5, 16), r, 0.5)), GLOW) +
    art.fondueJet(r, 80, 394, top, w) +
    line(`M${54 - stage * 6},388l-8,-6M${106 + stage * 6},388l8,-6`, 2.6, EMBER)
  );
};
