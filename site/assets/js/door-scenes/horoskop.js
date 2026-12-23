import { smooth } from '../door-town.js';
import { IN, LAND, OUT, SOFT, fade, flash, loop, move, pose } from './kit.js';

const BALL = [125, 456];
const BALL_WIDTH = 62;
const NEBULA =
  'radial-gradient(circle at 38% 34%, #ff9ac866 0 8%, #ff9ac800 34%), radial-gradient(circle at 68% 64%, #7cc8f255 0 10%, #7cc8f200 38%), radial-gradient(circle, #8f6bbf 0, #5b4b8a 38%, #2b1d4f 78%)';
const FOLDS =
  'repeating-linear-gradient(90deg, #5d4294 0, #8f6bbf 34px, #a583d3 52px, #7a5bb5 74px, #5d4294 104px)';
const GOLD = 'linear-gradient(90deg, #dd8a25, #ffd27a 45%, #ffb43f)';

export const scene = {
  id: 'horoskop',
  seed: 83,
  camera: ({ width, height, compact, on, at }) => ({
    aim: on(BALL),
    to: [width / 2, height / 2],
    zoom: compact ? 4.6 : 6.6,
    at: 60,
    run: at(1060),
    ease: smooth,
  }),
  stage(set, { compact, upright, at }) {
    const { width, height, small, reach, unit, camera, random } = set;
    const [x, y] = set.middle;
    const cut = at(1700);
    const open = at(2280);
    const size = reach * 1.12;
    const { end, frames } = set.follow(BALL);
    const own = (BALL_WIDTH * unit * camera.zoom) / size;
    const whole = [0, 0, size, size];
    set.put(
      set.thing({
        box: [end[0] - size / 2, end[1] - size / 2, size, size],
        moves: [move(frames, camera.at, camera.run, 'linear'), fade(1, 0, at(1705), at(30))],
        parts: [
          set.thing({
            box: whole,
            moves: [
              move(
                { transform: [pose({ scale: own }), pose({ scale: 1 })] },
                at(380),
                at(860),
                SOFT,
              ),
              fade(0, 1, at(300), at(220)),
            ],
            parts: [
              set.thing({ box: whole, css: { background: NEBULA, 'border-radius': '50%' } }),
              set.thing({
                art: 'hvirvel',
                box: whole,
                moves: [loop({ transform: ['rotate(0deg)', 'rotate(-360deg)'] }, 5200)],
              }),
              set.thing({ art: 'glas', box: whole }),
            ],
          }),
        ],
      }),
    );
    const half = width / 2 + 14;
    const drape = side => {
      const far = pose({ x: side * (half + 40) });
      return set.thing({
        box: [side < 0 ? -10 : width / 2 - 4, -10, half, height + 20],
        css: { 'transform-origin': side < 0 ? '0 0' : '100% 0' },
        moves: [
          move({ transform: [far, pose({})] }, at(1080), at(620), SOFT),
          move(
            { transform: ['scaleX(1)', 'scaleX(.42)', `translateX(${side * 60}px) scaleX(.02)`] },
            open,
            at(860),
            'cubic-bezier(.5,.05,.45,1)',
          ),
        ],
        parts: [
          set.thing({
            box: [0, 0, half, height + 20],
            css: { background: FOLDS, 'box-shadow': 'inset 0 0 0 4px #2b1d14' },
          }),
          set.thing({
            box: [side < 0 ? half - 22 : 4, 4, 18, height + 12],
            css: { background: GOLD, 'box-shadow': '0 0 0 3px #2b1d14' },
          }),
        ],
      });
    };
    const scallops = upright ? 5 : 9;
    const scallop = width / scallops;
    const drop = Math.min(scallop * 0.62, 96);
    set.put(
      drape(-1),
      drape(1),
      set.thing({
        box: [0, 0, width, drop + 30],
        moves: [
          move({ transform: [pose({ y: -drop - 50 }), pose({})] }, at(1240), at(480), LAND),
          move({ transform: [pose({}), pose({ y: -drop - 50 })] }, open + at(200), at(480), IN),
        ],
        parts: Array.from({ length: scallops }, (_, i) =>
          set.thing({
            box: [i * scallop - 1, -60, scallop + 2, drop + 60],
            css: {
              background: 'linear-gradient(#4a3a78, #6f55a8)',
              'border-radius': `0 0 ${scallop / 2}px ${scallop / 2}px`,
              'border-bottom': '7px solid #ffb43f',
              'box-sizing': 'border-box',
              'box-shadow': '0 0 0 3.5px #2b1d14',
            },
          }),
        ),
      }),
    );
    const wheel = Math.min(small * 1.02, height * 0.86);
    set.put(
      set.thing({
        box: [x - wheel / 2, y - wheel / 2, wheel, wheel],
        moves: [
          move({ transform: [pose({ scale: 0.1, turn: -150 }), pose({})] }, at(820), at(760), OUT),
          fade(0, 1, at(820), at(180)),
          move(
            { transform: [pose({}), pose({ scale: 2.6, turn: 90 })], opacity: [1, 0] },
            open,
            at(620),
            IN,
          ),
        ],
        parts: [
          set.thing({
            art: 'hjul',
            box: [0, 0, wheel, wheel],
            moves: [loop({ transform: ['rotate(0deg)', 'rotate(360deg)'] }, 15000)],
          }),
        ],
      }),
    );
    const cat = wheel * 0.4;
    const high = (cat * 264) / 220;
    set.put(
      set.thing({
        box: [x - cat / 2, y - high * 0.52, cat, high],
        css: { 'transform-origin': '50% 100%' },
        moves: [
          move({ transform: [pose({ scale: 0 }), pose({ scale: 1 })] }, at(1180), at(420), LAND),
          move(
            [
              { transform: pose({}) },
              { transform: pose({ y: high * 0.08, scale: [1.14, 0.8] }), offset: 0.24 },
              {
                transform: pose({ x: width * 0.1, y: -high * 0.5, scale: [0.9, 1.12], turn: 12 }),
                offset: 0.6,
              },
              { transform: pose({ x: width * 0.18, y: height * 0.9, scale: 1, turn: 30 }) },
            ],
            open,
            at(760),
            'linear',
          ),
        ],
        parts: [
          set.thing({ art: 'kat', box: [0, 0, cat, high] }),
          set.thing({
            art: 'kat-lukket',
            box: [0, 0, cat, high],
            moves: [flash(at(1960), at(170))],
          }),
        ],
      }),
    );
    set.put(
      ...Array.from({ length: compact ? 12 : 18 }, (_, i) =>
        set.picture(i % 3 ? 'glimt' : 'stjerne', {
          cx: width * (0.05 + random() * 0.9),
          cy: height * (0.14 + random() * 0.8),
          w: small * (0.03 + random() * 0.05),
          moves: [
            fade(0, 1, at(700 + i * 40), at(100)),
            fade(1, 0, open, at(260)),
            loop(
              { transform: [pose({ scale: 0.2, turn: -20 }), pose({ scale: 1, turn: 30 })] },
              at(420 + random() * 380),
              0,
              'ease-in-out',
              true,
            ),
          ],
        }),
      ),
    );
    return { cut, open, end: open + at(880) };
  },
};
