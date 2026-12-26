import { clamp } from '../../../assets/js/core/numbers.js';
import { INK, at, dot, mix, paint } from '../draw.js';

const SIZE = 1.24;

const BASE = -15;
const MIDDLE = -4;
const DRIPS = [
  [-0.34, 1],
  [0.02, 1.5],
  [0.36, 0.8],
];

const puddle = (ctx, left) => {
  ctx.beginPath();
  ctx.ellipse(MIDDLE, BASE, mix(48, 34, left), 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f0c84a';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.stroke();
};

const drips = (ctx, width, height, sag, time) => {
  for (const [where, length] of DRIPS) {
    const x = MIDDLE + width * where;
    const y = BASE - height * 0.72;
    const down = sag * length * (1 + Math.sin(time * 4 + where * 9) * 0.2);
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x - 4, y + down);
    ctx.quadraticCurveTo(x, y + down + 7, x + 4, y + down);
    ctx.lineTo(x + 5, y);
    ctx.fillStyle = '#fff0a8';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();
  }
};

const frost = (ctx, width, height, time) => {
  for (let i = 0; i < 3; i++) {
    const age = (time * 0.7 + i / 3) % 1;
    const x = MIDDLE + (i - 1) * width * 0.4;
    at(ctx, x, BASE - 5 - height - age * 12, { sx: Math.sin(age * Math.PI), turn: age }, () =>
      paint(ctx, 'M-6 0H6M-3-5L3 5M3-5L-3 5', null, 2.4, '#fff'),
    );
  }
};

const butter = (ctx, left, time, cold) => {
  const width = mix(30, 62, left);
  const height = mix(13, 50, left);
  const round = mix(13, 5, left);
  const sag = (1 - left) * 9;
  const edge = MIDDLE - width / 2;
  const top = BASE - height;
  const outline = () => {
    ctx.beginPath();
    ctx.roundRect(edge, top, width, height, [round, round * 1.3, 4, 4]);
  };
  if (left < 0.75) puddle(ctx, left);
  outline();
  ctx.fillStyle = '#ffe27f';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#f0c84a';
  ctx.fillRect(MIDDLE + width * 0.24, top, width, height);
  ctx.fillStyle = '#fff0a8';
  ctx.fillRect(edge, top, width, height * 0.22);
  if (cold > 0) {
    ctx.globalAlpha = cold;
    ctx.fillStyle = '#d9f1fb';
    ctx.fillRect(edge, BASE - height * 0.42, width, height * 0.42);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  outline();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  if (sag > 1.5) drips(ctx, width, height, sag, time);
  if (left > 0.12) {
    const shine = `M${MIDDLE - width * 0.3} ${BASE - height * 0.62}H${MIDDLE + width * 0.02}`;
    paint(ctx, shine, null, 2.2, '#c97a12');
  }
  if (cold > 0.5) frost(ctx, width, height, time);
};

export const drawSled = (ctx, state, crew, time, look) => {
  const cold = clamp((state.left - 0.35) * 2) * (1 - clamp(state.melting * 1.6));
  const { tuck, squash } = look;
  ctx.save();
  ctx.translate(state.x, state.y);
  ctx.rotate(look.turn);
  ctx.scale(SIZE * (1 + squash * 0.5), SIZE * (1 - squash));
  paint(ctx, 'M-78-8C-86-8-86-1-78-1H62C80-1 90-14 84-26', null, 7.5);
  paint(ctx, 'M-78-8C-86-8-86-1-78-1H62C80-1 90-14 84-26', null, 2.6, '#c3cad8');
  paint(ctx, 'M-60-4V-14M-14-4V-14M36-4V-14', null, 5);
  crew.walker.draw(ctx, look.pose, -62, -13, {
    size: 0.56,
    sx: 1 + tuck * 0.1,
    sy: 1 - tuck * 0.16,
    turn: tuck * 0.16 - look.lean,
  });
  butter(ctx, state.left, time, cold);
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
