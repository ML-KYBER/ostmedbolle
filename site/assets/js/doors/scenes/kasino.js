import { smooth } from '../../core/easing.js';
import { IN, OUT, fade, loop, move, pose } from './kit.js';

const SIGN = [158, 66];
const SIGNS = ['ost', 'stjerne', 'kaffe', 'hjerte', 'smoer', 'stjerne'];
const PERIOD = 6;
const SHEET = 4;
const SPIN = 420;
const COAST = 2;
const PAPER = 'linear-gradient(90deg, #d9c398, #fff6e0 14% 86%, #d9c398)';
const NIGHT_PAPER = 'linear-gradient(90deg, #ab966c, #e2d5b5 14% 86%, #ab966c)';

const measure = (set, { upright, at }) => {
  const { width, height, small } = set;
  const rows = upright ? 5 : 3;
  const center = (rows - 1) / 2;
  const thick = Math.max(20, Math.min(34, small * 0.05));
  const edge = thick * 0.8;
  const wide = (width - edge * 2) / 3;
  const cell = height / rows;
  const icon = Math.min(wide * 0.78, cell * 0.84);
  const spin = at(SPIN);
  const starts = [0, 1, 2].map(column => at(420 + column * 180));
  const stops = starts.map(start => start + 2 * spin);
  const coast = Math.round((3 * COAST * spin) / PERIOD);
  const hit = stops[2] + coast;
  const open = hit + at(460);
  return { rows, center, thick, edge, wide, cell, icon, spin, starts, stops, coast, hit, open };
};

const strip = (set, sizes, column) => {
  const { rows, center, wide, cell, icon, spin, starts, stops, coast } = sizes;
  const round = pose({ y: -PERIOD * cell });
  const target = COAST + center;
  const symbols = Array.from({ length: PERIOD + rows + 1 }, (_, k) => {
    const slot = k % PERIOD;
    return slot === target ? 'bolle' : SIGNS[(slot + column * 2) % SIGNS.length];
  });
  return set.thing({
    box: [0, 0, wide, cell * symbols.length],
    moves: [
      move(
        { transform: [pose({}), round, pose({}), round], offset: [0, 0.5, 0.5, 1] },
        starts[column],
        2 * spin,
        'linear',
      ),
      move(
        { transform: [pose({}), pose({ y: -COAST * cell })] },
        stops[column],
        coast,
        'cubic-bezier(.33,1,.6,1.12)',
      ),
    ],
    parts: Array.from({ length: Math.ceil(symbols.length / SHEET) }, (_, sheet) =>
      set.thing({
        box: [0, sheet * SHEET * cell, wide, SHEET * cell],
        css: { 'will-change': 'transform' },
        parts: symbols
          .slice(sheet * SHEET, (sheet + 1) * SHEET)
          .map((name, k) => set.picture(name, { cx: wide / 2, cy: (k + 0.5) * cell, w: icon })),
      }),
    ),
  });
};

const winner = (set, at, { center, wide, cell, icon, hit }, paper, column) =>
  set.thing({
    box: [4, center * cell, wide - 8, cell],
    moves: [fade(0, 1, hit, 1)],
    css: {
      background: paper,
      'background-position': '-4px 0',
      'background-size': `${wide + 0.5}px 100%`,
    },
    parts: [
      set.picture('udbrud', {
        cx: wide / 2 - 4,
        cy: cell / 2,
        w: icon * 1.34,
        moves: [
          move(
            {
              transform: [
                pose({ scale: 0.6 }),
                pose({ scale: 1, turn: 8 }),
                pose({ scale: 1.12, turn: 16 }),
              ],
              opacity: [0, 1, 0],
            },
            hit + column * at(40),
            at(620),
          ),
        ],
      }),
      set.picture('bolle', {
        cx: wide / 2 - 4,
        cy: cell / 2,
        w: icon,
        moves: [
          move(
            {
              transform: [
                pose({}),
                pose({ y: -cell * 0.1, scale: 1.18, turn: -7 }),
                pose({ scale: [1.08, 0.9] }),
                pose({ y: -cell * 0.04, scale: 1.05, turn: 5 }),
                pose({}),
              ],
            },
            hit + column * at(40),
            at(560),
            'ease-in-out',
          ),
        ],
      }),
    ],
  });

const reel = (set, { night, at }, sizes, column) => {
  const { height } = set;
  const { edge, wide, open } = sizes;
  const paper = night ? NIGHT_PAPER : PAPER;
  const from = column === 1 ? 1 : -1;
  return set.thing({
    box: [edge + column * wide, 0, wide + 0.5, height],
    css: {
      background: paper,
      'box-shadow': 'inset 3px 0 0 #2b1d14, inset -3px 0 0 #2b1d14',
      overflow: 'hidden',
    },
    moves: [
      move(
        { transform: [pose({ y: from * height * 1.04 }), pose({})] },
        at(430 + column * 90),
        at(560),
        'cubic-bezier(.2,1.1,.4,1)',
      ),
      move(
        { transform: [pose({}), pose({ y: from * height * 1.04 })] },
        open + at(column * 80),
        at(560),
        IN,
      ),
    ],
    parts: [strip(set, sizes, column), winner(set, at, sizes, paper, column)],
  });
};

const lampsAround = ({ width, height }, thick) => {
  const lamps = [];
  const across = Math.max(6, Math.round(width / (thick * 2.6)));
  const down = Math.max(6, Math.round(height / (thick * 2.6)));
  for (let i = 0; i <= across; i++)
    for (const y of [thick / 2, height - thick / 2])
      lamps.push([thick / 2 + (i * (width - thick)) / across, y]);
  for (let i = 1; i < down; i++)
    for (const x of [thick / 2, width - thick / 2])
      lamps.push([x, thick / 2 + (i * (height - thick)) / down]);
  return lamps;
};

const frame = (set, at, { thick, open }) => {
  const { width, height } = set;
  const lamps = lampsAround(set, thick);
  const blink = half =>
    set.thing({
      box: [0, 0, width, height],
      moves: [
        loop(
          { opacity: half ? [1, 1, 0.25, 0.25] : [0.25, 0.25, 1, 1] },
          at(360),
          0,
          'steps(2, jump-none)',
        ),
      ],
      parts: lamps
        .filter((_, i) => i % 2 === half)
        .map(([cx, cy]) => set.picture('paere', { cx, cy, w: thick * 0.74 })),
    });
  return set.thing({
    box: [0, 0, width, height],
    moves: [
      move({ transform: [pose({ scale: 1.5 }), pose({})], opacity: [0, 1] }, at(640), at(420), OUT),
      move({ transform: [pose({}), pose({ scale: 1.35 })], opacity: [1, 0] }, open, at(460), IN),
    ],
    parts: [
      set.thing({
        box: [0, 0, width, height],
        css: {
          border: `${thick}px solid #d6373a`,
          'box-sizing': 'border-box',
          'box-shadow': 'inset 0 0 0 4px #2b1d14',
        },
      }),
      blink(0),
      blink(1),
    ],
  });
};

const coins = (set, { compact, at }, { wide, hit }) => {
  const { width, height, small, random } = set;
  const count = compact ? 9 : 14;
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * 6.283 + random();
    const far = small * (0.5 + random() * 0.5);
    const at0 = hit + at(random() * 90);
    return set.picture('stjerne', {
      cx: width / 2 + ((i % 3) - 1) * wide,
      cy: height / 2,
      w: small * (0.05 + random() * 0.05),
      moves: [
        move(
          [
            { transform: pose({ scale: 0.2 }), opacity: 0 },
            {
              transform: pose({
                x: Math.cos(angle) * far * 0.55,
                y: Math.sin(angle) * far * 0.55,
                turn: 90,
              }),
              opacity: 1,
              offset: 0.35,
            },
            {
              transform: pose({
                x: Math.cos(angle) * far,
                y: Math.sin(angle) * far + small * 0.3,
                turn: 220,
                scale: 0.8,
              }),
              opacity: 0,
            },
          ],
          at0,
          at(980),
          'cubic-bezier(.2,.7,.6,1)',
        ),
      ],
    });
  });
};

export const scene = {
  id: 'kasino',
  seed: 31,
  camera: ({ width, height, compact, on, at }) => ({
    aim: on(SIGN),
    to: [width / 2, height / 2],
    zoom: compact ? 3.8 : 7,
    at: 60,
    run: at(980),
    ease: smooth,
  }),
  stage(set, view) {
    const { at } = view;
    const sizes = measure(set, view);
    const { open } = sizes;
    set.put(
      ...[0, 1, 2].map(column => reel(set, view, sizes, column)),
      frame(set, at, sizes),
      ...coins(set, view, sizes),
    );
    return { cut: open, open, end: open + at(740) };
  },
};
