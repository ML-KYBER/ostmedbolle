import { HAND, TAU, bake, dot, paint } from '../draw.js';
import { HEART } from './level.js';

const SIZE = 27;
const FONT = `400 ${SIZE}px ${HAND}`;
const RINGS = [313, 281, 249, 217, 185];
const SPREAD = (150 / 180) * Math.PI;
const GAP = 24;

const widthOf = (ctx, text) =>
  [...text].reduce((sum, letter) => sum + ctx.measureText(letter).width, 0);

const arrange = (ctx, names) => {
  const arcs = RINGS.flatMap(r => [
      { r, top: true, room: r * SPREAD, names: [], used: 0 },
      { r: r + SIZE * 0.6, top: false, room: r * SPREAD, names: [], used: 0 },
    ]),
    sorted = names
      .map(name => ({ name, width: widthOf(ctx, name) }))
      .sort((a, b) => b.width - a.width);
  for (const entry of sorted) {
    const arc = arcs.find(({ room, used }) => used + entry.width + GAP <= room);
    if (!arc) continue;
    arc.names.push(entry);
    arc.used += entry.width + GAP;
  }
  return arcs.filter(arc => arc.names.length);
};

const writeArc = (ctx, { r, top, names, used, room }, color, dy) => {
  const space = GAP + (room - used) / names.length,
    total = names.reduce((sum, { width }) => sum + width + space, 0);
  let along = -total / 2 + space / 2;
  ctx.fillStyle = color;
  for (const { name } of names) {
    for (const letter of name) {
      const w = ctx.measureText(letter).width,
        angle = ((along + w / 2) / r) * (top ? 1 : -1) + (top ? -Math.PI / 2 : Math.PI / 2);
      ctx.save();
      ctx.translate(Math.cos(angle) * r, Math.sin(angle) * r + dy);
      ctx.rotate(top ? angle + Math.PI / 2 : angle - Math.PI / 2);
      ctx.fillText(letter, 0, 0);
      ctx.restore();
      along += w;
    }
    along += space;
  }
};

const names = (ctx, list, dark, light) => {
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const arc of arrange(ctx, list)) {
    if (light) writeArc(ctx, arc, light, 1.6);
    writeArc(ctx, arc, dark, 0);
  }
};

export const createChamber = (sixes, scale) => {
  const wide = HEART.r * 2,
    list = [...new Set(sixes.map(({ navn }) => navn))],
    inside = draw =>
      bake(wide, wide, scale, ctx => {
        ctx.translate(HEART.r, HEART.r);
        draw(ctx);
      }),
    wall = inside(ctx => {
      dot(ctx, 0, 0, HEART.r, HEART.r, '#dd8a25');
      dot(ctx, 6, 9, HEART.r - 12, HEART.r - 12, '#ffc765');
      dot(ctx, 0, 0, 150, 150, '#ffe09a');
      for (const r of [342, 150]) dot(ctx, 0, 0, r, r, null, 2.6, '#c97a12');
      names(ctx, list, '#6b360a', '#ffe9b8');
    }),
    shine = inside(ctx => names(ctx, list, '#fffdf0', null));

  return (ctx, glow, lit) => {
    const { x, y, r } = HEART;
    ctx.drawImage(wall, x - r, y - r, wide, wide);
    if (glow <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r * Math.min(1, glow), 0, TAU);
    ctx.clip();
    ctx.globalAlpha = lit;
    ctx.drawImage(shine, x - r, y - r, wide, wide);
    ctx.restore();
  };
};

const SIX =
  'M26-52C10-64-20-56-32-28C-46 6-40 50-2 54C30 56 44 32 40 10C36-10 10-20-8-6C-8-22 2-32 14-28C24-26 34-42 26-52ZM-2 10C10 4 18 12 16 22C14 34-6 36-8 22C-8 16-6 12-2 10Z';

export const goldenSix = (ctx, x, y, size, time) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.rotate(Math.sin(time * 1.3) * 0.05);
  paint(ctx, SIX, '#ffd84a', 0);
  ctx.save();
  ctx.clip(new Path2D(SIX), 'evenodd');
  ctx.fillStyle = '#f0a51e';
  ctx.beginPath();
  ctx.ellipse(16, 26, 44, 44, 0, 0, TAU);
  ctx.ellipse(6, 14, 44, 46, 0, 0, TAU);
  ctx.fill('evenodd');
  ctx.restore();
  paint(ctx, 'M-24-20C-18-38-6-46 8-46', null, 6, '#fff6c8');
  paint(ctx, SIX, null, 4.5);
  ctx.restore();
};
