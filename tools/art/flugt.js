'use strict';
const fs = require('fs');
const path = require('path');
const { runner, effects, pickups, hats, mounts } = require('./flugt-runner.js');
const { sheetFrames } = require('./flugt-cave.js');
const { backFrames } = require('./flugt-backdrop.js');

const UNIT = 100,
  GAP = 6,
  BLEED = 2,
  SITE = path.join(__dirname, '..', '..', 'site'),
  OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(SITE, 'assets'),
  ATLAS_OUT = process.argv[2] ? OUT : path.join(SITE, 'assets', 'js');

const SHEETS = [
  {
    file: 'sheet',
    name: 'flugt.svg',
    width: 2000,
    frames: [...runner, ...effects, ...pickups, ...sheetFrames],
    extra: hats,
  },
  { file: 'back', name: 'flugt-bag.svg', width: 3220, frames: backFrames },
];

const anchor = (frame, w, h) => {
  if (frame.ax !== undefined) return [frame.ax, frame.ay];
  if (frame.anchor === 'feet') return frame.name.startsWith('stoev') ? [w / 2, h - 4] : [70, 134];
  return [w / 2, h / 2];
};

const pack = (frames, width, { reserve = null, ordered = false } = {}) => {
  const sized = frames.map((frame, order) => ({
    frame,
    order,
    w: Math.round(frame.w * UNIT),
    h: Math.round(frame.h * UNIT),
  }));
  const placed = [];
  let x = GAP,
    y = 0,
    row = 0,
    left = GAP;
  const tall = reserve ? sized.filter(item => item.h >= reserve) : [];
  for (const item of tall) {
    placed.push({ ...item, x: left, y: 0 });
    left += item.w + GAP;
  }
  x = left;
  const rest = sized
    .filter(item => !tall.includes(item))
    .sort((a, b) => (ordered ? 0 : b.h - a.h) || a.order - b.order);
  for (const item of rest) {
    if (x + item.w + GAP > width) {
      x = left;
      y += row + GAP;
      row = 0;
    }
    placed.push({ ...item, x, y });
    x += item.w + GAP;
    row = Math.max(row, item.h);
  }
  const height = Math.max(...placed.map(item => item.y + item.h));
  return { placed: placed.sort((a, b) => a.order - b.order), height };
};

const clean = svg => svg.replace(/var\(--[\w-]+, ?([^)]+)\)/g, '$1');

const build = sheet => {
  const base = pack(sheet.frames, sheet.width, { reserve: sheet.file === 'sheet' ? 900 : null });
  const more = sheet.extra
    ? pack(sheet.extra, sheet.width, { ordered: true })
    : { placed: [], height: 0 };
  const added = more.placed.map(item => ({ ...item, y: item.y + base.height + GAP }));
  const placed = [...base.placed, ...added];
  const height = added.length ? base.height + GAP + more.height : base.height;
  const width = Math.max(...placed.map(item => item.x + item.w)) + GAP;
  const body = placed
    .map(({ frame, x, y, w, h }) => {
      const bleed = frame.tile ? BLEED : 0;
      return `<svg x="${x - bleed}" y="${y}" width="${w + bleed * 2}" height="${h}" viewBox="${-bleed} 0 ${w + bleed * 2} ${h}" overflow="hidden">${frame.draw()}</svg>`;
    })
    .join('');
  const svg = clean(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>\n`,
  );
  const line = ({ frame, x, y, w, h }) => {
    const [ax, ay] = anchor(frame, w, h);
    return [frame.name, { file: sheet.file, x, y, w, h, ax, ay }];
  };
  return { svg, width, height, frames: base.placed.map(line), extraFrames: added.map(line) };
};

const built = SHEETS.map(sheet => ({ sheet, ...build(sheet) }));

for (const { sheet, svg } of built) {
  if (/<text|<script|<filter|filter=|href=|url\((?!#)|var\(/.test(svg))
    throw new Error(`${sheet.name}: forbidden content`);
  if (svg.length > 300 * 1024) throw new Error(`${sheet.name}: ${svg.length} bytes`);
}

const key = name => (/^[a-z]+$/.test(name) ? name : `'${name}'`);

const frameLine = ([name, f]) =>
  `    ${key(name)}: { file: '${f.file}', x: ${f.x}, y: ${f.y}, w: ${f.w}, h: ${f.h}, ax: ${f.ax}, ay: ${f.ay} },`;

const atlas = `export const ATLAS = {
  unit: ${UNIT},
  files: { sheet: '/assets/flugt.svg?v=2', back: '/assets/flugt-bag.svg' },
  frames: {
${[...built.flatMap(b => b.frames), ...built.flatMap(b => b.extraFrames)].map(frameLine).join('\n')}
  },
  mounts: {
${mounts.map(([name, m]) => `    ${key(name)}: { x: ${m.x}, y: ${m.y}, r: ${m.r} },`).join('\n')}
  },
};
`;

fs.mkdirSync(OUT, { recursive: true });
for (const { sheet, svg, width, height } of built) {
  fs.writeFileSync(path.join(OUT, sheet.name), svg);
  console.log(sheet.name, `${width}x${height}`, svg.length, 'bytes');
}
fs.writeFileSync(path.join(ATLAS_OUT, 'flugt-atlas.js'), atlas);
console.log(
  'flugt-atlas.js',
  built.reduce((n, b) => n + b.frames.length + b.extraFrames.length, 0),
  'frames',
);
