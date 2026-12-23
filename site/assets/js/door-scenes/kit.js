import { follow, pointOn, unitOn } from '../door-town.js';
import { layTracks } from './tracks.js';

export const IN = 'cubic-bezier(.5,0,.8,.6)';
export const OUT = 'cubic-bezier(.16,.84,.3,1)';
export const SOFT = 'cubic-bezier(.45,.05,.35,1)';
export const LAND = 'cubic-bezier(.3,1.55,.5,1)';

export const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export const pose = ({ x = 0, y = 0, turn = 0, scale = 1, before = '' }) =>
  `${before}translate(${(+x).toFixed(1)}px,${(+y).toFixed(1)}px) rotate(${(+turn).toFixed(1)}deg) scale(${Array.isArray(scale) ? scale.map(s => +s.toFixed(4)).join(',') : +scale.toFixed(4)})`;

export const move = (frames, at, run, ease = OUT) => ({
  k: frames,
  at: Math.round(at),
  run: Math.round(run),
  ease,
});
export const loop = (frames, run, at = 0, ease = 'linear', swing = false) => ({
  k: frames,
  at: Math.round(at),
  run: Math.round(run),
  ease,
  swing,
  loop: true,
});
export const fade = (from, to, at, run, ease = 'linear') =>
  move({ opacity: [from, to] }, at, run, ease);

export const flash = (at, run, from = 0, to = 1) =>
  move({ opacity: [from, to, to, from], offset: [0, 0.02, 0.96, 1] }, at, run, 'linear');

export const pace = compact => {
  const slow = compact ? 1 : 1.14;
  return ms => Math.round(ms * slow);
};
export const mix = (from, to, share) => from + (to - from) * share;

export const createSet = ({ width, height, art, camera, item, hat, seed = 7 }) => {
  const used = {};
  const take = name => {
    if (!art[name]) throw new Error(`no drawing called ${name}`);
    used[name] = art[name];
    return art[name][0].split(' ').map(Number);
  };
  const thing = ({ art: name, box, moves = [], css, parts }) => {
    const made = { box: box.map(value => Math.round(value * 10) / 10) };
    if (name) {
      take(name);
      made.art = name;
    }
    if (moves.length) made.moves = moves;
    if (css) made.css = css;
    if (parts) made.parts = parts;
    return made;
  };
  const picture = (name, { cx, cy, w, h, ...rest }) => {
    const [, , vw, vh] = take(name);
    const wide = w ?? (h * vw) / vh;
    const high = h ?? (wide * vh) / vw;
    return thing({ art: name, box: [cx - wide / 2, cy - high / 2, wide, high], ...rest });
  };
  const naut = ({ cx, cy, w, run = false, bare = false, moves, css }) => {
    const s = w / 140;
    const leg = (x, late) =>
      picture('ben', {
        cx: (x + 16.8) * s,
        cy: (109.5 + 24.7) * s,
        w: 33.6 * s,
        css: { 'transform-origin': '50% 8%' },
        moves: run
          ? [loop({ transform: [pose({ turn: 32 }), pose({ turn: -32 })] }, 210, late, SOFT, true)]
          : [],
      });
    const parts = [
      leg(37.8, -105),
      leg(68.6, 105),
      picture('naut', { cx: 70 * s, cy: 75 * s, w: 140 * s }),
    ];
    if (!bare && hat && art[`hat-${hat}`])
      parts.push(picture(`hat-${hat}`, { cx: 70 * s, cy: 40 * s, w: 140 * s }));
    return thing({ box: [cx - w / 2, cy - 80 * s, w, 160 * s], moves, css, parts });
  };
  const things = [];
  return {
    width,
    height,
    middle: [width / 2, height / 2],
    small: Math.min(width, height),
    reach: Math.hypot(width, height),
    random: seeded(seed),
    unit: unitOn(item),
    on: point => pointOn(item, point),
    follow: point => follow(camera, pointOn(item, point)),
    camera,
    thing,
    picture,
    naut,
    sizeOf: name => take(name).slice(2),
    put: (...made) => things.push(...made),
    result: open => ({ things: layTracks(things, open), art: used }),
  };
};
