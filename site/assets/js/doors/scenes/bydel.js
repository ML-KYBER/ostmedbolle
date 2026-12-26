import { smooth } from '../../core/easing.js';
import { IN, LAND, OUT, SOFT, fade, loop, move, pose } from './kit.js';

const MEDAL = [125, 480];
const DISC = 42;
const HEART = [0.5, 0.646];
const SLANT = 11;
const TEAMS = [
  [
    'kaemper-ost',
    'linear-gradient(160deg, #ffc766, #ffb43f 60%, #f0a02c)',
    'linear-gradient(160deg, #eba94a, #d8922c 60%, #bb7a1c)',
  ],
  [
    'kaemper-blaa',
    'linear-gradient(160deg, #a6dcf8, #7cc8f2 60%, #5bb2e2)',
    'linear-gradient(160deg, #6ba6d0, #4a88ba 60%, #346c9c)',
  ],
];
const CONFETTI = [
  'konfetti-ost',
  'konfetti-blaa',
  'konfetti-rosa',
  'serpentin-orange',
  'konfetti-lys',
  'serpentin-groen',
];
const HEART_POINT = `${HEART[0] * 100}% ${HEART[1] * 100}%`;

const layOut = (set, upright) => {
  const { width, height, small } = set;
  const [x, y] = set.middle;
  const margin = small * 0.2;
  const depth = (upright ? width : height) * 0.12 + 30;
  if (upright) {
    const slab = [width + margin * 2, height / 2 + depth];
    return {
      skew: `skewY(-${SLANT}deg)`,
      slab,
      corners: [
        [-margin, y - slab[1]],
        [-margin, y],
      ],
      away: side => pose({ y: side * (height / 2 + depth + 20) }),
      seats: [
        [width * 0.37, height * 0.215],
        [width * 0.63, height * 0.79],
      ],
      wide: width * 0.68,
    };
  }
  const slab = [width / 2 + depth, height + margin * 2];
  return {
    skew: `skewX(-${SLANT}deg)`,
    slab,
    corners: [
      [x - slab[0], -margin],
      [x, -margin],
    ],
    away: side => pose({ x: side * (width / 2 + depth + 20) }),
    seats: [
      [width * 0.195, height * 0.56],
      [width * 0.805, height * 0.56],
    ],
    wide: Math.min(width * 0.29, height * 0.52),
  };
};

const field = (set, { upright, night, at, slam, open }, { skew, slab, corners, away }, i) => {
  const [, day, dark] = TEAMS[i];
  const far = away(i ? 1 : -1);
  const long = Math.max(...slab);
  return set.thing({
    box: [...corners[i], ...slab],
    css: {
      background: night ? dark : day,
      overflow: 'hidden',
      'transform-origin': upright ? `50% ${i ? 0 : 100}%` : `${i ? 0 : 100}% 50%`,
      'box-shadow': 'inset 0 0 0 5px #2b1d14, inset 0 0 0 13px #fff9ee',
    },
    moves: [
      move(
        { transform: [`${far} ${skew}`, `${pose({})} ${skew}`] },
        slam - at(380),
        at(380),
        'cubic-bezier(.6,0,.9,.7)',
      ),
      move(
        { transform: [`${pose({})} ${skew}`, `${far} ${skew}`] },
        open + at(40 + i * 60),
        at(560),
        IN,
      ),
    ],
    parts: [
      set.thing({
        art: 'prikker',
        box: [slab[0] / 2 - long / 2, slab[1] / 2 - long / 2, long, long],
      }),
    ],
  });
};

const fighter = (set, { at, slam, open }, { seats, away, wide }, i) => {
  const side = i ? 1 : -1;
  const far = away(side);
  return set.thing({
    box: [seats[i][0] - wide / 2, seats[i][1] - wide * 0.36, wide, wide * 0.72],
    moves: [
      move(
        { transform: [far, pose({})] },
        slam - at(380) + at(70),
        at(560),
        'cubic-bezier(.25,1.25,.5,1)',
      ),
      move({ transform: [pose({}), far] }, open + at(40 + i * 60) - at(30), at(540), IN),
    ],
    parts: [
      set.thing({
        art: TEAMS[i][0],
        box: [0, 0, wide, wide * 0.72],
        css: { 'transform-origin': '50% 100%' },
        moves: [
          loop(
            {
              transform: [
                pose({ turn: side * 2, scale: [1.05, 0.93] }),
                pose({ y: -wide * 0.09, turn: -side * 5, scale: [0.97, 1.05] }),
              ],
            },
            at(230),
            i * at(115),
            'cubic-bezier(.3,0,.6,1)',
            true,
          ),
        ],
      }),
    ],
  });
};

const meeting = (set, play) => {
  const { upright, at, slam, hit } = play;
  const { width, height, small } = set;
  const measures = layOut(set, upright);
  const shake = upright ? { y: 1, x: 0.4 } : { x: 1, y: 0.4 };
  const jolt = (at0, size) =>
    move(
      {
        transform: [1, -0.8, 0.5, -0.25, 0].map(part =>
          pose({ x: shake.x * size * part, y: shake.y * size * part }),
        ),
      },
      at0,
      at(260),
      'ease-out',
    );
  return set.thing({
    box: [0, 0, width, height],
    moves: [jolt(slam, small * 0.022), jolt(hit, small * 0.03)],
    parts: [
      field(set, play, measures, 0),
      field(set, play, measures, 1),
      fighter(set, play, measures, 0),
      fighter(set, play, measures, 1),
    ],
  });
};

const burst = (set, { at, hit, open }, high) => {
  const [x, y] = set.middle;
  return set.picture('brag', {
    cx: x,
    cy: y,
    w: high * 1.36,
    moves: [
      move(
        { transform: [pose({ scale: 0.1, turn: -50 }), pose({ scale: 1 })] },
        hit - at(60),
        at(340),
        LAND,
      ),
      fade(0, 1, hit - at(60), at(40)),
      move({ transform: [pose({}), pose({ scale: 1.5, turn: 24 })] }, open, at(380), IN),
      fade(1, 0, open + at(120), at(260)),
    ],
  });
};

const spinningMedal = (set, { at, hit, open }, whole) =>
  set.thing({
    art: 'medalje',
    box: whole,
    css: { 'transform-origin': HEART_POINT },
    moves: [
      move(
        {
          transform: ['perspective(900px) rotateY(0deg)', 'perspective(900px) rotateY(1440deg)'],
        },
        at(400),
        hit - at(400),
        'cubic-bezier(.4,.1,.5,1)',
      ),
      move(
        {
          transform: [0, -26, 18, -10, 0].map(turn => `perspective(900px) rotateY(${turn}deg)`),
        },
        hit + at(60),
        open - hit - at(60),
        SOFT,
      ),
    ],
  });

const medal = (set, play, high) => {
  const { at, hit, open } = play;
  const { unit, camera } = set;
  const wide = (high * 270) / 376;
  const whole = [0, 0, wide, high];
  const { end, frames } = set.follow(MEDAL);
  const own = (DISC * unit * camera.zoom) / (wide * 0.874);
  return set.thing({
    box: [end[0] - wide * HEART[0], end[1] - high * HEART[1], wide, high],
    css: { 'transform-origin': HEART_POINT },
    moves: [
      move(frames, camera.at, camera.run, 'linear'),
      fade(0, 1, at(240), at(160)),
      move(
        { transform: [pose({}), pose({ scale: 3.6, turn: -14 })], opacity: [1, 0] },
        open + at(40),
        at(520),
        IN,
      ),
    ],
    parts: [
      set.thing({
        box: whole,
        css: { 'transform-origin': HEART_POINT },
        moves: [
          move(
            [
              { transform: pose({ scale: own }), easing: 'cubic-bezier(.5,0,.5,1)' },
              { transform: pose({ scale: 1.3 }), offset: 0.82, easing: IN },
              { transform: pose({ scale: 0.92 }), offset: 0.93, easing: OUT },
              { transform: pose({}) },
            ],
            at(360),
            hit - at(360) + at(80),
            'linear',
          ),
        ],
        parts: [spinningMedal(set, play, whole)],
      }),
    ],
  });
};

const confetti = (set, { compact, upright, at, hit, open }) => {
  const { height, small, random } = set;
  const [x, y] = set.middle;
  return Array.from({ length: compact ? 26 : 40 }, (_, i) => {
    const angle = -Math.PI / 2 + (random() - 0.5) * 4.4;
    const push = small * (0.5 + random() * 0.6);
    const from = hit + at(random() * 120);
    const spread = upright ? 0.62 : 1.05;
    const dx = Math.cos(angle) * push * spread;
    const dy = Math.sin(angle) * push * 0.8;
    const spin = (random() - 0.5) * 1100;
    return set.picture(CONFETTI[i % CONFETTI.length], {
      cx: x,
      cy: y,
      w: small * (0.036 + random() * 0.03),
      moves: [
        fade(0, 1, from, 1),
        move(
          [
            {
              transform: pose({ scale: 0.4 }),
              easing: 'cubic-bezier(.1,.7,.4,1)',
            },
            {
              transform: pose({ x: dx, y: dy, turn: spin * 0.4 }),
              offset: 0.32,
              easing: 'cubic-bezier(.5,0,.9,.8)',
            },
            { transform: pose({ x: dx * 1.3, y: height * 0.62, turn: spin }) },
          ],
          from,
          open + at(660) - from + at(random() * 160),
          'linear',
        ),
      ],
    });
  });
};

export const scene = {
  id: 'bydel',
  seed: 97,
  camera: ({ width, height, compact, on, at }) => ({
    aim: on(MEDAL),
    to: [width / 2, height / 2],
    zoom: compact ? 4.4 : 6.6,
    at: 60,
    run: at(1000),
    ease: smooth,
  }),
  stage(set, view) {
    const { width, height, upright, at } = view;
    const open = at(2300);
    const play = { ...view, slam: at(1050), hit: at(1500), open };
    const high = upright ? Math.min(height * 0.33, width * 0.78) : height * 0.52;
    set.put(
      meeting(set, play),
      burst(set, play, high),
      medal(set, play, high),
      ...confetti(set, play),
    );
    return { cut: at(1430), open, end: open + at(840) };
  },
};
