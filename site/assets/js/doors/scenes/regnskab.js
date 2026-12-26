import { smooth } from '../../core/easing.js';
import { SOFT, fade, flash, move, pose } from './kit.js';

const WINDOW = [117, 392];
const GLASS = [34, 272, 180, 168];
const BARS = [402, 384, 366, 348, 330].map((top, i) => [60 + 24 * i, top, 18, 430 - top]);
const STEPS = [0.18, 0.32, 0.46, 0.6, 0.74];
const COLORS = ['#ff632c', '#ffb43f'];
const MARGIN =
  'linear-gradient(90deg, #ff632c00 0 8%, #ff632c88 8% 8.3%, #ff632c00 8.3% 8.9%, #ff632c88 8.9% 9.2%, #ff632c00 9.2%)';

const paper = (rule, ground) =>
  `${MARGIN}, repeating-linear-gradient(${rule}00 0 42px, ${rule} 42px 44px), ${ground}`;

const LEDGER = paper('#8fc7ea', 'linear-gradient(#e9f5fc, #fffaf0 70%)');
const NIGHT_LEDGER = paper('#4a5996', 'linear-gradient(#1c2550, #2c3870 70%)');

const SAMPLES = 6;

const timesOf = at => {
  const hop = at(156);
  const first = at(980);
  const landing = i => first + (i + 1) * hop;
  const up = landing(4) + at(70);
  const rise = i => up + i * at(52);
  const open = rise(4) + at(370);
  return { hop, first, landing, rise, open, grow: [at(360), at(820), SOFT] };
};

const placed = (set, [left, top, wide, high], [x, y, w, h]) => {
  const k = set.unit * set.camera.zoom;
  return pose({
    x: (x - WINDOW[0]) * k - left,
    y: (y - WINDOW[1]) * k - top,
    scale: [(w * k) / wide, (h * k) / high],
  });
};

const column = (set, { compact, at }, times, sizes, i) => {
  const { height } = set;
  const { landing, rise, open, grow } = times;
  const { wide, level, end } = sizes;
  const tall = height + 80;
  const line = compact ? 3 : 4;
  const face = Math.min(wide * 0.62, 130);
  const box = [i * wide - end[0], -end[1] - 10, wide + 1, tall];
  const step = pose({ y: level(i) + 10 });
  const mood = (name, moves, css) =>
    set.picture(name, { cx: wide / 2, cy: face * 0.42 + 24, w: face, moves, css });
  return set.thing({
    box: [0, 0, 1, 1],
    moves: [
      move(
        { transform: [pose({}), pose({ y: compact ? 9 : 13 }), pose({ y: -4 }), pose({})] },
        landing(i),
        at(230),
        'ease-out',
      ),
    ],
    parts: [
      set.thing({
        box,
        css: {
          'transform-origin': '0 0',
          background: `linear-gradient(#ffffff66 0 12px, #ffffff00 12px), linear-gradient(90deg, #2b1d1400 82%, #2b1d1422 82%), ${COLORS[i % 2]}`,
          'box-shadow': `inset 0 0 0 ${line}px #2b1d14`,
        },
        moves: [
          fade(0, 1, at(300), at(140)),
          move({ transform: [placed(set, box, BARS[i]), step] }, ...grow),
          move({ transform: [step, pose({})] }, rise(i), at(330), 'cubic-bezier(.5,0,.2,1.04)'),
          move(
            { transform: [pose({}), pose({ y: -height * 0.03 }), pose({ y: height + 40 })] },
            open + at(i * 74),
            at(560),
            'cubic-bezier(.45,0,.75,.6)',
          ),
        ],
        parts: [
          set.thing({ art: 'streger', box: [0, face * 1.1, wide, wide * 6] }),
          mood('glad', [
            fade(0, 1, at(780), at(160)),
            flash(landing(i), at(260), 1, 0),
            fade(1, 0, open + at(i * 74), 1),
          ]),
          mood('knib', [flash(landing(i), at(260))]),
          mood('fald', [fade(0, 1, open + at(i * 74), 1)], { opacity: 0 }),
        ],
      }),
    ],
  });
};

const poppingBun = (set, { upright, at }, { landing }, { wide, high, level, end }, i) => {
  const bun = Math.min(wide * 0.7, 120);
  const y = level(i);
  const side = upright ? 0 : (i % 2 ? 1 : -1) * wide * 0.2;
  return set.picture(i % 2 ? 'bolle-b' : 'bolle-a', {
    cx: (i + 0.5) * wide + side - end[0],
    cy: y + bun * 0.7 - end[1],
    w: bun,
    moves: [
      fade(0, 1, landing(i), 1),
      move(
        [
          { transform: pose({ turn: -190 }), easing: 'cubic-bezier(.15,.7,.4,1)' },
          {
            transform: pose({ y: -high * (upright ? 1.05 : 0.85) - bun * 1.1, turn: -6 }),
            offset: 0.5,
            easing: 'cubic-bezier(.6,0,.85,.4)',
          },
          { transform: pose({ turn: 170 }) },
        ],
        landing(i),
        at(600),
        'linear',
      ),
      fade(1, 0, landing(i) + at(600), 1),
    ],
  });
};

const ledger = (set, view, times, sizes) => {
  const { night, at } = view;
  const { open, grow } = times;
  const { width, height, unit, camera } = set;
  const { end, frames } = sizes;
  const k = unit * camera.zoom;
  const sheet = [-end[0] - 20, -end[1] - 20, width + 40, height + 80];
  const ground = [sheet[0] - width, sheet[1] - height, width * 3, height * 2 + 80];
  const sunk = (GLASS[1] + GLASS[3] - 8 - WINDOW[1]) * k - (ground[1] + ground[3]);
  return set.thing({
    box: [end[0], end[1], 0, 0],
    moves: [move(frames, camera.at, camera.run, 'linear')],
    parts: [
      set.thing({
        box: sheet,
        css: {
          background: night ? NIGHT_LEDGER : LEDGER,
          'transform-origin': '0 0',
          'box-shadow': '0 0 0 5px #2b1d14',
        },
        moves: [
          fade(0, 1, at(260), at(200)),
          move({ transform: [placed(set, sheet, GLASS), pose({})] }, ...grow),
          fade(1, 0, open - at(24), 1),
        ],
      }),
      ...STEPS.map((_, i) => poppingBun(set, view, times, sizes, i)),
      set.thing({
        box: ground,
        css: { overflow: 'hidden' },
        moves: [move({ transform: [pose({ y: sunk }), pose({})] }, ...grow)],
        parts: [
          set.thing({
            box: [-ground[0], -ground[1], 0, 0],
            moves: [move({ transform: [pose({ y: -sunk }), pose({})] }, ...grow)],
            parts: STEPS.map((_, i) => column(set, view, times, sizes, i)),
          }),
        ],
      }),
    ],
  });
};

const jumpsOver = (spots, bounce) => {
  const [lastX, lastY] = spots[STEPS.length];
  const jumps = [];
  for (let i = 0; i < STEPS.length; i++)
    for (let s = 0; s < SAMPLES; s++) {
      const share = s / SAMPLES;
      const [[x1, y1], [x2, y2]] = [spots[i], spots[i + 1]];
      const arc = 4 * share * (1 - share);
      jumps.push({
        transform: pose({
          x: x1 + (x2 - x1) * share - lastX,
          y: y1 + (y2 - y1) * share - bounce * arc - lastY,
          turn: 9 * Math.cos(Math.PI * share),
          scale: s ? [1 - 0.05 * arc, 1 + 0.06 * arc] : [1.1, 0.88],
        }),
      });
    }
  jumps.push({ transform: pose({ scale: [1.1, 0.88] }) });
  return jumps;
};

const climber = (set, at, times, { body, high }, spots) => {
  const { hop, first, landing, rise } = times;
  const [lastX, lastY] = spots[STEPS.length];
  const bounce = Math.max(body * 0.6, set.height * 0.075);
  const cheer = rise(4) - landing(4);
  return set.thing({
    box: [lastX - body / 2, lastY - high, body, high],
    css: { 'transform-origin': '50% 100%' },
    moves: [
      move(jumpsOver(spots, bounce), first, hop * STEPS.length, 'linear'),
      move(
        {
          transform: [
            pose({ scale: [1.1, 0.88] }),
            pose({ y: -bounce * 0.7, turn: -8 }),
            pose({ scale: [1.06, 0.93] }),
          ],
        },
        landing(4),
        cheer,
        'ease-in-out',
      ),
      move(
        { transform: [pose({ scale: [1.06, 0.93] }), pose({ y: -lastY - 10 })] },
        rise(4),
        at(330),
        'cubic-bezier(.5,0,.2,1.04)',
      ),
    ],
    parts: [set.naut({ cx: body / 2, cy: high / 2, w: body, run: true })],
  });
};

const cheers = (set, at, { landing }, { body, high }, [lastX, lastY]) => {
  const { random } = set;
  return Array.from({ length: 9 }, (_, i) => {
    const angle = -0.2 - (i / 8) * 2.8;
    const far = body * (0.9 + random() * 0.7);
    return set.picture(i % 2 ? 'glimt' : 'stjerne', {
      cx: lastX,
      cy: lastY - high * 0.6,
      w: body * (0.2 + random() * 0.16),
      moves: [
        move(
          [
            { transform: pose({ scale: 0.2 }), opacity: 0 },
            {
              transform: pose({ x: Math.cos(angle) * far, y: Math.sin(angle) * far, turn: 70 }),
              opacity: 1,
              offset: 0.35,
            },
            {
              transform: pose({
                x: Math.cos(angle) * far * 1.4,
                y: Math.sin(angle) * far * 1.4 + body * 0.3,
                turn: 150,
                scale: 0.3,
              }),
              opacity: 0,
            },
          ],
          landing(4),
          at(560),
          'cubic-bezier(.2,.7,.6,1)',
        ),
      ],
    });
  });
};

export const scene = {
  id: 'regnskab',
  seed: 67,
  camera: ({ width, height, compact, on, at }) => ({
    aim: on(WINDOW),
    to: [width / 2, height * 0.6],
    zoom: compact ? 4 : 6.4,
    at: 60,
    run: at(980),
    ease: smooth,
  }),
  stage(set, view) {
    const { width, height, small } = set;
    const { at } = view;
    const times = timesOf(at);
    const { open } = times;
    const wide = width / STEPS.length;
    const level = i => height * (1 - STEPS[i]);
    const body = Math.min(wide * 0.94, small * 0.21, 176);
    const high = (body * 160) / 140;
    const sizes = { ...set.follow(WINDOW), wide, level, body, high };
    const spots = [
      [-wide * 0.6, level(0) + high * 0.3],
      ...STEPS.map((_, i) => [(i + 0.5) * wide, level(i)]),
    ];
    set.put(
      ledger(set, view, times, sizes),
      climber(set, at, times, sizes, spots),
      ...cheers(set, at, times, sizes, spots[STEPS.length]),
    );
    return { cut: at(1430), open, end: open + at(74 * 4 + 570) };
  },
};
