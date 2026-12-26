import { smooth } from '../../core/easing.js';
import { IN, SOFT, fade, loop, move, pose } from './kit.js';

const SLIT = [172, 104];
const SPACE = '#03040a';
const GLOW =
  'radial-gradient(circle, #fff6d8 0 13%, #ffd27a 20%, #ffb43f 30%, #ff632c99 42%, #ff632c22 58%, #ff632c00 70%)';
const WORLDS = [
  ['bollekloden', 1080, [-0.86, -0.34], 0.66, -26],
  ['ostekloden', 1330, [0.74, -0.42], 0.5, 40],
  ['saturn', 1600, [0.5, 0.78], 0.58, -34],
  ['ostekloden', 1700, [-0.5, 0.86], 0.32, 30],
];

const holeOf = set => {
  const { reach, unit, camera } = set;
  const size = reach * 1.06;
  const own = (58 * unit * camera.zoom) / size;
  const { end, frames } = set.follow(SLIT);
  const disc = [end[0] - size / 2, end[1] - size / 2, size, size];
  return { size, own, frames, disc };
};

const darkness = (set, { at, open }, { size, own, frames, disc }) => {
  const { camera } = set;
  return set.thing({
    box: disc,
    moves: [
      move(frames, camera.at, camera.run, 'linear'),
      fade(1, 0, open + at(60), at(560), 'ease-in-out'),
    ],
    parts: [
      set.thing({
        box: [0, 0, size, size],
        css: { background: SPACE, 'border-radius': '50%' },
        moves: [
          move(
            { transform: [pose({ scale: own * 0.2 }), pose({ scale: 1 })] },
            at(400),
            at(640),
            SOFT,
          ),
          fade(0, 1, at(380), at(120)),
        ],
      }),
    ],
  });
};

const starField = (set, { at, open }) => {
  const [x, y] = set.middle;
  const wide = set.reach * 1.05;
  const field = [x - wide / 2, y - wide / 2, wide, wide];
  return [
    set.thing({
      box: field,
      moves: [
        fade(0, 1, at(960), at(300)),
        fade(1, 0, open, at(480)),
        move(
          { transform: [pose({ scale: 1 }), pose({ scale: 1.5, turn: 14 })] },
          at(900),
          open - at(900) + at(700),
          'linear',
        ),
      ],
      parts: [set.thing({ art: 'stjerner', box: [0, 0, wide, wide] })],
    }),
    set.thing({
      box: field,
      moves: [fade(0, 1, at(900), at(260)), fade(1, 0, open, at(420))],
      parts: [0, 1, 2].map(i =>
        set.thing({
          art: 'streger',
          box: [0, 0, wide, wide],
          moves: [
            loop(
              [
                { transform: pose({ scale: 0.3, turn: i * 40 }), opacity: 0 },
                { transform: pose({ scale: 0.62, turn: i * 40 }), opacity: 1, offset: 0.35 },
                { transform: pose({ scale: 1.25, turn: i * 40 }), opacity: 1, offset: 0.75 },
                { transform: pose({ scale: 1.9, turn: i * 40 }), opacity: 0 },
              ],
              at(1080),
              -at(i * 360),
              IN,
            ),
          ],
        }),
      ),
    }),
  ];
};

const sunrise = (set, { upright, at, open }) => {
  const { height, small } = set;
  const [x, y] = set.middle;
  const sun = small * 1.15;
  return set.thing({
    box: [x - sun / 2, y - sun / 2, sun, sun],
    css: { background: GLOW, 'border-radius': '50%' },
    moves: [
      move(
        { transform: [pose({ scale: 0.02 }), pose({ scale: 0.72 })] },
        at(1180),
        open - at(1180),
        IN,
      ),
      move(
        {
          transform: [pose({ scale: 0.72 }), pose({ y: upright ? -height * 0.05 : 0, scale: 0.3 })],
          opacity: [1, 0],
        },
        open,
        at(620),
        SOFT,
      ),
    ],
  });
};

const worlds = (set, { at }) => {
  const { width, height, small } = set;
  const [x, y] = set.middle;
  return WORLDS.map(([name, start, [dx, dy], share, turn]) => {
    const wideWorld = small * share;
    const away = [dx * (width / 2 + wideWorld), dy * (height / 2 + wideWorld)];
    const spot = (part, scale) =>
      pose({ x: away[0] * part, y: away[1] * part, scale, turn: turn * part });
    return set.picture(name, {
      cx: x,
      cy: y,
      w: wideWorld,
      moves: [
        move(
          [
            { transform: spot(0.06, 0.02), opacity: 0 },
            { transform: spot(0.12, 0.09), opacity: 1, offset: 0.16 },
            { transform: spot(0.3, 0.32), opacity: 1, offset: 0.52 },
            { transform: spot(1.12, 1.25), opacity: 1 },
          ],
          at(start),
          at(1150),
          'cubic-bezier(.35,.1,.7,.6)',
        ),
      ],
    });
  });
};

const spaceman = (set, { at }) => {
  const { width, height, small } = set;
  const [x, y] = set.middle;
  return set.naut({
    cx: x,
    cy: y,
    w: small * 0.34,
    moves: [
      move(
        [
          { transform: pose({ x: -width * 0.05, y: height * 0.05, scale: 0.05, turn: -40 }) },
          {
            transform: pose({ x: -width * 0.16, y: height * 0.1, scale: 0.55, turn: 30 }),
            offset: 0.4,
          },
          {
            transform: pose({ x: width * 0.02, y: -height * 0.12, scale: 0.95, turn: 150 }),
            offset: 0.72,
          },
          { transform: pose({ x: width * 0.42, y: -height * 0.72, scale: 1.5, turn: 290 }) },
        ],
        at(1100),
        at(1750),
        'linear',
      ),
      fade(0, 1, at(1100), at(140)),
    ],
  });
};

const rings = (set, { at }, { size, own, frames, disc }) => {
  const { camera } = set;
  return set.thing({
    box: disc,
    moves: [move(frames, camera.at, camera.run, 'linear')],
    parts: [3, 2, 1, 0].map(i => {
      const start = at(400 + i * 170);
      return set.thing({
        art: 'ring',
        box: [0, 0, size, size],
        moves: [
          move(
            { transform: [pose({ scale: own * 0.5 }), pose({ scale: 4.4, turn: 50 })] },
            start,
            at(1040),
            'cubic-bezier(.55,0,.9,.5)',
          ),
          fade(0, 1, start, at(130)),
          fade(1, 0, start + at(950), at(80)),
        ],
      });
    }),
  });
};

export const scene = {
  id: 'galaksen',
  seed: 61,
  camera: ({ width, height, compact, on, at }) => ({
    aim: on(SLIT),
    to: [width / 2, height / 2],
    zoom: compact ? 5 : 8,
    at: 60,
    run: at(1040),
    ease: smooth,
  }),
  stage(set, view) {
    const { at } = view;
    const open = at(2150);
    const play = { ...view, open };
    const hole = holeOf(set);
    set.put(
      darkness(set, play, hole),
      ...starField(set, play),
      sunrise(set, play),
      ...worlds(set, play),
      spaceman(set, play),
      rings(set, play, hole),
    );
    return {
      cut: at(1500),
      open,
      end: open + at(700),
      wait: 2600,
      ready: ['#galakse', 'data-planeter', '0'],
      moveIn: '',
    };
  },
};
