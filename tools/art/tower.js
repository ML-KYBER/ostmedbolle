import fs from 'node:fs';
import path from 'node:path';
import { SITE, STREET_SPRITE } from './paths.js';

const OUT = path.join(SITE, 'taarnet', 'udsigt.svg');
const SHEET = 2048;
const HALF = 1024;
const NEAR = { y: 0, scale: SHEET / 1600, height: 320 };
const FAR = { y: 420, height: 320 };
const DECOR_Y = 760;
const DAY = {
  silhuet: '#BCCBD9',
  'silhuet-kant': '#93A7BA',
  far: '#D3DEE8',
  farEdge: '#B4C4D3',
  'sky-fyld': '#FFFFFF',
  'sky-kant': '#2B1D14',
};
const NIGHT = {
  silhuet: '#0E1630',
  'silhuet-kant': '#26325A',
  far: '#17224A',
  farEdge: '#2A3866',
  'sky-fyld': '#3A4670',
  'sky-kant': '#10182E',
  window: '#FFD36A',
};

const sprite = fs.readFileSync(STREET_SPRITE, 'utf8');

const symbol = id => {
  const match = sprite.match(new RegExp(`<symbol id="${id}"[^>]*>([\\s\\S]*?)</symbol>`));
  if (!match) throw new Error(`gade.svg has no symbol ${id}`);
  return match[1];
};

const resolve = (body, colours) =>
  body.replace(/var\(--([a-z-]+),\s*([^)]+)\)/g, (_, name, fallback) => colours[name] ?? fallback);

const seeded = seed => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const ROOFS = {
  flat: (x, w, top) => [
    [x, top],
    [x + w, top],
  ],
  gable: (x, w, top) => [
    [x, top],
    [x + w / 2, top - w * 0.42],
    [x + w, top],
  ],
  stepped: (x, w, top) => {
    const step = w / 6;
    return [
      [x, top],
      [x + step, top],
      [x + step, top - 16],
      [x + step * 2, top - 16],
      [x + step * 2, top - 32],
      [x + step * 4, top - 32],
      [x + step * 4, top - 16],
      [x + step * 5, top - 16],
      [x + step * 5, top],
      [x + w, top],
    ];
  },
  spire: (x, w, top) => [
    [x, top],
    [x + w * 0.3, top],
    [x + w * 0.36, top - 34],
    [x + w * 0.5, top - 118],
    [x + w * 0.64, top - 34],
    [x + w * 0.7, top],
    [x + w, top],
  ],
  dome: (x, w, top) => {
    const points = [[x, top]];
    for (let i = 0; i <= 8; i++) {
      const angle = Math.PI - (i / 8) * Math.PI;
      points.push([x + w / 2 + Math.cos(angle) * w * 0.36, top - Math.sin(angle) * w * 0.4]);
    }
    points.push([x + w, top]);
    return points;
  },
  stack: (x, w, top) => [
    [x, top],
    [x + w * 0.38, top],
    [x + w * 0.42, top - 96],
    [x + w * 0.58, top - 96],
    [x + w * 0.62, top],
    [x + w, top],
  ],
};
const ROOF_ORDER = ['gable', 'flat', 'stepped', 'gable', 'spire', 'flat', 'dome', 'gable', 'stack'];

const farBuildings = () => {
  const random = seeded(47);
  const buildings = [];
  let x = 0;
  let turn = 0;
  while (x < SHEET - 150) {
    const width = 70 + Math.round(random() * 80);
    const roof = ROOF_ORDER[turn++ % ROOF_ORDER.length];
    const tall = roof === 'spire' || roof === 'stack' || roof === 'dome';
    buildings.push({
      x,
      width,
      roof,
      top: FAR.height - (tall ? 96 : 84) - Math.round(random() * (tall ? 30 : 86)),
    });
    x += width;
  }
  buildings.push({ x, width: SHEET - x, roof: 'flat', top: buildings[0].top });
  return buildings;
};

const round = value => Math.round(value * 10) / 10;

const windowRow = (x, width, wy, random) => {
  const lit = [];
  for (let wx = x + 12; wx < x + width - 16; wx += 20)
    if (random() < 0.2) lit.push(`<rect x="${wx}" y="${wy}" width="7" height="10"/>`);
  return lit;
};

const farLayer = colours => {
  const buildings = farBuildings();
  const outline = buildings.flatMap(({ x, width, roof, top }) => ROOFS[roof](x, width, top));
  const line = outline.map(([x, y]) => `${round(x)},${round(y)}`).join('L');
  const random = seeded(9);
  const windows = [];
  if (colours.window)
    for (const { x, width, top } of buildings)
      for (let wy = top + 16; wy < FAR.height - 20; wy += 26)
        windows.push(...windowRow(x, width, wy, random));
  return (
    `<path d="M0,${FAR.height}L${line}L${SHEET},${FAR.height}Z" fill="${colours.far}"/>` +
    `<path d="M${line}" fill="none" stroke="${colours.farEdge}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    (windows.length ? `<g fill="${colours.window}" opacity=".8">${windows.join('')}</g>` : '')
  );
};

const outlineOf = body => {
  const numbers = body
    .match(/ d="([^"]+)"/)[1]
    .match(/-?\d+(\.\d+)?/g)
    .map(Number);
  const points = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) points.push([numbers[i], numbers[i + 1]]);
  return points;
};

const inside = (points, x, y) => {
  let within = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) within = !within;
  }
  return within;
};

const nearWindows = (body, colour) => {
  const points = outlineOf(body);
  const random = seeded(23);
  const windows = [];
  for (let y = 150; y < 300; y += 24)
    for (let x = 14; x < 1590; x += 22) {
      const fits = [
        [x - 6, y - 8],
        [x + 14, y - 8],
        [x - 6, y + 20],
        [x + 14, y + 20],
      ].every(([px, py]) => inside(points, px, py));
      if (fits && random() < 0.24) windows.push(`<rect x="${x}" y="${y}" width="8" height="11"/>`);
    }
  return `<g fill="${colour}">${windows.join('')}</g>`;
};

const half = (colours, night) => {
  const skyline = symbol('skyline');
  const cloud = id => resolve(symbol(id), colours);
  const disc = night ? symbol('maane') : symbol('sol');
  const discScale = night ? 2.6 : 2.2;
  return (
    `<g transform="translate(0,${NEAR.y}) scale(${NEAR.scale})">${resolve(skyline, colours)}${
      night ? nearWindows(skyline, colours.window) : ''
    }</g>` +
    `<g transform="translate(0,${FAR.y})">${farLayer(colours)}</g>` +
    `<g transform="translate(0,${DECOR_Y}) scale(${discScale})">${disc}</g>` +
    `<g transform="translate(280,${DECOR_Y + 14}) scale(2.6)">${cloud('sky-1')}</g>` +
    `<g transform="translate(820,${DECOR_Y + 14}) scale(2.6)">${cloud('sky-2')}</g>`
  );
};

const svg =
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET}" height="${SHEET}" viewBox="0 0 ${SHEET} ${SHEET}">` +
  `<g>${half(DAY, false)}</g>` +
  `<g transform="translate(0,${HALF})">${half(NIGHT, true)}</g>` +
  '</svg>\n';

fs.writeFileSync(OUT, svg);
console.log(`${path.relative(process.cwd(), OUT)}: ${svg.length} bytes`);
