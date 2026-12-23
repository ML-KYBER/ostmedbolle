import { smooth } from '../door-town.js';
import { IN, LAND, OUT, fade, move, pose } from './kit.js';

const WINDOW = [126, 566];
const FACES = {
  green: [
    'linear-gradient(#2a6150 0 48.5%, #12332a 48.5% 51.5%, #1d4a3b 51.5%)',
    [
      'tal58',
      'op',
      'bolle',
      'tal42',
      'ned',
      'plus',
      'ost',
      'tal60',
      'minus',
      'smoer',
      'tal39',
      'kr',
      'kaffe',
    ],
  ],
  cream: [
    'linear-gradient(#fffaf0 0 48.5%, #d9ccb2 48.5% 51.5%, #f6ecd8 51.5%)',
    ['bolle', 'moerk58', 'op', 'ost', 'ned', 'moerkkr'],
  ],
  cheese: [
    'linear-gradient(#ffc566 0 48.5%, #d98a25 48.5% 51.5%, #ffb43f 51.5%)',
    ['moerkkr', 'bolle', 'moerk58', 'smoer'],
  ],
  orange: ['linear-gradient(#ff7a49 0 48.5%, #c9420f 48.5% 51.5%, #ff632c 51.5%)', ['kaffe', 'kr']],
};
const MIX = ['green', 'green', 'cream', 'green', 'green', 'cheese', 'green', 'green', 'orange'];
const SIDE = 'perspective(700px) rotateX(';

export const scene = {
  id: 'boers',
  seed: 11,
  camera: ({ width, height, compact, on, at }) => ({
    aim: on(WINDOW),
    to: [width * 0.5, height * 0.54],
    zoom: compact ? 4 : 5.6,
    at: 70,
    run: at(960),
    ease: smooth,
  }),
  stage(set, { compact, at }) {
    const { width, height, reach, random } = set;
    const cut = at(1420);
    const open = at(1980);
    const columns = Math.max(3, Math.round(width / (compact ? 98 : 172)));
    const wide = width / columns;
    const rows = Math.max(3, Math.round(height / wide));
    const high = height / rows;
    const from = set.on(WINDOW);
    const board = [];
    const face = (row, column) => {
      const around = [
        [0, -1],
        [-1, 0],
        [-1, -1],
        [-1, 1],
        [0, -2],
      ].map(([down, side]) => board[(row + down) * columns + column + side]);
      const pick = list => {
        const fresh = list.filter(name => !around.includes(name));
        const from = fresh.length ? fresh : list;
        return from[Math.floor(random() * from.length)];
      };
      const kind = MIX[(row * 4 + column * 7 + Math.floor(random() * 3)) % MIX.length];
      const sign = pick(FACES[kind][1]);
      board[row * columns + column] = sign;
      return look(kind, sign);
    };
    const look = (kind, sign) => ({
      art: sign,
      css: {
        background: FACES[kind][0],
        'border-radius': `${Math.round(wide * 0.09)}px`,
        'box-shadow': 'inset 0 0 0 2.5px #0d251e',
      },
    });
    const tiles = [];
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const box = [column * wide + 1, row * high + 1, wide - 2, high - 2];
        const far = Math.hypot(box[0] + wide / 2 - from[0], box[1] + high / 2 - from[1]) / reach;
        const inn = at(400 + Math.min(1, far) * 720 + random() * 60);
        const shut = inn + at(340);
        const out = open + at(((column / columns) * 0.45 + (row / rows) * 0.55) * 460);
        const flipIn = [`${SIDE}-90deg)`, `${SIDE}0deg)`];
        const flipOut = [`${SIDE}0deg)`, `${SIDE}90deg)`];
        const leave = move({ transform: flipOut }, out, at(330), IN);
        const again = random() < 0.24 ? Math.max(shut, at(1330 + random() * 200)) : 0;
        const plate = (look, moves) => {
          const { css, art } = look;
          return set.thing({
            box,
            css,
            moves,
            parts: [
              set.picture(art, {
                cx: (wide - 2) / 2,
                cy: (high - 2) / 2,
                w: Math.min(wide, high) * 0.78,
              }),
            ],
          });
        };
        if (again) {
          const half = at(130);
          tiles.push(
            plate(face(row, column), [
              move({ transform: flipIn }, inn, at(340), LAND),
              move({ transform: flipOut }, again, half, IN),
            ]),
            plate(face(row, column), [
              move({ transform: flipIn }, again + half, at(300), LAND),
              leave,
            ]),
          );
        } else
          tiles.push(
            plate(face(row, column), [move({ transform: flipIn }, inn, at(340), LAND), leave]),
          );
      }
    set.put(
      set.thing({
        box: [0, 0, width, height],
        css: { background: '#0d251e' },
        moves: [fade(0, 1, at(1230), at(120)), fade(1, 0, open, at(120))],
      }),
      ...tiles,
    );
    const { end, frames } = set.follow(WINDOW);
    const arrow = 172 * set.unit * set.camera.zoom;
    set.put(
      set.thing({
        box: [0, 0, width, height],
        moves: [
          move(
            [
              { transform: 'none', opacity: 1 },
              { transform: pose({ x: width * 0.16, y: -height * 0.16, scale: 1.12 }), opacity: 1 },
              { transform: pose({ x: width * 1.05, y: -height * 1.1, scale: 1.5 }), opacity: 1 },
            ],
            at(760),
            at(620),
            IN,
          ),
        ],
        parts: [
          set.picture('pil', {
            cx: end[0],
            cy: end[1] - 0.4 * set.unit * set.camera.zoom,
            w: arrow,
            moves: [
              {
                ...move(frames, set.camera.at, set.camera.run, 'linear'),
              },
            ],
          }),
        ],
      }),
    );
    const bell = Math.min(width * 0.44, height * 0.34, 300);
    const middle = width / 2;
    set.put(
      set.thing({
        box: [middle - bell / 2, 0, bell, bell],
        moves: [
          move(
            { transform: [pose({ y: -bell * 1.3 }), pose({})] },
            at(980),
            at(460),
            'cubic-bezier(.25,1.35,.5,1)',
          ),
          move({ transform: [pose({}), pose({ y: -bell * 1.4 })] }, open, at(360), IN),
        ],
        parts: [
          set.picture('klokke', {
            cx: bell / 2,
            cy: bell * 0.506,
            w: bell,
            css: { 'transform-origin': '50% 0' },
            moves: [
              move(
                {
                  transform: [0, 17, -14, 10, -6, 2, 0].map(turn => pose({ turn })),
                },
                at(1240),
                at(1150),
                'ease-in-out',
              ),
            ],
          }),
        ],
      }),
      ...[-1, 1].map(side =>
        set.picture(side < 0 ? 'kling-v' : 'kling-h', {
          cx: middle + side * bell * 0.78,
          cy: bell * 0.6,
          w: bell * 0.42,
          moves: [
            move(
              {
                opacity: [0, 1, 1, 0, 1, 0],
                transform: [0.6, 1, 1.06, 1.1, 1.12, 1.2].map(scale =>
                  pose({ x: side * (scale - 1) * 40, scale }),
                ),
              },
              at(1290),
              at(660),
              OUT,
            ),
          ],
        }),
      ),
    );
    return { cut, open, end: open + at(840) };
  },
};
