'use strict';

const HEIGHT = 860;
const SPAN = 1280;
const WALL = 'var(--bag-mur, #B3BACB)';
const ROOF = 'var(--bag-tag, #8D98B1)';
const PANE = 'var(--bag-rude, #D3DBE6)';
const LIT = 'var(--bag-lys, #D3DBE6)';

module.exports = kit => {
  const {
    parts,
    fill,
    stroke,
    round,
    pane,
    panes,
    edge,
    body,
    saddle,
    gable,
    stepped,
    mansard,
    flat,
    trees,
  } = require('./bagby-former.js')(kit);

  const church = (x, h) => {
    saddle(x, 250, h - 240, { rise: 96, stacks: [] });
    fill('wall', [
      [x + 24, -20],
      [x + 24, h],
      [x + 110, h],
      [x + 110, -20],
    ]);
    fill(
      'roof',
      [
        [x + 16, h - 6],
        [x + 30, h + 46],
        [x + 54, h + 70],
        [x + 62, h + 236],
        [x + 67, h + 262],
        [x + 72, h + 236],
        [x + 80, h + 70],
        [x + 104, h + 46],
        [x + 118, h - 6],
      ],
      16,
    );
    stroke('thin', [
      [x + 67, h + 262],
      [x + 67, h + 292],
    ]);
    stroke('thin', [
      [x + 58, h + 278],
      [x + 76, h + 278],
    ]);
    round('glass', x + 67, h - 44, 13, 13);
    pane(x + 44, h - 150, 12, 44, 0);
    pane(x + 78, h - 150, 12, 44, 0);
  };

  const mill = (x, h) => {
    fill('wall', [
      [x - 64, -20],
      [x - 34, h],
      [x + 34, h],
      [x + 64, -20],
    ]);
    fill('roof', [
      [x - 42, h - 6],
      [x - 30, h + 34],
      [x, h + 52],
      [x + 30, h + 34],
      [x + 42, h - 6],
    ]);
    const hub = h + 18;
    [
      [150, 96],
      [-96, 150],
      [-150, -96],
      [96, -150],
    ].forEach(([dx, dy]) => {
      stroke('lines', [
        [x, hub],
        [x + dx, hub + dy],
      ]);
      const nx = -dy * 0.13,
        ny = dx * 0.13;
      stroke(
        'thin',
        [
          [x + dx * 0.3, hub + dy * 0.3],
          [x + dx * 0.3 + nx, hub + dy * 0.3 + ny],
          [x + dx + nx, hub + dy + ny],
          [x + dx, hub + dy],
        ],
        true,
      );
    });
    pane(x - 7, h - 70, 13, 21);
    pane(x - 7, 150, 13, 21);
  };

  const works = (x, h) => {
    body(x, 330, h);
    edge(x + 330, h);
    for (let i = 0; i < 4; i++)
      fill('roof', [
        [x + i * 82 - 4, h - 4],
        [x + i * 82 + 4, h + 50],
        [x + i * 82 + 86, h - 4],
      ]);
    fill('wall', [
      [x + 40, -20],
      [x + 50, h + 380],
      [x + 80, h + 380],
      [x + 90, -20],
    ]);
    fill('roof', [
      [x + 44, h + 368],
      [x + 44, h + 392],
      [x + 86, h + 392],
      [x + 86, h + 368],
    ]);
    stroke('thin', [
      [x + 47, h + 300],
      [x + 83, h + 300],
    ]);
    panes(x + 100, 230, 130, h, { pitch: 52, storey: 70 });
  };

  const crane = (x, h, reach) => {
    stroke('lines', [
      [x - 26, 60],
      [x - 10, h - 90],
      [x + 10, h - 90],
      [x + 26, 60],
    ]);
    [0.25, 0.5, 0.75].forEach(t =>
      stroke('thin', [
        [x - 26 + 16 * t, 60 + (h - 150) * t],
        [x + 26 - 16 * t, 60 + (h - 150) * (t + 0.22)],
      ]),
    );
    fill('roof', [
      [x - 22, h - 96],
      [x - 22, h - 50],
      [x + 26, h - 50],
      [x + 26, h - 96],
    ]);
    stroke('lines', [
      [x - reach * 0.34, h - 62],
      [x + 4, h - 44],
      [x + reach, h + 40],
    ]);
    stroke('thin', [
      [x + 4, h - 44],
      [x + 4, h],
      [x + reach, h + 40],
    ]);
    stroke('thin', [
      [x + 4, h],
      [x - reach * 0.34, h - 62],
    ]);
    stroke('thin', [
      [x + reach - 6, h + 36],
      [x + reach - 6, h - 150],
    ]);
    fill('roof', [
      [x + reach - 16, h - 150],
      [x + reach - 16, h - 172],
      [x + reach + 4, h - 172],
      [x + reach + 4, h - 150],
    ]);
    pane(x - 6, h - 86, 14, 16, 0.6);
  };

  const mast = (x, h) => {
    stroke('lines', [
      [x, 70],
      [x, h],
    ]);
    [0.5, 0.74].forEach(t =>
      stroke('thin', [
        [x - 46 * (1.3 - t), h * t],
        [x + 46 * (1.3 - t), h * t],
      ]),
    );
    stroke('thin', [
      [x - 60, 96],
      [x, h - 12],
      [x + 60, 96],
    ]);
    fill('roof', [
      [x + 2, h - 2],
      [x + 30, h - 10],
      [x + 2, h - 20],
    ]);
  };

  const hull = (x, w) =>
    fill('roof', [
      [x - 16, 112],
      [x + 10, 60],
      [x + w - 10, 60],
      [x + w + 22, 118],
    ]);

  const onion = (x, h) => {
    body(x, 112, h);
    edge(x + 112, h);
    fill('roof', [
      [x - 8, h - 8],
      [x - 8, h + 8],
      [x + 120, h + 8],
      [x + 120, h - 8],
    ]);
    fill('wall', [
      [x + 24, h],
      [x + 24, h + 70],
      [x + 88, h + 70],
      [x + 88, h],
    ]);
    fill(
      'roof',
      [
        [x + 20, h + 66],
        [x + 8, h + 110],
        [x + 22, h + 150],
        [x + 46, h + 176],
        [x + 56, h + 226],
        [x + 66, h + 176],
        [x + 90, h + 150],
        [x + 104, h + 110],
        [x + 92, h + 66],
      ],
      18,
    );
    stroke('thin', [
      [x + 56, h + 226],
      [x + 56, h + 258],
    ]);
    round('glass', x + 56, h + 34, 12, 12);
    panes(x, 112, 150, h, { pitch: 40 });
  };

  const wheel = (x, h, radius) => {
    stroke('lines', [
      [x - 96, 40],
      [x, h],
      [x + 96, 40],
    ]);
    const ring = Array.from({ length: 28 }, (_, i) => {
      const t = (Math.PI * 2 * i) / 28;
      return [x + radius * Math.cos(t), h + radius * Math.sin(t)];
    });
    stroke('lines', ring, true);
    stroke(
      'thin',
      ring.map(([px, ph]) => [x + (px - x) * 0.84, h + (ph - h) * 0.84]),
      true,
    );
    for (let i = 0; i < 12; i++) {
      const t = (Math.PI * 2 * i) / 12 + 0.26;
      const px = x + radius * Math.cos(t),
        ph = h + radius * Math.sin(t);
      stroke('thin', [
        [x, h],
        [px, ph],
      ]);
      fill(
        i % 2 ? 'roof' : 'front',
        [
          [px - 15, ph - 4],
          [px - 12, ph - 30],
          [px + 12, ph - 30],
          [px + 15, ph - 4],
        ],
        5,
        1,
      );
    }
    round('roof', x, h, 15, 15);
  };

  const fence = (x, w, h) => {
    fill('wall', [
      [x, -20],
      [x, h],
      [x + w, h],
      [x + w, -20],
    ]);
    for (let at = x + 20; at < x + w; at += 40)
      stroke('thin', [
        [at, 60],
        [at, h - 8],
      ]);
  };

  trees(40, [
    [0, 250, 62],
    [92, 200, 48],
  ]);
  saddle(170, 220, 400, { stacks: [0.2, 0.7] });
  gable(392, 150, 430);
  flat(544, 180, 356);
  church(730, 560);
  stepped(986, 170, 420);
  mansard(1160, 250, 462);
  fence(1410, 310, 130);
  trees(1440, [
    [0, 230, 54],
    [250, 260, 62],
  ]);
  mill(1570, 330);
  saddle(1724, 210, 420, { rise: 70, dormers: 2 });
  gable(1938, 140, 486, { pitch: 0.5 });
  saddle(2082, 232, 384, { stacks: [0.62], dormers: 2 });
  works(2320, 300);
  flat(2654, 170, 440, { tank: true });
  gable(2828, 200, 420, { pitch: 0.36, hoist: true });
  gable(3032, 184, 462, { pitch: 0.36, hoist: true });
  fence(3216, 350, 70);
  hull(3250, 250);
  mast(3300, 560);
  mast(3378, 632);
  mast(3452, 520);
  crane(3610, 700, 170);
  gable(3690, 196, 404, { pitch: 0.36, hoist: true });
  crane(3900, 610, 140);
  saddle(3962, 226, 446, { stacks: [0.3] });
  stepped(4192, 164, 462);
  mansard(4360, 256, 420);
  onion(4622, 520);
  gable(4740, 150, 404);
  fence(4890, 290, 110);
  trees(4930, [
    [0, 280, 66],
    [108, 220, 50],
    [206, 300, 70],
  ]);
  flat(5180, 150, 250);
  saddle(5330, 170, 200, { rise: 54, stacks: [] });
  fence(5500, 120, 130);
  wheel(5390, 380, 250);
  saddle(5650, 216, 430, { stacks: [0.26, 0.7] });
  gable(5870, 150, 470, { pitch: 0.5 });
  saddle(6024, 236, 364, { dormers: 3, stacks: [0.8] });
  trees(6300, [
    [0, 260, 60],
    [96, 210, 46],
  ]);
  flat(6440, 160, 240);
  saddle(6600, 180, 200, { rise: 50, stacks: [0.3] });
  fence(6780, 230, 96);
  trees(6840, [
    [0, 220, 50],
    [130, 180, 40],
    [330, 150, 34],
  ]);

  const group = (attributes, list) =>
    list.length ? `<g ${attributes}>${list.map(d => `<path d="${d}"/>`).join('')}</g>` : '';
  return parts.map((part, index) => [
    `bagby-${index + 1}`,
    `0 0 ${SPAN} ${HEIGHT}`,
    () =>
      group(`fill="${WALL}"`, part.wall) +
      group(`fill="${ROOF}"`, part.roof) +
      group(`fill="none" stroke="${ROOF}" stroke-width="9"`, part.lines) +
      group(`fill="none" stroke="${ROOF}" stroke-width="3.4" opacity=".8"`, part.thin) +
      group(`fill="${WALL}"`, part.front) +
      group(`fill="${PANE}"`, part.glass) +
      (part.pane ? `<path d="${part.pane}" fill="${PANE}"/>` : '') +
      (part.lit ? `<path d="${part.lit}" fill="${LIT}"/>` : ''),
    true,
  ]);
};
