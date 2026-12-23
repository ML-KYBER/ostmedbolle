'use strict';
const H = require('./dele.js');
const { C, INK, num, seeded, soft, line, fromTown } = H;

const GROW = 1.9;
const FIRST = 16;
const LAST = 1090;
const TURNS = Math.log(LAST / FIRST) / Math.log(GROW);
const radius = turns => FIRST * GROW ** turns;
const at = (turns, share) => {
  const r = radius(turns + share);
  const angle = turns * 2 * Math.PI;
  return [r * Math.cos(angle), r * Math.sin(angle)];
};
const STEP = 1 / 16;
const bend = Math.log(GROW) / (2 * Math.PI);
const corner = (turns, next, share) => {
  const [[x1, y1], [x2, y2]] = [at(turns, share), at(next, share)];
  const lean = value => {
    const angle = value * 2 * Math.PI;
    return [bend * Math.cos(angle) - Math.sin(angle), bend * Math.sin(angle) + Math.cos(angle)];
  };
  const [[a, b], [c, d]] = [lean(turns), lean(next)];
  const t = ((x2 - x1) * d - (y2 - y1) * c) / (a * d - b * c);
  return [x1 + a * t, y1 + b * t];
};
const put = point => point.map(num).join(',');
const sweep = (share, from, to) => {
  let d = '';
  const count = Math.ceil((to - from) / STEP - 1e-6);
  for (let i = 0; i < count; i++) {
    const a = from + ((to - from) * i) / count;
    const b = from + ((to - from) * (i + 1)) / count;
    d += `Q${put(corner(a, b, share))} ${put(at(b, share))}`;
  }
  return d;
};
const path = (share, from = 0, to = TURNS) => `M${put(at(from, share))}${sweep(share, from, to)}`;
const back = (share, from, to) => {
  let d = `L${put(at(to, share))}`;
  const count = Math.ceil((to - from) / STEP - 1e-6);
  for (let i = count; i > 0; i--) {
    const a = from + ((to - from) * i) / count;
    const b = from + ((to - from) * (i - 1)) / count;
    d += `Q${put(corner(b, a, share))} ${put(at(b, share))}`;
  }
  return d;
};
const band = (inner, outer, color) => soft(`${path(inner)}${back(outer, 0, TURNS)}Z`, color);
const WALL = 0.6;

const spiral = () => {
  const r = seeded(7);
  let windows = '';
  let seams = '';
  let buns = '';
  for (let turns = 1.1, i = 0; turns < TURNS - 0.1; turns += 1 / 11, i++) {
    const size = radius(turns);
    const low = at(turns, WALL * 0.24);
    const high = at(turns, WALL * 0.66);
    const across = angle => [Math.cos(angle + Math.PI / 2), Math.sin(angle + Math.PI / 2)];
    const angle = turns * 2 * Math.PI;
    const side = across(angle).map(value => value * size * 0.105);
    const out = [Math.cos(angle), Math.sin(angle)].map(value => value * size * 0.1);
    const corners = [
      [low[0] - side[0], low[1] - side[1]],
      [high[0] - side[0], high[1] - side[1]],
      [high[0] + out[0], high[1] + out[1]],
      [high[0] + side[0], high[1] + side[1]],
      [low[0] + side[0], low[1] + side[1]],
    ].map(point => point.map(num).join(','));
    windows += `<path d="M${corners[0]}L${corners[1]}Q${corners[2]} ${corners[3]}L${corners[4]}Z" fill="${i % 4 === 1 ? '#FFD98A' : 'var(--rude, #CFEAFA)'}" stroke="${INK}" stroke-width="${num(Math.max(1.4, size * 0.011))}"/>`;
    if (i % 5 === 3 && size > 60) {
      const [x, y] = at(turns, WALL + 0.2);
      buns += `<g transform="translate(${num(x)} ${num(y)}) rotate(${num((angle * 180) / Math.PI - 90)}) scale(${num(size / 380)})">${H.facelessBun(r, 0, 40, 92, 'smile')}</g>`;
    }
  }
  for (let turns = 1; turns < TURNS; turns += 1 / 22) {
    const [x1, y1] = at(turns, WALL + 0.03);
    const [x2, y2] = at(turns, 0.985);
    seams += `M${num(x1)},${num(y1)}L${num(x2)},${num(y2)}`;
  }
  const thick = (share, color, width) => {
    let lines = '';
    for (let turns = 0; turns < TURNS; turns += 0.5) {
      const end = Math.min(TURNS, turns + 0.5);
      lines += line(
        path(share, turns, end),
        num(Math.max(1.2, radius(turns + 0.25 + share) * width)),
        color,
      );
    }
    return lines;
  };
  return (
    band(0, WALL, C.trim) +
    band(0, 0.07, C.trimShade) +
    band(WALL, 1, C.wood) +
    line(seams, 2.2, C.woodMid, { opacity: '.6' }) +
    thick(WALL + 0.045, C.leafMid, 0.022) +
    thick(WALL, INK, 0.014) +
    thick(0, INK, 0.016) +
    windows +
    buns
  );
};

module.exports = [
  ['spiral', '-700 -700 1400 1400', spiral],
  fromTown('sky-1', 'sky-1'),
  fromTown('sky-2', 'sky-2'),
];
