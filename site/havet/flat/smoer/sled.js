import { INK, at, clamp, dot, mix, paint } from '../draw.js';

const SIZE = 1.24;

const blockAt = (ctx, left, time, cold) => {
  const w = mix(30, 62, left),
    h = mix(13, 50, left),
    round = mix(13, 5, left),
    sag = (1 - left) * 9;
  if (left < 0.75) {
    ctx.beginPath();
    ctx.ellipse(-4, -15, mix(48, 34, left), 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f0c84a';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(-4 - w / 2, -15 - h, w, h, [round, round * 1.3, 4, 4]);
  ctx.fillStyle = '#ffe27f';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#f0c84a';
  ctx.fillRect(-4 + w * 0.24, -15 - h, w, h);
  ctx.fillStyle = '#fff0a8';
  ctx.fillRect(-4 - w / 2, -15 - h, w, h * 0.22);
  if (cold > 0) {
    ctx.globalAlpha = cold;
    ctx.fillStyle = '#d9f1fb';
    ctx.fillRect(-4 - w / 2, -15 - h * 0.42, w, h * 0.42);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(-4 - w / 2, -15 - h, w, h, [round, round * 1.3, 4, 4]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  if (sag > 1.5)
    for (const [where, long] of [
      [-0.34, 1],
      [0.02, 1.5],
      [0.36, 0.8],
    ]) {
      const x = -4 + w * where,
        y = -15 - h * 0.72,
        d = sag * long * (1 + Math.sin(time * 4 + where * 9) * 0.2);
      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.lineTo(x - 4, y + d);
      ctx.quadraticCurveTo(x, y + d + 7, x + 4, y + d);
      ctx.lineTo(x + 5, y);
      ctx.fillStyle = '#fff0a8';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  if (left > 0.12)
    paint(ctx, `M${-4 - w * 0.3} ${-15 - h * 0.62}H${-4 + w * 0.02}`, null, 2.2, '#c97a12');
  if (cold > 0.5)
    for (let i = 0; i < 3; i++) {
      const k = (time * 0.7 + i / 3) % 1,
        x = -4 + (i - 1) * w * 0.4;
      at(ctx, x, -20 - h - k * 12, { sx: Math.sin(k * Math.PI), turn: k }, () =>
        paint(ctx, 'M-6 0H6M-3-5L3 5M3-5L-3 5', null, 2.4, '#fff'),
      );
    }
};

export const drawSled = (ctx, state, crew, time, look) => {
  const cold = clamp((state.left - 0.35) * 2) * (1 - clamp(state.melting * 1.6)),
    tuck = look.tuck,
    bounce = look.squash;
  ctx.save();
  ctx.translate(state.x, state.y);
  ctx.rotate(look.turn);
  ctx.scale(SIZE * (1 + bounce * 0.5), SIZE * (1 - bounce));
  paint(ctx, 'M-78-8C-86-8-86-1-78-1H62C80-1 90-14 84-26', null, 7.5);
  paint(ctx, 'M-78-8C-86-8-86-1-78-1H62C80-1 90-14 84-26', null, 2.6, '#c3cad8');
  paint(ctx, 'M-60-4V-14M-14-4V-14M36-4V-14', null, 5);
  if (look.rider)
    crew.walker.draw(ctx, look.pose, -62, -13, {
      size: 0.56,
      sx: 1 + tuck * 0.1,
      sy: 1 - tuck * 0.16,
      turn: tuck * 0.16 - look.lean,
    });
  blockAt(ctx, state.left, time, cold);
  crew.snowman(ctx, 48, -14, {
    size: 0.52,
    sx: 1 + tuck * 0.12,
    sy: 1 - tuck * 0.18 + look.lean * 0.3,
    turn: tuck * 0.2 - look.lean * 0.9,
  });
  ctx.beginPath();
  ctx.roundRect(-86, -17, 162, 8, 4);
  ctx.fillStyle = '#d9a066';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  dot(ctx, -58, -13, 1.6, 1.6, INK);
  dot(ctx, 40, -13, 1.6, 1.6, INK);
  ctx.restore();
};

export const drawGhost = (ctx, x, y, turn) =>
  at(ctx, x, y, { turn, sx: SIZE, alpha: 0.72 }, () => {
    paint(ctx, 'M-78-1H62C80-1 90-14 84-26', null, 5, '#fff9ee');
    paint(ctx, 'M-82-14H74V-9H-82Z', '#fff9ee', 0);
    paint(ctx, 'M-34-16V-60H28V-16Z', '#fff9ee', 0);
    dot(ctx, 50, -32, 21, 17, '#fff9ee');
    dot(ctx, 50, -58, 16, 14, '#fff9ee');
    dot(ctx, 50, -78, 12, 11, '#fff9ee');
    dot(ctx, -62, -60, 27, 26, '#fff9ee');
    paint(ctx, 'M-66-34V-14M-56-34V-14', null, 5, '#fff9ee');
  });
