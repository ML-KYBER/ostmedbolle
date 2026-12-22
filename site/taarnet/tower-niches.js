import { arcPoints, createBuilder, ribbon } from './mesh-builder.js';
import { TONES } from './tones.js';
import { CORE_RADIUS, LINE, NICHE, polar } from './tower-measures.js';

const ARCH_STEPS = 10;
const LIGHT_FROM = [-Math.SQRT1_2, Math.SQRT1_2];
const LAMP_HEIGHT = NICHE.straight + NICHE.width / 2 + 0.06;
const GLOW_HEIGHT = 0.34;
const UP = [0, 1, 0];

const archOutline = () => {
  const half = NICHE.width / 2,
    arc = arcPoints(0, NICHE.straight, half, Math.PI, 0, ARCH_STEPS);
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

const drawNiche = (builders, place, facing, tangent) => {
  const { flat, glow } = builders,
    points = OUTLINE.map(({ point }) => point),
    shape = (list, n, tone) =>
      flat.fan(
        list.map(([u, v]) => place(u, v, n)),
        tone,
        facing,
      ),
    half = NICHE.ledgeWidth / 2,
    rim = NICHE.ledgeRim,
    deep = NICHE.ledgeDepth;
  shape(points, 0.01, TONES.nicheBack);
  for (let i = 0; i + 1 < OUTLINE.length; i++)
    shape([points[i], points[i + 1], SHADED[i + 1], SHADED[i]], 0.014, TONES.nicheShade);
  for (const quad of ribbon(points, LINE)) shape(quad, 0.018, TONES.ink);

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
  flat.quad(
    place(-half, 0, -0.04),
    place(half, 0, -0.04),
    place(half, 0, deep),
    place(-half, 0, deep),
    TONES.ledge,
    UP,
  );
  flat.quad(
    place(-half, -rim, deep),
    place(half, -rim, deep),
    place(half, 0, deep),
    place(-half, 0, deep),
    TONES.ink,
    facing,
  );
  for (const side of [-1, 1])
    flat.quad(
      place(side * half, -rim, -0.04),
      place(side * half, -rim, deep),
      place(side * half, 0, deep),
      place(side * half, 0, -0.04),
      TONES.ink,
      tangent.map(value => value * side),
    );

  const plate = (inset, n, tone) =>
    shape(
      [
        [-0.17 + inset, -0.31 + inset],
        [0.17 - inset, -0.31 + inset],
        [0.17 - inset, -0.18 - inset],
        [-0.17 + inset, -0.18 - inset],
      ],
      n,
      tone,
    );
  plate(0, 0.01, TONES.ink);
  plate(0.024, 0.014, TONES.brass);

  shape(disc(0, LAMP_HEIGHT, 0.062, 10), 0.03, TONES.ink);
  shape(disc(0, LAMP_HEIGHT, 0.04, 10), 0.034, TONES.lamp);
  glow.fan(
    disc(0, GLOW_HEIGHT, 0.52, 16).map(([u, v]) => place(u, v, 0.04)),
    TONES.glowFaint,
    facing,
  );
  glow.fan(
    disc(0, GLOW_HEIGHT, 0.36, 16).map(([u, v]) => place(u, v, 0.042)),
    TONES.glow,
    facing,
  );
};

export const nicheFrame = (layout, index) => {
  const slot = layout.slotOf(index),
    { angle, y } = layout.at(slot);
  return { slot, angle, y: y + NICHE.ledgeHeight };
};

export const buildNiches = (layout, chunks, count) => {
  for (let index = 0; index < count; index++) {
    const { slot, angle, y } = nicheFrame(layout, index),
      origin = polar(CORE_RADIUS, angle, y),
      place = (u, v, n) => [
        origin[0] + Math.cos(angle) * u + Math.sin(angle) * n,
        origin[1] + v,
        origin[2] - Math.sin(angle) * u + Math.cos(angle) * n,
      ];
    drawNiche(
      chunks.at(slot),
      place,
      [Math.sin(angle), 0, Math.cos(angle)],
      [Math.cos(angle), 0, -Math.sin(angle)],
    );
  }
};

export const focusGeometries = () => {
  const lit = createBuilder(),
    halo = createBuilder(),
    facing = [0, 0, 1],
    warm = TONES.lamp,
    shine = { day: TONES.brass.day, night: TONES.lamp.night },
    flat = (list, n, tone, builder = lit) =>
      builder.fan(
        list.map(([u, v]) => [u, v, n]),
        tone,
        facing,
      );
  flat(SHADED, 0.016, { day: warm.day, night: warm.night });
  flat(disc(0, LAMP_HEIGHT, 0.075, 12), 0.036, TONES.ink);
  flat(disc(0, LAMP_HEIGHT, 0.052, 12), 0.04, { day: TONES.inlay.night, night: warm.night });
  for (const turn of [-1.15, -0.55, 0, 0.55, 1.15]) {
    const from = [Math.sin(turn) * 0.12, LAMP_HEIGHT + Math.cos(turn) * 0.12],
      to = [Math.sin(turn) * 0.2, LAMP_HEIGHT + Math.cos(turn) * 0.2];
    for (const quad of ribbon([from, to], LINE * 1.1))
      flat(quad, 0.036, { day: TONES.ink.day, night: shine.night });
  }
  flat(disc(0, GLOW_HEIGHT, 0.74, 18), 0.044, TONES.glowFaint, halo);
  flat(disc(0, GLOW_HEIGHT, 0.5, 18), 0.046, TONES.glow, halo);
  return { lit: lit.build(), halo: halo.build() };
};
