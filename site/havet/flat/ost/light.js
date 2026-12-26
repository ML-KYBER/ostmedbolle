import { clamp } from '../../../assets/js/core/numbers.js';
import { TAU, dot, paint } from '../draw.js';
import { HEART } from './level.js';

export const lantern = (ctx, man, time) => {
  const x = man.x + (man.flip ? -34 : 34);
  const y = man.y + 14 + Math.sin(time * 5) * 1.5;
  dot(ctx, x, y, 17 + Math.sin(time * 9), 17, 'rgba(255,226,127,.4)');
  paint(ctx, `M${x - 5} ${y - 9}Q${x} ${y - 18} ${x + 5} ${y - 9}`, null, 2.4);
  ctx.beginPath();
  ctx.roundRect(x - 7, y - 9, 14, 18, 4);
  ctx.fillStyle = '#ffe27f';
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.stroke();
};

export const horn = (ctx, man, pose) => {
  const side = man.flip ? -1 : 1;
  const big = 1 + Math.sin(clamp(pose / 0.45) * Math.PI) * 0.35;
  ctx.save();
  ctx.translate(man.x + side * 26, man.y - 26);
  ctx.scale(side * big, big);
  ctx.rotate(-0.4);
  paint(ctx, 'M-4-4L20-13C25-14 25 14 20 13L-4 4Z', '#ffb43f', 2.8);
  paint(ctx, 'M21-14C28-10 28 10 21 14C16 8 16-8 21-14Z', '#ffd27a', 2.6);
  ctx.restore();
};

export const edgeGlow = (ctx, view, camera, since) => {
  if (since < 0 || since > 1.8) return;
  const [hx, hy] = camera.toScreen(HEART.x, HEART.y);
  const inset = 30;
  if (hx > inset && hx < view.w - inset && hy > inset && hy < view.h - inset) return;
  const cx = view.w / 2;
  const cy = view.h / 2;
  const dx = hx - cx;
  const dy = hy - cy;
  const k = Math.min(
    (cx - inset) / Math.max(1, Math.abs(dx)),
    (cy - inset) / Math.max(1, Math.abs(dy)),
  );
  const x = cx + dx * k;
  const y = cy + dy * k;
  const power = Math.sin(clamp(since / 1.8) * Math.PI);
  const r = 150 + power * 90;
  const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
  fill.addColorStop(0, `rgba(255,216,74,${0.75 * power})`);
  fill.addColorStop(1, 'rgba(255,180,63,0)');
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.globalAlpha = power;
  for (let i = 0; i < 3; i++) {
    const out = -22 - i * 17 + ((since * 40) % 17);
    paint(ctx, `M${out} -11L${out + 11} 0L${out} 11`, null, 8);
    paint(ctx, `M${out} -11L${out + 11} 0L${out} 11`, null, 4, '#ffd84a');
  }
  ctx.restore();
};
