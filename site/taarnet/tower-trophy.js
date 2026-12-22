import { digitShapes } from './glyphs.js';
import { arcPoints, lathe } from './mesh-builder.js';
import { NICHES_PER_TURN } from './tower-layout.js';
import { TONES } from './tones.js';
import { CORE_RADIUS, DRUM_HEIGHT, PLINTH_HEIGHT, polar } from './tower-measures.js';

const GLYPH_HEIGHT = 1.5;
const STAND = [
  [0.46, 0],
  [0.46, 0.06],
  [0.2, 0.14],
  [0.16, 0.3],
  [0.5, PLINTH_HEIGHT - 0.07],
  [0.56, PLINTH_HEIGHT],
  [0, PLINTH_HEIGHT],
];
const CREST = { height: 1.25, plate: 0.25, rim: 0.035, digit: 0.26, branch: 0.43, leaves: 7 };
const LEAF = { long: 0.125, wide: 0.055, edge: 0.024, lean: 0.75 };
const SPARKS = [
  [-0.62, 0.62, 0.11],
  [0.66, 0.5, 0.085],
  [0.42, 0.98, 0.07],
];
const PENNANT = { aside: -0.98, pole: 1.3, wide: 0.02, fly: 0.5, drop: 0.3 };

const outward = angle => [Math.sin(angle), 0, Math.cos(angle)];
const along = angle => [Math.cos(angle), 0, -Math.sin(angle)];

const crest = (lit, flat, angle, y) => {
  const facing = outward(angle),
    onWall = lift => (u, v) => polar(CORE_RADIUS + lift, angle + u / CORE_RADIUS, y + v),
    normalAt = u => outward(angle + u / CORE_RADIUS),
    shape = (builder, points, lift, tone) =>
      builder.fan(
        points.map(([u, v]) => onWall(lift)(u, v)),
        tone,
        facing,
        points.map(([u]) => normalAt(u)),
      ),
    onPlate = lift => (u, v) =>
      polar(CORE_RADIUS + lift, angle, y + v).map((value, k) => value + along(angle)[k] * u),
    plate = (builder, points, lift, tone) =>
      builder.fan(
        points.map(([u, v]) => onPlate(lift)(u, v)),
        tone,
        facing,
      ),
    disc = radius => arcPoints(0, CREST.height, radius, 0, Math.PI * 2, 18).slice(0, 18),
    leaf = (cu, cv, turn, long, wide) =>
      [
        [long, 0],
        [0, wide],
        [-long, 0],
        [0, -wide],
      ].map(([a, b]) => [
        cu + a * Math.cos(turn) - b * Math.sin(turn),
        cv + a * Math.sin(turn) + b * Math.cos(turn),
      ]);
  plate(flat, disc(CREST.plate + CREST.rim), 0.012, TONES.ink);
  plate(flat, disc(CREST.plate), 0.018, TONES.brass);
  for (const points of digitShapes(1))
    plate(
      flat,
      points.map(([gx, gy]) => [
        (gx - 0.5) * CREST.digit,
        CREST.height + (gy / GLYPH_HEIGHT - 0.5) * CREST.digit * GLYPH_HEIGHT,
      ]),
      0.024,
      TONES.ink,
    );
  for (const side of [-1, 1])
    for (let i = 0; i < CREST.leaves; i++) {
      const sweep = -0.85 + (i / (CREST.leaves - 1)) * 2.15,
        cu = side * Math.cos(sweep) * CREST.branch,
        cv = CREST.height + Math.sin(sweep) * CREST.branch,
        turn = side > 0 ? sweep + LEAF.lean : Math.PI - sweep - LEAF.lean;
      shape(
        flat,
        leaf(cu, cv, turn, LEAF.long + LEAF.edge, LEAF.wide + LEAF.edge),
        0.012,
        TONES.ink,
      );
      shape(
        lit,
        leaf(cu, cv, turn, LEAF.long, LEAF.wide),
        0.018,
        i % 2 ? TONES.leafDark : TONES.leaf,
      );
    }
};

const pennant = (flat, angle, y) => {
  const facing = outward(angle),
    side = along(angle),
    foot = polar(0.25, angle, y).map((value, k) => value + side[k] * PENNANT.aside),
    at = (u, v, n) =>
      foot.map((value, k) => value + side[k] * u + (k === 1 ? v : 0) + facing[k] * n),
    shape = (points, n, tone) =>
      flat.fan(
        points.map(([u, v]) => at(u, v, n)),
        tone,
        facing,
      ),
    { pole, wide, fly, drop } = PENNANT,
    cloth = inset => [
      [-wide - inset * 0.6, pole - inset],
      [-wide - fly + inset * 2.2, pole - drop / 2],
      [-wide - inset * 0.6, pole - drop + inset],
    ];
  shape(
    [
      [-wide, 0],
      [wide, 0],
      [wide, pole + 0.03],
      [-wide, pole + 0.03],
    ],
    0,
    TONES.ink,
  );
  shape(cloth(-0.03), 0.002, TONES.ink);
  shape(cloth(0.012), 0.004, TONES.pennant);
  for (const [u, v, size] of SPARKS)
    for (const [grow, n, tone] of [
      [1.45, 0.3, TONES.ink],
      [1, 0.302, TONES.glow],
    ])
      shape(
        [
          [u - PENNANT.aside, v],
          ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => {
            const reach = (i % 2 ? 0.3 : 1) * size * (i % 2 ? Math.sqrt(grow) : grow),
              turn = (i * Math.PI) / 4;
            return [u - PENNANT.aside + Math.sin(turn) * reach, v + Math.cos(turn) * reach];
          }),
        ],
        n,
        tone,
      );
  shape(arcPoints(0, pole + 0.06, 0.055, 0, Math.PI * 2, 10).slice(0, 10), 0.002, TONES.ink);
  shape(arcPoints(0, pole + 0.06, 0.032, 0, Math.PI * 2, 10).slice(0, 10), 0.004, TONES.brass);
};

export const buildTrophy = (layout, chunks, hull) => {
  const { angle, y } = layout.at(layout.topSlot),
    { lit, flat } = chunks.at(layout.topSlot + NICHES_PER_TURN),
    deck = y + DRUM_HEIGHT;
  lathe(
    lit,
    (vector, isDirection) => (isDirection ? vector : [vector[0], vector[1] + deck, vector[2]]),
    STAND,
    12,
    TONES.brass,
    hull,
  );
  crest(lit, flat, angle, y);
  pennant(flat, angle, deck);
};
