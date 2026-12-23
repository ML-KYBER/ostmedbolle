import { smooth } from '../door-town.js';
import { OUT, SOFT, fade, loop, move, pose } from './kit.js';

const OVEN = [356.4, 528];
const MOUTH = [33.6, 53.6];
const WALL = [-0.6905, -0.619, 2.381];
const GLOW =
  'radial-gradient(circle at 50% 74%, #ffd27a 0, #ff9a3c 16%, #de5c1f 34%, #8f2f14 56%, #3a150c 76%)';
const DUSK = '#3a150c';
const STEAM = ['#fffaf0', '#f0e4cf', '#e7d8be'];
const NIGHT_STEAM = ['#cfc1b2', '#bfb0a0', '#b4a493'];
const FLAMES = ['flamme-a', 'flamme-b', 'flamme-c'];

export const scene = {
  id: 'bag',
  seed: 37,
  camera: ({ width, height, compact, on, at }) => ({
    aim: on(OVEN),
    to: [width / 2, height / 2],
    zoom: compact ? 4.6 : 6.6,
    at: 60,
    run: at(1000),
    ease: smooth,
  }),
  stage(set, { compact, upright, night, at }) {
    const { width, height, small, reach, unit, camera, random } = set;
    const [x, y] = set.middle;
    const open = at(2400);
    const mouth = reach * 1.05;
    const { end, frames } = set.follow(OVEN);
    const own = MOUTH.map(size => (size * unit * camera.zoom) / mouth);
    const wall = [mouth * WALL[0], mouth * WALL[1], mouth * WALL[2], mouth * WALL[2]];
    const floor = mouth / 2 - height / 2;
    const approach = Array.from({ length: 17 }, (_, i) => {
      const rest = 1 - smooth(i / 16);
      return { transform: pose({ scale: own.map(size => size ** rest) }) };
    });
    const blaze = floor + height * (upright ? 0.3 : 0.4);
    const flameWide = (blaze * 160) / 204;
    const gap = width / (upright ? 4 : 5);
    const count = Math.ceil((mouth * 0.96) / gap);
    const fire = Array.from({ length: count }, (_, i) => {
      const tall = 0.72 + random() * 0.36;
      return set.thing({
        art: FLAMES[i % 3],
        box: [
          mouth / 2 + (i - (count - 1) / 2) * gap - (flameWide * tall) / 2,
          mouth - blaze * tall + 6,
          flameWide * tall,
          blaze * tall,
        ],
        css: { 'transform-origin': '50% 100%' },
        moves: [
          loop(
            {
              transform: [
                pose({ scale: [1, 0.9], turn: -2 }),
                pose({ scale: [0.94, 1.1], turn: 2 }),
              ],
            },
            at(230 + random() * 190),
            -at(random() * 300),
            'ease-in-out',
            true,
          ),
        ],
      });
    });
    const sparks = Array.from({ length: compact ? 12 : 20 }, (_, i) => {
      const size = small * (0.008 + random() * 0.012);
      return set.thing({
        box: [
          mouth / 2 + (random() - 0.5) * width,
          mouth / 2 + height * (0.1 + random() * 0.34),
          size,
          size,
        ],
        css: { background: i % 3 ? '#ffd27a' : '#fff0a8', 'border-radius': '50%' },
        moves: [
          loop(
            {
              transform: [
                pose({}),
                pose({ x: small * 0.04 * (i % 2 ? 1 : -1), y: -height * 0.3 }),
                pose({ y: -height * (0.5 + random() * 0.3), scale: 0.3 }),
              ],
              opacity: [0, 1, 0],
            },
            at(900 + random() * 900),
            -at(random() * 1500),
          ),
        ],
      });
    });
    const board = upright ? Math.min(width * 0.86, height * 0.5) : height * 0.74;
    const bun = board * 0.41;
    const seats = [0, 1, 2].flatMap(row =>
      [-1, 1].map(side => [board / 2 + side * board * 0.215, board * (0.2 + row * 0.27)]),
    );
    const order = [2, 5, 0, 3, 4, 1];
    const pop = i => at(1640) + order[i] * at(98);
    const loaves = seats.flatMap(([cx, cy], i) => {
      const wobble = loop(
        { transform: [pose({ scale: [1, 0.95] }), pose({ scale: [0.97, 1.03] })] },
        at(300 + i * 17),
        -at(i * 90),
        'ease-in-out',
        true,
      );
      return [
        set.thing({
          box: [cx - bun / 2, cy - bun / 2, bun, bun],
          css: { 'transform-origin': '50% 88%' },
          moves: [
            move(
              { transform: [pose({}), pose({ scale: [1.16, 0.8] }), pose({ scale: 1.14 })] },
              pop(i) - at(110),
              at(170),
              SOFT,
            ),
            fade(1, 0, pop(i) + at(40), at(30)),
          ],
          parts: [
            set.thing({
              art: 'dej',
              box: [0, 0, bun, bun],
              css: { 'transform-origin': '50% 88%' },
              moves: [wobble],
            }),
          ],
        }),
        set.picture(i % 2 ? 'bolle-b' : 'bolle-a', {
          cx,
          cy,
          w: bun,
          css: { 'transform-origin': '50% 88%' },
          moves: [
            fade(0, 1, pop(i) + at(20), at(30)),
            move(
              {
                transform: [
                  pose({ scale: [1.2, 0.76] }),
                  pose({ y: -bun * 0.24, scale: [0.94, 1.1], turn: i % 2 ? 6 : -6 }),
                  pose({ scale: [1.06, 0.92] }),
                  pose({}),
                ],
              },
              pop(i) + at(20),
              at(380),
              'ease-out',
            ),
          ],
        }),
        ...[-1, 0, 1].map(side => {
          const far = 0.62 + random() * 0.5;
          const size = bun * (0.2 + random() * 0.2);
          return set.thing({
            box: [cx + side * bun * 0.24 - size / 2, cy - bun * 0.2 - size / 2, size, size],
            css: { background: '#fffaf0', 'border-radius': '50%' },
            moves: [
              move(
                {
                  transform: [
                    pose({ scale: 0.2 }),
                    pose({ x: side * bun * 0.16, y: -bun * far * 0.55 }),
                    pose({ x: side * bun * (0.2 + random() * 0.2), y: -bun * far, scale: 1.35 }),
                  ],
                  opacity: [0, 0.92, 0],
                },
                pop(i) + at(20 + random() * 70),
                at(460 + random() * 160),
                OUT,
              ),
            ],
          });
        }),
      ];
    });
    const nap = [seats[0], seats[3], seats[4]].map(([cx, cy], i) =>
      set.picture('sover', {
        cx: cx + bun * 0.42,
        cy: cy - bun * 0.3,
        w: bun * 0.27,
        moves: [
          move(
            [
              { transform: pose({ scale: 0.3 }), opacity: 0 },
              {
                transform: pose({ x: bun * 0.08, y: -bun * 0.2, turn: 10 }),
                opacity: 1,
                offset: 0.4,
              },
              {
                transform: pose({ x: -bun * 0.04, y: -bun * 0.46, turn: -8, scale: 1.2 }),
                opacity: 0,
              },
            ],
            at(1250 + i * 90),
            at(520),
            'linear',
          ),
        ],
      }),
    );
    const boardTop = height * (upright ? 0.5 : 0.52) - board * 0.52;
    set.put(
      set.thing({
        box: [0, 0, width, height],
        css: { background: DUSK },
        moves: [fade(0, 1, at(420), at(560), SOFT), fade(1, 0, at(1500), 1)],
      }),
      set.thing({
        box: [end[0] - mouth / 2, end[1] - mouth / 2, mouth, mouth],
        moves: [
          move(frames, camera.at, camera.run, 'linear'),
          fade(0, 1, at(240), at(160)),
          fade(1, 0, open - at(24), 1),
        ],
        parts: [
          set.thing({
            box: [0, 0, mouth, mouth],
            moves: [move(approach, at(380), at(980), 'linear')],
            parts: [
              set.thing({
                box: [0, 0, mouth, mouth],
                css: {
                  background: GLOW,
                  overflow: 'hidden',
                  'border-radius': `${mouth / 2}px ${mouth / 2}px 0 0`,
                },
                parts: [...sparks, ...fire],
              }),
              set.thing({
                art: 'mur',
                box: wall,
                moves: [fade(0, 1, at(400), at(240)), fade(1, 0, at(1370), 1)],
              }),
              set.thing({ art: 'bue', box: wall, moves: [fade(1, 0, at(1370), 1)] }),
            ],
          }),
          set.thing({
            box: [mouth / 2 - board / 2, mouth / 2 - y + boardTop, board, (board * 1100) / 600],
            moves: [
              move(
                { transform: [pose({ y: height * 1.1 }), pose({})] },
                at(1080),
                at(480),
                'cubic-bezier(.2,.9,.35,1.06)',
              ),
              fade(0, 1, at(1070), 1),
            ],
            parts: [
              set.thing({ art: 'spade', box: [0, 0, board, (board * 1100) / 600] }),
              ...loaves,
              ...nap,
            ],
          }),
        ],
      }),
    );
    const steam = night ? NIGHT_STEAM : STEAM;
    const heads = upright ? 4 : 7;
    const head = (width / heads) * 1.55;
    const bank = height * 1.12;
    const rows = Math.max(4, Math.round(bank / (head * 0.52)));
    const puffs = Array.from({ length: rows + 1 }, (_, row) =>
      Array.from({ length: heads + 1 }, (_, i) => {
        const size = head * (0.86 + random() * 0.3);
        const cx =
          20 + ((i + (row % 2 ? 0.5 : 0)) * width) / heads + (random() - 0.5) * head * 0.16;
        const cy = (row * bank) / rows + (random() - 0.5) * head * 0.14;
        return set.thing({
          box: [cx - size / 2, cy - size / 2, size, size],
          css: {
            background: steam[0],
            'border-radius': '50%',
            'box-shadow': `inset ${-size * 0.045}px ${-size * 0.075}px 0 ${steam[1 + ((row + i) % 2)]}`,
          },
          moves: [
            loop(
              { transform: [pose({ scale: 0.95 }), pose({ scale: 1.06, y: -size * 0.04 })] },
              at(430 + random() * 260),
              -at(random() * 500),
              'ease-in-out',
              true,
            ),
          ],
        });
      }),
    )
      .reverse()
      .flat();
    const travel = bank + head;
    set.put(
      set.thing({
        box: [-20, (height - bank) / 2, width + 40, bank],
        moves: [
          move({ transform: [pose({ y: travel }), pose({})] }, open - at(480), at(450), SOFT),
          move({ transform: [pose({}), pose({ y: -travel })] }, open, at(760), SOFT),
        ],
        parts: [
          set.thing({ box: [0, 0, width + 40, bank], css: { background: steam[0] } }),
          ...puffs,
        ],
      }),
    );
    return {
      cut: at(1500),
      open,
      end: open + at(770),
      moveIn: '',
      wait: 2600,
      ready: ['#spil', 'data-lage', ''],
    };
  },
};
