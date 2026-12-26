import { smooth } from '../../core/easing.js';
import { IN, LAND, OUT, move, pose } from './kit.js';

const SHELF = [88, 285];
const STRIPES = ['#d6373a', '#fff9ee'];
const NIGHT_STRIPES = ['#b02d38', '#e3d8c2'];
const STACK = [
  ['bager', 1, 0.62],
  ['viking', 0.96, 0.6],
  ['nisse', 0.9, 0.62],
  ['fest', 0.62, 0.72],
  ['krone', 0.8, 0.6],
];

const awning = (set, { upright, night, at, open }) => {
  const { width, height } = set;
  const count = upright ? 5 : 9;
  const wide = width / count;
  const middle = (count - 1) / 2;
  const long = height + wide * 0.5;
  return Array.from({ length: count }, (_, i) => {
    const late = Math.abs(i - middle) / middle;
    return set.thing({
      box: [i * wide - 1, -height * 0.3, wide + 2, long + height * 0.3],
      css: {
        background: `linear-gradient(90deg, #2b1d1424, #2b1d1400 26% 74%, #2b1d1424), ${(night ? NIGHT_STRIPES : STRIPES)[i % 2]}`,
        'border-radius': `0 0 ${wide / 2}px ${wide / 2}px`,
        'box-shadow': 'inset 0 0 0 2.5px #2b1d14, 0 6px 0 #2b1d14',
      },
      moves: [
        move(
          { transform: [pose({ y: -long - 30 }), pose({})] },
          at(430 + late * 300),
          at(560),
          'cubic-bezier(.3,1.25,.5,1)',
        ),
        move(
          { transform: [pose({}), pose({ y: -long - 30 })] },
          open + at(90 + (1 - late) * 240),
          at(520),
          IN,
        ),
      ],
    });
  });
};

const pileOfHats = (set, { at, landings }, body) => {
  const { width, height, random } = set;
  let top = -body * 0.23;
  return STACK.map(([name, share, seat], i) => {
    const side = i % 2 ? 1 : -1;
    const w = body * 0.72 * share;
    const [across, tall] = set.sizeOf(name);
    const high = (w * tall) / across;
    const cy = body * 0.32 + top - high * 0.5 + (i ? high * (1 - seat) * 0.55 : high * 0.18);
    top = cy - body * 0.32 - high * 0.5 + (i ? high * 0.1 : high * 0.12);
    const lean = side * (2 + i);
    return set.picture(name, {
      cx: body / 2 + (random() - 0.5) * body * 0.05,
      cy,
      w,
      moves: [
        move(
          [
            {
              transform: pose({ x: side * width * 0.62, y: -height * 0.12, turn: side * 220 }),
              easing: 'cubic-bezier(.3,.2,.6,.9)',
            },
            {
              transform: pose({ x: side * width * 0.2, y: -height * 0.34, turn: side * 80 }),
              offset: 0.5,
              easing: 'cubic-bezier(.4,.1,.8,.7)',
            },
            { transform: pose({ turn: lean }) },
          ],
          landings[i] - at(520),
          at(520),
          'linear',
        ),
      ],
    });
  });
};

const spaceman = (set, play, body) => {
  const { at, open, first, step, landings } = play;
  const { width, height } = set;
  const floor = height * 0.51 + body * 1.55;
  const squash = landings.map(time => [
    { transform: pose({}), offset: Math.max(0, (time - first) / (open - first)) },
    {
      transform: pose({ y: body * 0.03, scale: [1.09, 0.88] }),
      offset: (time - first + step * 0.26) / (open - first),
    },
    { transform: pose({}), offset: (time - first + step * 0.8) / (open - first) },
  ]);
  const hats = pileOfHats(set, play, body);
  return set.thing({
    box: [width / 2 - body / 2, floor - body * 1.13, body, body * 1.15],
    css: { 'transform-origin': '50% 100%' },
    moves: [
      move(
        { transform: [pose({ y: height * 0.7 }), pose({ y: -body * 0.12 }), pose({})] },
        at(820),
        at(480),
        OUT,
      ),
      move(
        [
          { transform: pose({}) },
          { transform: pose({ y: -body * 0.2, scale: [0.95, 1.06] }), offset: 0.3 },
          { transform: pose({ y: height * 0.9 }) },
        ],
        open,
        at(620),
        'cubic-bezier(.4,0,.8,.6)',
      ),
    ],
    parts: [
      set.thing({
        box: [0, 0, body, body * 1.15],
        css: { 'transform-origin': '50% 100%' },
        moves: [move(squash.flat(), first, open - first, 'linear')],
        parts: [set.naut({ cx: body / 2, cy: (body * 80) / 140, w: body, bare: true }), ...hats],
      }),
    ],
  });
};

const glints = (set, { compact, at, landings }) => {
  const { width, height, small, random } = set;
  return Array.from({ length: compact ? 6 : 9 }, (_, i) =>
    set.picture('glimt', {
      cx: width * (0.08 + random() * 0.84),
      cy: height * (0.08 + random() * 0.5),
      w: small * (0.05 + random() * 0.05),
      moves: [
        move(
          {
            transform: [
              pose({ scale: 0 }),
              pose({ scale: 1, turn: 40 }),
              pose({ scale: 0, turn: 90 }),
            ],
            opacity: [0, 1, 0],
          },
          landings[4] + at(i * 14),
          at(520),
          LAND,
        ),
      ],
    }),
  );
};

export const scene = {
  id: 'kiosk',
  seed: 47,
  camera: ({ width, height, compact, on, at }) => ({
    aim: on(SHELF),
    to: [width / 2, height * 0.5],
    zoom: compact ? 4 : 6,
    at: 60,
    run: at(980),
    ease: smooth,
  }),
  stage(set, view) {
    const { at } = view;
    const open = at(2440);
    const { height, small } = set;
    const body = Math.min(small * 0.52, height * 0.275, 320);
    const first = at(1130);
    const step = at(190);
    const hop = at(230);
    const landings = STACK.map((_, i) => first + i * step + hop);
    const play = { ...view, open, first, step, landings };
    set.put(...awning(set, play), spaceman(set, play, body), ...glints(set, play));
    return { cut: open, open, end: open + at(860) };
  },
};
