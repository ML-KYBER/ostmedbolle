'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SOURCE = path.join(__dirname, '..', '..', 'site', 'assets', 'gade.svg');
const OUT = path.join(__dirname, '..', '..', 'site', 'assets', 'huse');
const HOUSES = ['boers', 'indeks', 'bydel', 'bag', 'horoskop'];
const PLAIN = ['sol', 'maane'];
const NAMES = {
  boers: 'Bollebørsen',
  indeks: 'Bolleindekset',
  bydel: 'Bydelskampen',
  bag: 'Bollesimulatoren',
  horoskop: 'Bollehoroskopet',
};
const INK = '#2B1D14';
const LIMIT = 36000;
const LEFT_OUT = /-roeg-/;
const STRIPS = { 'tp-boers-ticker': [34, 223] };
const NIGHT = {
  glas: '#FFD98A',
  entre: '#140D08',
  'entre-lys': '#FFB43F',
  lys: '#FFD36A',
  'sky-fyld': '#3A4670',
  'sky-kant': '#10182E',
  spalte: '#FFC45A',
  'spalte-skaer': '#FFD98A',
  okular: '#FFF3D6',
  'okular-skaer': '#FFF3D6',
  rampe: '#FFD98A',
  'rampe-to': '#FFD98A',
  'rampe-tre': '#FFD98A',
  'rampe-skaer': '#FFD98A',
  luge: '#FFD98A',
  lanterne: '#FFF3D6',
  'lanterne-skaer': '#FFD98A',
  banklampe: '#FFF3D6',
  'banklampe-skaer': '#FFD98A',
  boks: '#FFC45A',
  'boks-skaer': '#FFB43F',
  fakkel: '#FFD36A',
  'fakkel-skaer': '#FFB43F',
  ovn: '#FFB43F',
  'ovn-ild': '#FFF3D6',
  'ovn-skaer': '#FFB43F',
  ur: '#FFE9A8',
  'ur-skaer': '#FFD98A',
  lyskaede: '#FFF3D6',
  'lyskaede-skaer': '#FFC45A',
  krystal: '#F1E4FF',
  'krystal-skaer': '#C9A6FF',
};
const DUSK = {
  boers: { mur: '#AE6565', 'mur-to': '#A78B87', tag: '#4E7C82' },
  indeks: { mur: '#9194AB', 'mur-to': '#A08481', tag: '#894A60' },
  bydel: { mur: '#2E3044', 'mur-to': '#A08481', tag: '#4F373C' },
  bag: { mur: '#9E5C73', 'mur-to': '#7C4359', tag: '#894A60' },
  horoskop: { mur: '#5E7C9B', tag: '#464167' },
};

const sprite = fs.readFileSync(SOURCE, 'utf8');
const symbols = [...sprite.matchAll(/<symbol id="([^"]+)"([^>]*)>(.*?)<\/symbol>/gs)];

const resolve = (body, overrides) =>
  body.replace(
    /var\(--([a-z-]+),\s*([^)]+)\)/g,
    (_, name, fallback) => overrides[name] || fallback,
  );

const SIGN = /<path d="([^"]+)" fill="#FFF3D6"[^>]*\/>/g;
const NOTE = /<path d="([^"]+)" fill="#FFF9EE"[^>]*\/>/g;

const box = d => {
  const n = d.match(/-?\d+\.?\d*/g).map(Number);
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};

const after = (body, re, test, add) => {
  let done = false;
  return body.replace(re, (all, d) => {
    if (done || !test(box(d))) return all;
    done = true;
    return all + add(box(d));
  });
};

const handLines = b => {
  const lines = [
    [0.3, 0.74],
    [0.5, 0.62],
    [0.7, 0.42],
  ];
  return lines
    .map(([f, wide]) => {
      const x = b.x + 20;
      const y = (b.y + b.h * f).toFixed(1);
      const w = (b.w - 40) * wide;
      return `<path d="M${x},${y}q${(w * 0.25).toFixed(1)},-4 ${(w * 0.5).toFixed(1)},0t${(w * 0.5).toFixed(1)},-1" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`;
    })
    .join('');
};

const lettering = (text, b, steps) => {
  const job = {
    text,
    cx: b.x + b.w / 2,
    cy: b.y + b.h / 2,
    max_w: b.w - 36,
    max_h: b.h - 24,
    steps,
  };
  const out = execFileSync('python3', [path.join(__dirname, 'skrift.py')], {
    input: JSON.stringify([job]),
    cwd: path.join(__dirname, '..', '..'),
  });
  return `<path d="${JSON.parse(out)[0]}" fill="${INK}"/>`;
};

const decorate = (house, body, steps) => {
  const out = after(
    body,
    SIGN,
    b => b.w > 150 && b.h > 55 && b.h < 110,
    b => lettering(NAMES[house], b, steps),
  );
  return after(
    out,
    NOTE,
    b => b.w > 150 && b.h > 55 && b.h < 110,
    b => handLines(b),
  );
};

const sideOf = house => {
  try {
    return require(path.join(__dirname, 'byhuse', `${house}.js`)).side || 0;
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    return 0;
  }
};

const pieces = house =>
  symbols
    .filter(([, id]) => id.startsWith(`tp-${house}-`) && !LEFT_OUT.test(id))
    .map(([, id, attributes, content]) => {
      const [, , w, h] = attributes
        .match(/viewBox="([^"]+)"/)[1]
        .split(' ')
        .map(Number);
      if (w === 320) return content;
      const at = STRIPS[id];
      return at
        ? `<svg x="${at[0]}" y="${at[1]}" width="${w / 2}" height="${h}" viewBox="0 0 ${w / 2} ${h}">${content}</svg>`
        : '';
    })
    .join('');

const UNSEEN =
  /<(?:path|circle|ellipse|rect|polygon)\b(?=[^>]*\bfill="(?:transparent|none)")(?![^>]*\bstroke="(?!transparent|none)[^"]*")[^>]*\/>/g;
const ROUND = ' stroke-linejoin="round"';
const lean = body =>
  body
    .replace(UNSEEN, '')
    .replace(
      /(?:<[a-z]+ [^>]*stroke-linejoin="round"[^>]*\/>){2,}/g,
      run => `<g${ROUND}>${run.split(ROUND).join('')}</g>`,
    );

const write = (name, viewBox, body) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" overflow="visible">${lean(body)}</svg>\n`;
  fs.writeFileSync(path.join(OUT, name), svg);
  return svg.length;
};

fs.mkdirSync(OUT, { recursive: true });
const build = (id, name, both, house) => {
  const match = symbols.find(([, symbol]) => symbol === id);
  if (!match) throw new Error(`${id} missing in gade.svg`);
  let viewBox = match[2].match(/viewBox="([^"]+)"/)[1];
  let source = match[3];
  if (house) {
    const side = sideOf(house);
    const [x, y, w, h] = viewBox.split(' ').map(Number);
    viewBox = `${x - side} ${y} ${w + side * 2} ${h}`;
    source += pieces(house);
  }
  let steps = 2;
  let body = house ? decorate(house, source, steps) : source;
  if (house && lean(resolve(body, {})).length > LIMIT) {
    steps = 1;
    body = decorate(house, source, steps);
  }
  const day = write(`${name}.svg`, viewBox, resolve(body, {}));
  const night = both
    ? write(`${name}-nat.svg`, viewBox, resolve(body, { ...NIGHT, ...(DUSK[house] || {}) }))
    : 0;
  console.log(name, viewBox, day, night);
};

for (const house of HOUSES) build(`hus-${house}`, house, true, house);
for (const id of PLAIN) build(id, id, false);
build('sky-1', 'sky', true);
