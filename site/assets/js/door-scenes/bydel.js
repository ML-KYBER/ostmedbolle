import { smooth } from '../door-town.js';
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
  stage(set, { compact, upright, night, at }) {
    const { width, height, small, unit, camera, random } = set;
    const [x, y] = set.middle;
    const slam = at(1050);
    const hit = at(1500);
    const open = at(2300);
    const margin = small * 0.2;
    const skew = upright ? `skewY(-${SLANT}deg)` : `skewX(-${SLANT}deg)`;
    const depth = (upright ? width : height) * 0.12 + 30;
    const slab = upright
      ? [width + margin * 2, height / 2 + depth]
      : [width / 2 + depth, height + margin * 2];
    const away = side =>
      upright ? { y: side * (height / 2 + depth + 20) } : { x: side * (width / 2 + depth + 20) };
    const seats = upright
      ? [
          [width * 0.37, height * 0.215],
          [width * 0.63, height * 0.79],
        ]
      : [
          [width * 0.195, height * 0.56],
          [width * 0.805, height * 0.56],
        ];
    const wide = upright ? width * 0.68 : Math.min(width * 0.29, height * 0.52);
    const halves = TEAMS.map(([name, day, dark], i) => {
      const side = i ? 1 : -1;
      const far = pose(away(side));
      const box = upright
        ? [-margin, i ? y : y - slab[1], ...slab]
        : [i ? x : x - slab[0], -margin, ...slab];
      const late = at(70);
      const leave = open + at(40 + i * 60);
      return [
        set.thing({
          box,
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
            move({ transform: [`${pose({})} ${skew}`, `${far} ${skew}`] }, leave, at(560), IN),
          ],
          parts: [
            set.thing({
              art: 'prikker',
              box: [
                slab[0] / 2 - Math.max(...slab) / 2,
                slab[1] / 2 - Math.max(...slab) / 2,
                Math.max(...slab),
                Math.max(...slab),
              ],
            }),
          ],
        }),
        set.thing({
          box: [seats[i][0] - wide / 2, seats[i][1] - wide * 0.36, wide, wide * 0.72],
          moves: [
            move(
              { transform: [far, pose({})] },
              slam - at(380) + late,
              at(560),
              'cubic-bezier(.25,1.25,.5,1)',
            ),
            move({ transform: [pose({}), far] }, leave - at(30), at(540), IN),
          ],
          parts: [
            set.thing({
              art: name,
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
        }),
      ];
    });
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
    set.put(
      set.thing({
        box: [0, 0, width, height],
        moves: [jolt(slam, small * 0.022), jolt(hit, small * 0.03)],
        parts: [halves[0][0], halves[1][0], halves[0][1], halves[1][1]],
      }),
    );
    const high = upright ? Math.min(height * 0.33, width * 0.78) : height * 0.52;
    const medal = (high * 270) / 376;
    const { end, frames } = set.follow(MEDAL);
    const own = (DISC * unit * camera.zoom) / (medal * 0.874);
    const flash = high * 1.36;
    set.put(
      set.picture('brag', {
        cx: x,
        cy: y,
        w: flash,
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
      }),
      set.thing({
        box: [end[0] - medal * HEART[0], end[1] - high * HEART[1], medal, high],
        css: { 'transform-origin': `${HEART[0] * 100}% ${HEART[1] * 100}%` },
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
            box: [0, 0, medal, high],
            css: { 'transform-origin': `${HEART[0] * 100}% ${HEART[1] * 100}%` },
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
            parts: [
              set.thing({
                art: 'medalje',
                box: [0, 0, medal, high],
                css: { 'transform-origin': `${HEART[0] * 100}% ${HEART[1] * 100}%` },
                moves: [
                  move(
                    {
                      transform: [
                        'perspective(900px) rotateY(0deg)',
                        'perspective(900px) rotateY(1440deg)',
                      ],
                    },
                    at(400),
                    hit - at(400),
                    'cubic-bezier(.4,.1,.5,1)',
                  ),
                  move(
                    {
                      transform: [0, -26, 18, -10, 0].map(
                        turn => `perspective(900px) rotateY(${turn}deg)`,
                      ),
                    },
                    hit + at(60),
                    open - hit - at(60),
                    SOFT,
                  ),
                ],
              }),
            ],
          }),
        ],
      }),
    );
    set.put(
      ...Array.from({ length: compact ? 26 : 40 }, (_, i) => {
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
      }),
    );
    return { cut: at(1430), open, end: open + at(840) };
  },
};
