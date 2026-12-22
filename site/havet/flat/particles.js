import { INK, TAU, word } from './draw.js';

const SIZE = 170;

const DRAW = {
  dot: (ctx, p, k) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.35 + 0.65 * k), 0, TAU);
    ctx.fill();
  },
  puff: (ctx, p, k) => {
    ctx.globalAlpha = k * p.alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.7 - k), 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  },
  drop: (ctx, p) => {
    const { x, y, size } = p;
    ctx.beginPath();
    ctx.moveTo(x, y - size * 1.9);
    ctx.bezierCurveTo(
      x + size * 0.3,
      y - size * 0.8,
      x + size,
      y - size * 0.4,
      x + size,
      y + size * 0.2,
    );
    ctx.arc(x, y + size * 0.2, size, 0, Math.PI);
    ctx.bezierCurveTo(x - size, y - size * 0.4, x - size * 0.3, y - size * 0.8, x, y - size * 1.9);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  },
  crumb: (ctx, p, k) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.turn);
    ctx.globalAlpha = Math.min(1, k * 3);
    ctx.fillRect(-p.size / 2, -p.size / 2.6, p.size, p.size / 1.3);
    ctx.restore();
  },
  star: (ctx, p, k) => {
    const long = p.size * k,
      thin = long * 0.24;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.turn);
    ctx.beginPath();
    ctx.moveTo(0, -long);
    ctx.quadraticCurveTo(0, 0, long, 0);
    ctx.quadraticCurveTo(0, 0, 0, long);
    ctx.quadraticCurveTo(0, 0, -long, 0);
    ctx.quadraticCurveTo(0, 0, 0, -long);
    ctx.lineWidth = thin;
    ctx.fill();
    ctx.restore();
  },
  word: (ctx, p, k) => {
    ctx.globalAlpha = Math.min(1, k * 2.5);
    const grow = Math.min(1, (1 - k) * 9),
      size = p.size * (grow < 1 ? grow * 1.12 : 1);
    word(ctx, p.text, p.x, p.y, Math.max(1, size), p.color, p.size * 0.22);
    ctx.globalAlpha = 1;
  },
};

export const createParticles = still => {
  const pool = Array.from({ length: SIZE }, () => ({ life: 0 }));
  let next = 0;

  const add = part => {
    const slot = pool[next];
    next = (next + 1) % SIZE;
    Object.assign(
      slot,
      { kind: 'dot', x: 0, y: 0, vx: 0, vy: 0, g: 0, size: 4, turn: 0, spin: 0, drag: 0, alpha: 1 },
      { color: '#fff', life: 0.6, floor: null, text: '' },
      part,
    );
    slot.full = slot.life;
    return slot;
  };

  return {
    add,
    burst: (count, make) => {
      const total = still ? Math.ceil(count / 3) : count;
      for (let index = 0; index < total; index++) add(make(index, total));
    },
    clear: () => pool.forEach(part => (part.life = 0)),
    step: dt => {
      for (const p of pool) {
        if (p.life <= 0) continue;
        p.life -= dt;
        p.vy += p.g * dt;
        const slow = p.drag ? Math.exp(-p.drag * dt) : 1;
        p.vx *= slow;
        p.vy *= slow;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.turn += p.spin * dt;
        if (p.floor !== null && p.y > p.floor) {
          p.y = p.floor;
          p.vy *= -0.3;
          p.vx *= 0.6;
        }
      }
    },
    draw: (ctx, only) => {
      for (const p of pool) {
        if (p.life <= 0 || (only && !only(p))) continue;
        ctx.fillStyle = p.color;
        DRAW[p.kind](ctx, p, p.life / p.full);
      }
    },
  };
};
