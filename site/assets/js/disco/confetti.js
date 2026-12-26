import { disco } from '../front/state.js';
import { INK } from '../front/config.js';
import { pickRandom, randomBetween } from '../core/random.js';
import { DISCO_COLORS, DISCO_SECONDS, toRgba } from './settings.js';

export function createConfetti(view, ctx) {
  const pieces = [];

  return {
    burst() {
      const count = view.width < 700 ? 16 : 30;
      for (const side of [0, 1])
        for (let i = 0; i < count; i++) {
          const lift = Math.sqrt(view.height) * randomBetween(22, 44);
          pieces.push({
            x: side ? view.width + 6 : -6,
            y: view.ground + randomBetween(0, 30),
            vx: (side ? -1 : 1) * view.width * randomBetween(0.08, 0.62),
            vy: -lift,
            turn: randomBetween(0, 6.3),
            spin: randomBetween(-7, 7),
            flip: randomBetween(0, 6.3),
            size: randomBetween(8, 13),
            color: toRgba(pickRandom(DISCO_COLORS)),
            age: 0,
            life: Math.min(
              randomBetween(1.7, 2.3),
              DISCO_SECONDS - disco.t - randomBetween(0.1, 0.5),
            ),
          });
        }
    },
    draw(dt) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      for (let i = pieces.length - 1; i >= 0; i--) {
        const piece = pieces[i];
        piece.age += dt;
        if (piece.age > piece.life || piece.y > view.height + 20) {
          pieces.splice(i, 1);
          continue;
        }
        piece.vy += 1050 * dt;
        piece.vx *= 1 - 0.6 * dt;
        piece.x += piece.vx * dt;
        piece.y += piece.vy * dt;
        piece.turn += piece.spin * dt;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (piece.life - piece.age) * 4);
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.turn);
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(piece.flip + piece.age * 6)));
        ctx.beginPath();
        ctx.roundRect(-piece.size / 2, -piece.size * 0.36, piece.size, piece.size * 0.72, 1.5);
        ctx.fillStyle = piece.color;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    },
  };
}
