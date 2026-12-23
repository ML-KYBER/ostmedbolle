import { smooth } from '../door-town.js';
import { IN, LAND, OUT, SOFT, fade, loop, move, pose } from './kit.js';

const AWNING = [124, 404];
const AWNING_SIZE = [208, 48];
const FLAPS = 9;
const STRIPES = ['#ffb43f', '#fff9ee'];
const lines = (color, thick, gap) =>
  ['90deg, ', ''].map(
    turn =>
      `repeating-linear-gradient(${turn}${color} 0 ${thick}px, ${color}00 ${thick}px ${gap}px)`,
  );
const paper = (major, minor, ground) =>
  [...lines(major, 2, 150), ...lines(minor, 1.5, 30), ground].join(', ');
const PAPER = paper('#8fc7ea', '#cfe6f5', '#fffaf0');
const NIGHT_PRICE = { '--pris-fyld': '#8fe3c6', '--pris-kant': '#edeffa' };
const NIGHT_PAPER = paper('#53639f', '#34427a', '#222c58');
const ROLL = 'linear-gradient(#fffdf6, #f3e7cd 55%, #d9c9a4)';
const BUNS = ['bolle-a', 'bolle-b', 'bolle-c', 'bolle-d'];
const PILES = { small: [1, 3, 5, 9, 3, 2], wide: [1, 1, 3, 5, 8, 3, 2, 1, 1, 1, 1] };
const NOTES = {
  small: [
    ['seddel-bolle', 0.2, 0.94],
    ['seddel-kaffe', 0.51, 1.1],
    ['seddel-ost', 0.82, 0.94],
  ],
  wide: [
    ['seddel-bolle', 0.279, 1.04],
    ['seddel-kaffe', 0.51, 0.94],
    ['seddel-ost', 0.75, 1.04],
    ['seddel-smoer', 0.08, 0.92],
    ['seddel-smoer', 0.93, 0.92],
  ],
};

export const scene = {
  id: 'indeks',
  seed: 59,
  camera: ({ width, compact, on, at }) => ({
    aim: on(AWNING),
    to: [width / 2, -12],
    zoom: compact ? 3.6 : 6.4,
    at: 60,
    run: at(1000),
    ease: smooth,
  }),
  stage(set, { compact, upright, night, at }) {
    const { width, height, small, unit, camera, random } = set;
    const size = upright ? 'small' : 'wide';
    const open = at(2320);
    const { end, frames } = set.follow(AWNING);
    const wide = width + 40;
    const own = (AWNING_SIZE[0] * unit * camera.zoom) / wide;
    const left = wide / 2 - end[0];
    const flap = wide / FLAPS;
    const drop = Math.min(flap * 0.96, 112);
    const tall = (AWNING_SIZE[1] / AWNING_SIZE[0]) * wide;
    const grow = [at(340), at(800), SOFT];
    const long = height + 90;
    const roll = compact ? 34 : 46;
    const paper = set.thing({
      box: [0, 0, wide, long],
      css: { background: night ? NIGHT_PAPER : PAPER },
      moves: [
        move({ transform: [pose({ y: -long - roll }), pose({})] }, at(560), at(660), SOFT),
        move(
          [
            { transform: pose({}), easing: 'ease-in-out' },
            { transform: pose({ y: 26 }), offset: 0.24, easing: 'cubic-bezier(.5,0,.6,1)' },
            { transform: pose({ y: -long - roll }) },
          ],
          open + at(60),
          at(700),
          'linear',
        ),
      ],
      parts: [
        set.thing({
          box: [-10, long - roll, wide + 20, roll],
          css: { background: ROLL, 'box-shadow': '0 0 0 4px #2b1d14', 'border-radius': '8px' },
        }),
        set.picture('snor', { cx: left + width / 2, cy: long + roll * 1.1, w: roll * 1.2 }),
      ],
    });
    const note = Math.min(small * 0.24, 168);
    set.put(
      set.thing({
        box: [end[0] - wide / 2, end[1], wide, 10],
        css: { 'transform-origin': '50% 0' },
        moves: [move(frames, camera.at, camera.run, 'linear')],
        parts: [
          set.thing({
            box: [0, 0, wide, 10],
            css: { 'transform-origin': '50% 0' },
            moves: [
              move({ transform: [pose({ scale: own }), pose({ scale: 1 })] }, ...grow),
              fade(0, 1, at(280), at(160)),
            ],
            parts: [
              set.thing({
                box: [0, 6, wide, long + roll * 4],
                css: { overflow: 'hidden' },
                parts: [paper],
              }),
              set.thing({
                box: [0, 0, wide, 10],
                moves: [
                  move(
                    { transform: [pose({}), pose({ y: -drop - note * 2 })] },
                    open + at(330),
                    at(460),
                    IN,
                  ),
                ],
                parts: [
                  set.thing({
                    box: [0, drop * 0.66, wide, 10],
                    moves: [move({ transform: [pose({ y: tall - drop }), pose({})] }, ...grow)],
                    parts: NOTES[size].map(([name, x, grown], i) =>
                      set.thing({
                        art: name,
                        box: [
                          wide * x - (note * grown) / 2,
                          0,
                          note * grown,
                          (note * grown * 220) / 140,
                        ],
                        css: { 'transform-origin': '50% -28%' },
                        moves: [
                          loop(
                            { transform: [pose({ turn: 7 }), pose({ turn: -7 })] },
                            at(760 + i * 70),
                            -at(i * 190),
                            'ease-in-out',
                            true,
                          ),
                          ...(i > 2 ? [fade(0, 1, at(700), at(200))] : []),
                        ],
                      }),
                    ),
                  }),
                  set.thing({
                    box: [0, 0, wide, drop],
                    css: { 'transform-origin': '50% 0' },
                    moves: [
                      move(
                        { transform: [pose({ scale: [1, tall / drop] }), pose({ scale: [1, 1] })] },
                        ...grow,
                      ),
                    ],
                    parts: Array.from({ length: FLAPS }, (_, i) =>
                      set.thing({
                        box: [i * flap - 1, 0, flap + 2, drop],
                        css: {
                          background: `linear-gradient(#2b1d1400 62%, #2b1d1422 62%), ${STRIPES[i % 2]}`,
                          'border-radius': `0 0 ${flap / 2}px ${flap / 2}px`,
                          'box-shadow': 'inset 0 0 0 3.5px #2b1d14, 0 5px 0 #2b1d1440',
                        },
                      }),
                    ),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    );
    const piles = PILES[size];
    const step = (width * (upright ? 0.98 : 0.9)) / piles.length;
    const bun = step * 1.04;
    const lift = bun * 0.62;
    const floor = height - (compact ? 40 : 34);
    const edge = (width - step * piles.length) / 2;
    const buns = [];
    piles.forEach((tall, column) => {
      for (let row = 0; row < tall; row++) {
        const cy = floor - lift * row - bun * 0.36;
        const from = -cy - bun;
        const fall = at(400);
        const start = at(1130 + row * 66 + random() * 70);
        const side = random() - 0.5;
        buns.push(
          set.picture(BUNS[(row * 3 + column * 5 + Math.floor(random() * 2)) % BUNS.length], {
            cx: edge + step * (column + 0.5) + side * bun * 0.07,
            cy,
            w: bun,
            css: { 'transform-origin': '50% 86%' },
            moves: [
              move(
                [
                  {
                    transform: pose({ y: from, turn: side * 80 }),
                    easing: 'cubic-bezier(.5,.1,.9,.6)',
                  },
                  { transform: pose({}), offset: 0.66, easing: OUT },
                  { transform: pose({ scale: [1.14, 0.8] }), offset: 0.78, easing: SOFT },
                  { transform: pose({}) },
                ],
                start,
                fall,
                'linear',
              ),
              move(
                { transform: [pose({}), pose({ y: height + bun, turn: side * 160 })] },
                open + at(90 + row * 16 + random() * 110),
                at(500),
                'cubic-bezier(.45,-.25,.85,.6)',
              ),
            ],
          }),
        );
      }
    });
    const hit = at(2110);
    set.put(
      set.thing({
        box: [0, 0, width, height],
        moves: [
          move(
            { transform: [pose({}), pose({ y: 12 }), pose({ y: -8 }), pose({})] },
            hit,
            at(200),
            'ease-out',
          ),
        ],
        parts: buns,
      }),
    );
    const badge = Math.min(small * 0.46, 290);
    const [cx, cy] = [width / 2, height * (upright ? 0.42 : 0.5)];
    set.put(
      ...Array.from({ length: 10 }, (_, i) => {
        const angle = (i / 10) * 6.283 + 0.3;
        const far = badge * (0.72 + random() * 0.4);
        return set.picture('stjerne', {
          cx,
          cy,
          w: badge * (0.13 + random() * 0.12),
          moves: [
            move(
              [
                { transform: pose({ scale: 0.3 }), opacity: 0 },
                {
                  transform: pose({
                    x: Math.cos(angle) * far * 0.8,
                    y: Math.sin(angle) * far * 0.8,
                    turn: 60,
                  }),
                  opacity: 1,
                  offset: 0.3,
                },
                {
                  transform: pose({
                    x: Math.cos(angle) * far * 1.25,
                    y: Math.sin(angle) * far * 1.25,
                    turn: 140,
                    scale: 0.3,
                  }),
                  opacity: 0,
                },
              ],
              hit,
              at(620),
              'cubic-bezier(.2,.7,.6,1)',
            ),
          ],
        });
      }),
      set.thing({
        art: 'skilt',
        css: night ? NIGHT_PRICE : undefined,
        box: [cx - badge / 2, cy - badge / 2, badge, badge],
        moves: [
          move(
            { transform: [pose({ scale: 2.7, turn: -60 }), pose({ turn: -7 })] },
            hit - at(170),
            at(320),
            LAND,
          ),
          fade(0, 1, hit - at(170), at(90)),
          {
            ...move(
              { transform: [pose({ turn: -7 }), pose({ y: height, turn: 90 })] },
              open + at(70),
              at(620),
              'cubic-bezier(.5,-.2,.3,1)',
            ),
            land: '.sticker',
            from: 'rotate(-7deg)',
            to: 'rotate(353deg)',
          },
          fade(1, 0, open + at(650), at(130)),
        ],
      }),
    );
    return { cut: at(1440), open, end: open + at(840) };
  },
};
