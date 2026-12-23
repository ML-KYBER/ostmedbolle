import { smooth } from '../door-town.js';
import { IN, LAND, OUT, SOFT, fade, loop, mix, move, pose } from './kit.js';

const RECORD = [160, 116];
const RECORD_WIDTH = 124;
const BARS = ['#ff9ac8', '#7cc8f2', '#ffb43f', '#ff9ac8', '#7cc8f2'];
const BEAMS = [
  [0.1, -24, 12, '#ff9ac8'],
  [0.36, 16, -20, '#7cc8f2'],
  [0.64, -18, 18, '#ffb43f'],
  [0.9, 22, -14, '#ff9ac8'],
];

export const scene = {
  id: 'tek',
  seed: 23,
  camera: ({ width, height, compact, on, at }) => ({
    aim: on(RECORD),
    to: [width / 2, height / 2],
    zoom: compact ? 3.6 : 5.2,
    at: 60,
    run: at(1080),
    ease: smooth,
  }),
  stage(set, { compact, upright, at }) {
    const { width, height, small, reach, random } = set;
    const open = at(2150);
    const size = reach * 1.12;
    const { end, frames } = set.follow(RECORD);
    const own = (RECORD_WIDTH * set.unit * set.camera.zoom) / size;
    const whole = [0, 0, size, size];
    const away = width / 2 + size / 2;
    set.put(
      set.thing({
        box: [end[0] - size / 2, end[1] - size / 2, size, size],
        moves: [
          move(
            { transform: [pose({}), pose({ x: -away, turn: -(away / (Math.PI * size)) * 360 })] },
            open,
            at(860),
            IN,
          ),
        ],
        parts: [
          set.thing({
            box: whole,
            moves: [move(frames, set.camera.at, set.camera.run, 'linear')],
            parts: [
              set.thing({
                box: whole,
                moves: [
                  move(
                    { transform: [pose({ scale: own }), pose({ scale: 1 })] },
                    at(420),
                    at(960),
                    SOFT,
                  ),
                ],
                parts: [
                  set.thing({
                    art: 'plade',
                    box: whole,
                    moves: [loop({ transform: ['rotate(0deg)', 'rotate(360deg)'] }, 3400)],
                  }),
                  set.thing({ art: 'glans', box: whole }),
                ],
              }),
            ],
          }),
        ],
      }),
    );
    set.put(
      ...BEAMS.map(([x, from, to, color], i) =>
        set.thing({
          box: [width * x - small * 0.34, -height * 0.06, small * 0.68, height * 1.25],
          css: { 'transform-origin': '50% 0' },
          moves: [
            fade(0, 1, at(980 + i * 70), at(420)),
            fade(1, 0, open, at(300)),
            loop(
              { transform: [`rotate(${from}deg)`, `rotate(${to}deg)`] },
              at(900 + i * 130),
              0,
              'ease-in-out',
              true,
            ),
          ],
          parts: [
            set.thing({
              box: [0, 0, small * 0.68, height * 1.25],
              css: {
                background: `linear-gradient(${color}, transparent 92%)`,
                'clip-path': 'polygon(47% 0, 53% 0, 100% 100%, 0 100%)',
                opacity: 0.42,
              },
            }),
          ],
        }),
      ),
    );
    const count = upright ? 9 : 19;
    const slot = width / count;
    const high = Math.min(height * 0.3, 260);
    set.put(
      set.thing({
        box: [0, height - high, width, high + 8],
        moves: [
          move({ transform: [pose({ y: high + 20 }), pose({})] }, at(900), at(560), OUT),
          move({ transform: [pose({}), pose({ y: high + 20 })] }, open, at(420), IN),
        ],
        parts: Array.from({ length: count }, (_, i) =>
          set.thing({
            box: [i * slot + slot * 0.12, 0, slot * 0.76, high + 10],
            css: {
              background: BARS[i % BARS.length],
              border: '3px solid #2b1d14',
              'box-sizing': 'border-box',
              'border-radius': '6px',
              'transform-origin': '50% 100%',
            },
            moves: [
              loop(
                {
                  transform: [
                    `scaleY(${mix(0.18, 0.4, random())})`,
                    `scaleY(${mix(0.6, 1, random())})`,
                  ],
                },
                at(mix(190, 330, random())),
                -at(300 * random()),
                'ease-in-out',
                true,
              ),
            ],
          }),
        ),
      }),
    );
    const armHigh = Math.min(height * 0.56, width * 0.9);
    const armWide = (armHigh * 240) / 430;
    set.put(
      set.thing({
        box: [width / 2 + size * 0.055, height / 2 - armHigh * 0.98, armWide, armHigh],
        css: { 'transform-origin': '73% 15%' },
        moves: [
          move(
            { transform: [pose({ x: width * 0.7, turn: -46 }), pose({ turn: -26 })] },
            at(860),
            at(480),
            OUT,
          ),
          move({ transform: [pose({ turn: -26 }), pose({ turn: 0 })] }, at(1340), at(300), LAND),
          move({ transform: [pose({}), pose({ x: width * 0.75, turn: -40 })] }, open, at(480), IN),
        ],
        parts: [set.thing({ art: 'arm', box: [0, 0, armWide, armHigh] })],
      }),
    );
    const notes = compact ? 7 : 10;
    set.put(
      ...Array.from({ length: notes }, (_, i) => {
        const angle = -Math.PI / 2 + ((i * 2.4) % 6.283) + random() * 0.3;
        const far = reach * 0.62;
        const at0 = at(1180 + (i * 620) / (notes - 1));
        const wide = small * mix(0.13, 0.2, random());
        const spot = (share, scale, turn) =>
          pose({
            x: Math.cos(angle + share * 0.5) * far * share,
            y: Math.sin(angle + share * 0.5) * far * share,
            scale,
            turn,
          });
        return set.picture(i % 2 ? 'node' : 'noder', {
          cx: width / 2,
          cy: height / 2,
          w: wide,
          moves: [
            move(
              [
                { transform: spot(0.08, 0.2, -30), opacity: 0 },
                { transform: spot(0.3, 1, 14), opacity: 1, offset: 0.3 },
                { transform: spot(0.65, 1.15, -12), opacity: 1, offset: 0.65 },
                { transform: spot(1.1, 1.3, 20), opacity: 1 },
              ],
              at0,
              at(1250),
              'cubic-bezier(.3,.5,.7,1)',
            ),
          ],
        });
      }),
    );
    return { cut: open, open, end: open + at(900) };
  },
};
