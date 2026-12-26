import { clamp } from '../../../assets/js/core/numbers.js';
import { INK, TAU, at, bake, chance, dot, paint, path, word } from '../draw.js';
import { boat, cloud, gull, sky, slice, sun, waves } from '../things.js';
import {
  CAVE,
  CHEESE,
  CHUTE,
  EYES,
  FLOOR,
  HEART,
  HILL,
  SCRATCH,
  outlinePath,
  solidPath,
} from './level.js';

const SPEED = 780;
const FADE = 3;
const DAY = {
  sky: [
    [0, '#a9d8f7'],
    [1, '#eef7fb'],
  ],
  sea: ['#4aa4dc', '#a8def8'],
  sand: ['#f3dfae', '#e6cd96'],
  hill: ['#ffb43f', '#dd8a25', '#ffd27a'],
};
const NIGHT = {
  sky: [
    [0, '#0d1536'],
    [1, '#41589c'],
  ],
  sea: ['#2a3c78', '#74f2df'],
  sand: ['#a89a8c', '#8d8078'],
  hill: ['#e09a3a', '#b9722a', '#eebc6a'],
};

const bubbles = Array.from({ length: 46 }, (_, i) => ({
  x: 60 + chance(i) * 3060,
  y: 380 + chance(i + 50) * 1980,
  r: 9 + chance(i + 90) * 26,
}));

const litAt = (pings, x, y, time) => {
  let light = 0;
  for (const ping of pings) {
    const since = time - ping.at - Math.hypot(x - ping.x, y - ping.y) / SPEED;
    if (since > 0 && since < FADE) light = Math.max(light, 1 - since / FADE);
  }
  return light;
};

export const createCave = (view, night, scratched) => {
  const colors = night ? NIGHT : DAY;
  const solid = solidPath(CAVE);
  const outline = outlinePath(CAVE);
  const chute = solidPath(CHUTE);
  const chuteLine = outlinePath(CHUTE);
  const hill = path(HILL);
  const free = bubbles.filter(
    ({ x, y, r }) =>
      !CAVE.concat(CHUTE).some(s => {
        const t = clamp(
          ((x - s.x0) * (s.x1 - s.x0) + (y - s.y0) * (s.y1 - s.y0)) /
            ((s.x1 - s.x0) ** 2 + (s.y1 - s.y0) ** 2 || 1),
        );
        return (
          Math.hypot(x - s.x0 - (s.x1 - s.x0) * t, y - s.y0 - (s.y1 - s.y0) * t) < s.r + r + 12
        );
      }),
  );
  let backdrop = null;

  const resize = () => {
    backdrop = bake(view.w, view.h, 1, ctx => {
      sky(ctx, view.w, view.h, colors.sky);
      if (night)
        for (let i = 0; i < 60; i++)
          dot(ctx, chance(i) * view.w, chance(i + 90) * view.h * 0.6, 1.1, 1.1, '#fff9ee');
    });
  };

  const outside = (ctx, camera, time) => {
    const left = camera.left - 10;
    const right = camera.left + camera.width + 10;
    const bottom = camera.top + camera.height + 10;
    cloud(ctx, -330 + Math.sin(time * 0.1) * 20, 1290, 1.1, night ? '#5a6a9c' : '#fff');
    cloud(ctx, 3560 + Math.sin(time * 0.1) * 20, 1360, 1.2, night ? '#5a6a9c' : '#fff');
    if (!night) sun(ctx, 3420, 1180, 1.3, time, { grin: 0.2, night: false });
    gull(ctx, 3380 + Math.sin(time * 0.3) * 120, 1440 + Math.sin(time * 0.7) * 20, 1.1, time);
    ctx.fillStyle = colors.sea[0];
    ctx.fillRect(left, 1660, right - left, bottom - 1660);
    waves(ctx, left, right, 1664, time, { color: colors.sea[1], gap: 130 });
    waves(ctx, left, right, 1715, -time, { color: colors.sea[1], gap: 210 });
    boat(ctx, 3760, 1775, { size: 0.9, turn: Math.sin(time) * 0.02 });
    paint(
      ctx,
      `M${left} ${FLOOR}Q-200 ${FLOOR - 12} 40 ${FLOOR}V${bottom}H${left}Z`,
      colors.sand[0],
      3,
    );
    paint(
      ctx,
      `M3100 ${FLOOR}H3560Q3680 ${FLOOR + 2} 3760 ${FLOOR + 90}T3990 ${FLOOR + 420}V${bottom + 500}H3100Z`,
      colors.sand[0],
      3,
    );
    for (const x of [-290, -120, 3300, 3480])
      paint(ctx, `M${x} ${FLOOR + 34}q14-6 28 0m16 22q10-5 20 0`, null, 3, colors.sand[1]);
  };

  const interior = (ctx, shape, line, dark, bright) => {
    ctx.fillStyle = dark;
    ctx.fill(shape);
    ctx.save();
    ctx.clip(shape);
    ctx.translate(9, 15);
    ctx.fillStyle = bright;
    ctx.fill(shape);
    ctx.restore();
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.stroke(line);
  };

  const mass = (ctx, open) => {
    paint(ctx, hill, colors.hill[1], 4);
    ctx.save();
    ctx.clip(hill);
    ctx.translate(-34, 0);
    paint(ctx, hill, colors.hill[0], 0);
    ctx.translate(58, 34);
    paint(ctx, hill, null, 22, colors.hill[2]);
    ctx.translate(-24, -34);
    for (const { x, y, r } of free) {
      dot(ctx, x, y, r, r * 0.92, colors.hill[1], 2.6);
      dot(ctx, x + r * 0.16, y + r * 0.24, r * 0.68, r * 0.6, '#c97a12');
    }
    interior(ctx, solid, outline, '#7a4312', '#a8641c');
    if (open) interior(ctx, chute, chuteLine, '#c97a12', '#ffd27a');
    ctx.restore();
    paint(ctx, hill, null, 4.4);
  };

  const scratch = ctx =>
    at(ctx, SCRATCH[0], SCRATCH[1], { turn: -0.08 }, () => {
      word(ctx, scratched, 0, 0, 38, { fill: '#ffd27a' });
      paint(ctx, 'M-34 40Q0 58 34 40L28 38H-28ZM0 36V18L16 32H0', null, 3, '#ffd27a');
      paint(ctx, 'M-52-30l12 6M58 26l-12-8M-60 30l10-4', null, 2.4, '#c97a12');
    });

  const dark = (ctx, camera, { x, y }, radius, power) => {
    if (power <= 0.01) return;
    const fill = ctx.createRadialGradient(x, y, 0, x, y, radius * 1.3);
    const stops = [
      [0, 0],
      [0.6, 0],
      [0.615, 0.34],
      [0.76, 0.36],
      [0.775, 0.68],
      [0.94, 0.7],
      [0.955, 0.95],
      [1, 0.95],
    ];
    stops.forEach(([where, alpha]) => fill.addColorStop(where, `rgba(28,16,32,${alpha * power})`));
    ctx.save();
    ctx.clip(hill);
    ctx.fillStyle = fill;
    ctx.fillRect(camera.left - 20, camera.top - 20, camera.width + 40, camera.height + 40);
    ctx.restore();
  };

  const rings = (ctx, pings, time) => {
    for (const { x, y, at: born, gold } of pings) {
      const age = time - born;
      const r = age * SPEED;
      const reach = FADE * SPEED;
      if (age < 0 || age > FADE * 1.9) continue;
      const fill = ctx.createRadialGradient(x, y, Math.max(0, r - reach), x, y, Math.max(1, r));
      const tone = gold ? '255,216,74' : '255,244,214';
      fill.addColorStop(0, `rgba(${tone},0)`);
      fill.addColorStop(0.9, `rgba(${tone},.85)`);
      fill.addColorStop(0.999, `rgba(${tone},1)`);
      fill.addColorStop(1, `rgba(${tone},0)`);
      ctx.save();
      ctx.clip(hill);
      ctx.strokeStyle = fill;
      ctx.lineWidth = gold ? 9 : 6;
      ctx.stroke(outline);
      ctx.restore();
      for (let i = 0; i < 3; i++) {
        const ring = r - i * 26;
        const alpha = (gold ? 0.75 : 0.6) * clamp(1 - age / 2.4) * (1 - i * 0.3);
        if (ring < 8 || alpha <= 0) continue;
        ctx.beginPath();
        ctx.arc(x, y, ring, 0, TAU);
        ctx.lineWidth = (gold ? 9 : 5) - i * 1.5;
        ctx.strokeStyle = `rgba(${tone},${alpha})`;
        ctx.stroke();
      }
    }
  };

  return {
    resize,
    draw: (ctx, camera, time, open) => {
      camera.screen(ctx, view);
      ctx.drawImage(backdrop, 0, 0, view.w, view.h);
      camera.world(ctx, view, time);
      if (camera.left < 160 || camera.left + camera.width > 3000) outside(ctx, camera, time);
      mass(ctx, open);
    },
    dark,
    rings,
    treasure: (ctx, taken, pings, near, time) => {
      CHEESE.forEach(([x, y], i) => {
        const light = Math.max(litAt(pings, x, y, time), near(x, y));
        if (!taken.has(i) && light > 0.02)
          at(ctx, x, y + Math.sin(time * 2.4 + i) * 4, { alpha: Math.min(1, light * 1.6) }, () =>
            slice(ctx, 0, 0, 1.1, Math.sin(time + i) * 0.1),
          );
      });
      const seen = Math.max(litAt(pings, ...SCRATCH, time), near(...SCRATCH));
      if (seen > 0.02) at(ctx, 0, 0, { alpha: Math.min(1, seen * 1.5) }, () => scratch(ctx));
      EYES.forEach(([x, y], i) => {
        const light = near(x, y) ? 0 : litAt(pings, x, y, time);
        if (light < 0.05 || (time * 1.7 + i) % 2.2 < 0.14) return;
        for (const side of [-9, 9]) {
          dot(ctx, x + side, y, 6, 7.5, `rgba(255,249,238,${Math.min(1, light * 2)})`);
          dot(ctx, x + side + 1.5, y + 1, 2.6, 3.6, INK);
        }
      });
    },
    heartAway: (x, y) => Math.hypot(x - HEART.x, y - HEART.y),
  };
};
