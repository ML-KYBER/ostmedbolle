import { smooth } from '../door-town.js';
import { IN, OUT, SOFT, fade, loop, move, pose } from './kit.js';

const DOOR = [260, 690];
const DAY = { '--rude': '#cfeafa', '--sky-fyld': '#ffffff', '--sky-kant': '#2b1d14' };
const NIGHT = { '--rude': '#2b3768', '--sky-fyld': '#46528c', '--sky-kant': '#10182e' };
const STARS = [
  [31, 38],
  [44, 27],
  [58, 34],
  [69, 29],
  [73, 47],
  [64, 63],
  [52, 72],
  [38, 66],
  [27, 55],
];
const DAY_SKY = 'radial-gradient(circle, #ffffff 0, #e4f3fd 16%, #b9dff8 46%)';
const NIGHT_SKY = [
  ...STARS.map(([x, y], i) => {
    const size = 0.1 + (i % 3) * 0.05;
    return `radial-gradient(circle at ${x}% ${y}%, #fff6d8 0 ${size}%, #fff6d800 ${size + 0.06}%)`;
  }),
  'radial-gradient(circle, #fff3cf 0, #a9a6d6 7%, #4b5596 22%, #1c2552 50%)',
].join(', ');
const CLOUDS = [
  [-0.9, -0.5, 0.62, 'sky-1'],
  [0.95, -0.34, 0.7, 'sky-2'],
  [-0.84, 0.3, 0.8, 'sky-2'],
  [0.9, 0.46, 0.66, 'sky-1'],
  [0.12, -0.92, 0.56, 'sky-2'],
  [-0.2, 0.9, 0.74, 'sky-1'],
];

export const scene = {
  id: 'taarnet',
  seed: 71,
  camera: ({ width, height, compact, on, at }) => ({
    aim: on(DOOR),
    to: [width / 2, height / 2],
    zoom: compact ? 4.6 : 7.4,
    at: 80,
    run: at(1000),
    ease: smooth,
  }),
  stage(set, { night, at }) {
    const { width, height, small, reach, unit, camera } = set;
    const [x, y] = set.middle;
    const cut = at(1560);
    const open = at(2240);
    const size = reach * 1.05;
    const { end, frames } = set.follow(DOOR);
    const own = (66 * unit * camera.zoom) / size;
    const shaft = size * 1.42;
    const inner = (size - shaft) / 2;
    set.put(
      set.thing({
        box: [end[0] - size / 2, end[1] - size / 2, size, size],
        moves: [move(frames, camera.at, camera.run, 'linear'), fade(1, 0, open - at(70), at(40))],
        parts: [
          set.thing({
            box: [0, 0, size, size],
            css: {
              'border-radius': '50%',
              overflow: 'hidden',
              background: '#d9a066',
              'box-shadow': '0 0 0 8px #2b1d14',
            },
            moves: [
              move(
                { transform: [pose({ scale: own * 0.3 }), pose({ scale: 1 })] },
                at(360),
                at(820),
                IN,
              ),
              fade(0, 1, at(340), at(120)),
            ],
            parts: [
              set.thing({
                art: 'spiral',
                css: night ? NIGHT : DAY,
                box: [inner, inner, shaft, shaft],
                moves: [
                  move(
                    {
                      transform: [
                        pose({ scale: 0.56, turn: 0 }),
                        pose({ scale: 1.75, turn: -640 }),
                      ],
                    },
                    at(340),
                    open + at(200) - at(340),
                    'cubic-bezier(.35,.15,.55,.95)',
                  ),
                ],
              }),
            ],
          }),
        ],
      }),
    );
    const sky = reach * 1.06;
    set.put(
      set.thing({
        box: [x - sky / 2, y - sky / 2, sky, sky],
        css: {
          background: night ? NIGHT_SKY : DAY_SKY,
          'border-radius': '50%',
          'box-shadow': '0 0 0 10px #2b1d14',
        },
        moves: [
          move(
            [
              { transform: pose({ scale: 0.012 }), easing: 'cubic-bezier(.3,.2,.6,.8)' },
              {
                transform: pose({ scale: 0.12 }),
                offset: 0.52,
                easing: 'cubic-bezier(.6,0,.8,.7)',
              },
              { transform: pose({ scale: 1 }) },
            ],
            at(760),
            open - at(760) - at(80),
            'linear',
          ),
          fade(0, 1, at(740), at(100)),
          fade(1, 0, open + at(120), at(520), 'ease-in-out'),
        ],
      }),
    );
    set.put(
      ...CLOUDS.map(([dx, dy, share, name], i) => {
        const w = Math.max(width * 0.62, small * 0.9) * share;
        const [wide, high] = set.sizeOf(name);
        const tall = (w * high) / wide;
        return set.thing({
          box: [x - w / 2, y - tall / 2, w, tall],
          css: night ? NIGHT : DAY,
          parts: [
            set.thing({
              art: name,
              box: [0, 0, w, tall],
              moves: [
                loop(
                  { transform: [pose({ x: -w * 0.02 }), pose({ x: w * 0.02, y: -w * 0.012 })] },
                  1700 + i * 230,
                  -i * 640,
                  'ease-in-out',
                  true,
                ),
              ],
            }),
          ],
          moves: [
            move(
              [
                {
                  transform: pose({ x: dx * width * 0.04, y: dy * height * 0.04, scale: 0.04 }),
                  opacity: 0,
                },
                {
                  transform: pose({ x: dx * width * 0.12, y: dy * height * 0.12, scale: 0.3 }),
                  opacity: 1,
                  offset: 0.4,
                },
                {
                  transform: pose({ x: dx * width * 0.34, y: dy * height * 0.34, scale: 1 }),
                  opacity: 1,
                },
              ],
              at(1500 + i * 36),
              open - at(1500 + i * 36) - at(20),
              'cubic-bezier(.4,.1,.6,.9)',
            ),
            move(
              {
                transform: [
                  pose({ x: dx * width * 0.34, y: dy * height * 0.34, scale: 1 }),
                  pose({ x: dx * (width * 0.6 + w), y: dy * (height * 0.6 + w * 0.5), scale: 1.5 }),
                ],
              },
              open + at(i * 22),
              at(780),
              SOFT,
            ),
          ],
        });
      }),
    );
    const w = small * 0.3;
    set.put(
      set.naut({
        cx: x,
        cy: y,
        w,
        run: true,
        moves: [
          move(
            [
              { transform: pose({ x: -width * 0.05, y: height * 0.9, scale: 1.3, turn: -8 }) },
              {
                transform: pose({ x: width * 0.13, y: height * 0.24, scale: 0.92, turn: 14 }),
                offset: 0.3,
              },
              {
                transform: pose({ x: width * 0.1, y: height * 0.06, scale: 0.6, turn: -30 }),
                offset: 0.52,
              },
              {
                transform: pose({ x: -width * 0.04, y: -height * 0.02, scale: 0.34, turn: -120 }),
                offset: 0.72,
              },
              { transform: pose({ x: 0, y: 0, scale: 0.02, turn: -300 }) },
            ],
            at(900),
            at(1150),
            OUT,
          ),
          fade(1, 0, at(1960), at(80)),
        ],
      }),
    );
    return {
      cut,
      open,
      end: open + at(900),
      wait: 2600,
      ready: ['#taarn', 'data-nicher', '0'],
      moveIn: '',
    };
  },
};
