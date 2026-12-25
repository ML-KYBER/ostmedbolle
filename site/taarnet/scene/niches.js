import { arcPoints, createBuilder, ribbon } from './mesh-builder.js';
import { TONES } from './tones.js';
import { CORE_RADIUS, LINE, NICHE, along, outward, polar } from './measures.js';

const ARCH_STEPS = 10;
const LIGHT_FROM = [-Math.SQRT1_2, Math.SQRT1_2];
const LAMP_HEIGHT = NICHE.straight + NICHE.width / 2 + 0.06;
const GLOW_HEIGHT = 0.34;
const UP = [0, 1, 0];

const archOutline = () => {
  const half = NICHE.width / 2;
  const arc = arcPoints(0, NICHE.straight, half, Math.PI, 0, ARCH_STEPS);
  return [
    { point: [-half, 0], out: [-1, 0] },
    ...arc.map(([u, v]) => ({
      point: [u, v],
      out: [u / half, (v - NICHE.straight) / half],
    })),
    { point: [half, 0], out: [1, 0] },
  ];
};

const OUTLINE = archOutline();
const SHADED = OUTLINE.map(({ point, out }) => {
  const depth = 0.085 * Math.max(0, out[0] * LIGHT_FROM[0] + out[1] * LIGHT_FROM[1]);
  return [point[0] - out[0] * depth, point[1] - out[1] * depth];
});

const disc = (cu, cv, radius, sides) =>
  arcPoints(cu, cv, radius, 0, Math.PI * 2, sides).slice(0, sides);

const addRecess = shape => {
  const points = OUTLINE.map(({ point }) => point);
  shape(points, 0.01, TONES.nicheBack);
  for (let i = 0; i + 1 < OUTLINE.length; i++)
    shape([points[i], points[i + 1], SHADED[i + 1], SHADED[i]], 0.014, TONES.nicheShade);
  for (const quad of ribbon(points, LINE)) shape(quad, 0.018, TONES.ink);
};

const addLedge = ({ flat, shape, place, facing, tangent }) => {
  const half = NICHE.ledgeWidth / 2;
  const rim = NICHE.ledgeRim;
  const deep = NICHE.ledgeDepth;
  shape(
    [
      [-half, -rim],
      [half, -rim],
      [half + 0.09, -rim - 0.1],
      [-half + 0.09, -rim - 0.1],
    ],
    0.006,
    TONES.wallShade,
  );
  flat.fan(
    [place(-half, 0, -0.04), place(half, 0, -0.04), place(half, 0, deep), place(-half, 0, deep)],
    TONES.ledge,
    UP,
  );
  flat.fan(
    [
      place(-half, -rim, deep),
      place(half, -rim, deep),
      place(half, 0, deep),
      place(-half, 0, deep),
    ],
    TONES.ink,
    facing,
  );
  for (const side of [-1, 1])
    flat.fan(
      [
        place(side * half, -rim, -0.04),
        place(side * half, -rim, deep),
        place(side * half, 0, deep),
        place(side * half, 0, -0.04),
      ],
      TONES.ink,
      tangent.map(value => value * side),
    );
};

const addNamePlate = shape => {
  const plate = (inset, lift, tone) =>
    shape(
      [
        [-0.17 + inset, -0.31 + inset],
        [0.17 - inset, -0.31 + inset],
        [0.17 - inset, -0.18 - inset],
        [-0.17 + inset, -0.18 - inset],
      ],
      lift,
      tone,
    );
  plate(0, 0.01, TONES.ink);
  plate(0.024, 0.014, TONES.brass);
};

const addNiche = ({ flat, glow }, place, facing, tangent) => {
  const shapeOn = builder => (points, lift, tone) =>
    builder.fan(
      points.map(([u, v]) => place(u, v, lift)),
      tone,
      facing,
    );
  const shape = shapeOn(flat);
  const light = shapeOn(glow);
  addRecess(shape);
  addLedge({ flat, shape, place, facing, tangent });
  addNamePlate(shape);
  shape(disc(0, LAMP_HEIGHT, 0.062, 10), 0.03, TONES.ink);
  shape(disc(0, LAMP_HEIGHT, 0.04, 10), 0.034, TONES.lamp);
  light(disc(0, GLOW_HEIGHT, 0.52, 16), 0.04, TONES.glowFaint);
  light(disc(0, GLOW_HEIGHT, 0.36, 16), 0.042, TONES.glow);
};

export const nicheFrame = (layout, index) => {
  const slot = layout.slotOf(index);
  const { angle, y } = layout.at(slot);
  return { slot, angle, y: y + NICHE.ledgeHeight };
};

export const buildNiches = (layout, chunks, count) => {
  for (let index = 0; index < count; index++) {
    const { slot, angle, y } = nicheFrame(layout, index);
    const [x, , z] = polar(CORE_RADIUS, angle, y);
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const place = (u, v, lift) => [x + cos * u + sin * lift, y + v, z - sin * u + cos * lift];
    addNiche(chunks.at(slot), place, outward(angle), along(angle));
  }
};

export const focusGeometries = () => {
  const lit = createBuilder();
  const halo = createBuilder();
  const facing = [0, 0, 1];
  const warm = TONES.lamp;
  const shine = { day: TONES.brass.day, night: TONES.lamp.night };
  const flat = (list, n, tone, builder = lit) =>
    builder.fan(
      list.map(([u, v]) => [u, v, n]),
      tone,
      facing,
    );
  flat(SHADED, 0.016, { day: warm.day, night: warm.night });
  flat(disc(0, LAMP_HEIGHT, 0.075, 12), 0.036, TONES.ink);
  flat(disc(0, LAMP_HEIGHT, 0.052, 12), 0.04, { day: TONES.inlay.night, night: warm.night });
  for (const turn of [-1.15, -0.55, 0, 0.55, 1.15]) {
    const from = [Math.sin(turn) * 0.12, LAMP_HEIGHT + Math.cos(turn) * 0.12];
    const to = [Math.sin(turn) * 0.2, LAMP_HEIGHT + Math.cos(turn) * 0.2];
    for (const quad of ribbon([from, to], LINE * 1.1))
      flat(quad, 0.036, { day: TONES.ink.day, night: shine.night });
  }
  flat(disc(0, GLOW_HEIGHT, 0.74, 18), 0.044, TONES.glowFaint, halo);
  flat(disc(0, GLOW_HEIGHT, 0.5, 18), 0.046, TONES.glow, halo);
  return { lit: lit.build(), halo: halo.build() };
};
