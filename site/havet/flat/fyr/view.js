import { INK, TAU, at, bake, chance, clamp, dot, ease } from '../draw.js';
import { waves } from '../things.js';
import { createBalcony } from './balcony.js';
import { GLIMPSES, harbour, rock, ship as drawShip } from './shapes.js';
import { HARBOUR, ROCK } from './ships.js';

const EDGE = 1600;
const AIM = 105;
const DAY = {
  sky: ['#8fafc4', '#a9c3d1'],
  sea: ['#7c9fb6', '#6b90a9'],
  wave: '#9dbbcb',
  mist: '#b9cfda',
  litSky: '#fdf0cc',
  litSea: ['#58b0e0', '#3f97cd'],
  halo: 'rgba(255,240,190,.3)',
  clear: ['#a9d8f7', '#e9f5fb'],
};
const NIGHT = {
  sky: ['#0b1230', '#18224d'],
  sea: ['#131c44', '#0f1738'],
  wave: '#2a3c78',
  mist: '#26346a',
  litSky: '#ffe9a6',
  litSea: ['#3f74a8', '#2f5f92'],
  halo: 'rgba(255,226,127,.2)',
  clear: ['#26346a', '#7a5c8c'],
};

export const createView = (stage, state, ships, seen) => {
  const { view, night, particles, camera } = stage,
    colors = night ? NIGHT : DAY;
  let z = 1,
    horizon = 0,
    lampY = 0,
    unit = 1,
    center = 0,
    mist = null,
    balcony = null;

  const spot = (x, y) => ({ sx: view.w / 2 + (x - center) * z, sy: horizon + y * z, z });

  const beamAt = sy => {
    const { sx } = spot(state.x, 0),
      k = (lampY - sy) / (lampY - horizon - AIM * z);
    return {
      x: view.w / 2 + (sx - view.w / 2) * k,
      half: 12 * unit + (state.half * z - 12 * unit) * k,
    };
  };

  const aim = () => {
    const room = Math.max(0, EDGE - view.w / z / 2);
    center = clamp(state.x * 0.8, -room, room);
  };

  const resize = () => {
    z = clamp(Math.min(view.w / 620, view.h / 600), 0.5, 1.35);
    unit = clamp(Math.min(view.w / 400, view.h / 620), 0.62, 1.3);
    horizon = view.h * (view.h > view.w ? 0.42 : view.h < 480 ? 0.36 : 0.44);
    lampY = view.h - 104 * unit;
    mist = bake(900, 240, 1, ctx => {
      ctx.fillStyle = colors.mist;
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 6; i++) {
          const x = ((i * 150 + row * 60 + chance(i + row * 9) * 60) % 760) + 70,
            y = 60 + row * 60,
            w = 52 + chance(i * 3 + row) * 34;
          ctx.beginPath();
          ctx.roundRect(x - w, y - 15, w * 2, 30, 15);
          ctx.roundRect(x - w * 0.5, y - 32, w * 1.1, 34, 17);
          ctx.fill();
        }
    });
    aim();
  };

  const cone = (ctx, wide, high) => {
    const top = horizon - high * z,
      far = beamAt(top),
      half = far.half * wide,
      foot = 12 * unit * wide;
    ctx.beginPath();
    ctx.moveTo(view.w / 2 - foot, lampY);
    ctx.lineTo(far.x - half, top);
    ctx.quadraticCurveTo(far.x, top - half * 0.35, far.x + half, top);
    ctx.lineTo(view.w / 2 + foot, lampY);
    ctx.closePath();
  };

  const put = (ctx, x, y, size, draw, alpha = 1, flip = 1) => {
    const { sx, sy } = spot(x, y);
    if (sx < -260 * z || sx > view.w + 260 * z) return;
    at(ctx, sx, sy, { sx: z * size * flip, sy: z * size, alpha }, draw);
  };

  const shapes = (ctx, lit) => {
    for (const shape of GLIMPSES) {
      const age = seen.get(shape.id),
        pop = age === undefined ? 1 : 1 + 0.16 * Math.exp(-age * 4) * Math.cos(age * 14),
        alpha = lit ? 1 : Math.max(state.clear, age === undefined ? 0.07 : 0.3);
      put(ctx, shape.x, shape.y, shape.size * pop, () => shape.draw(ctx, state.time), alpha);
    }
  };

  const fleet = (ctx, lit, behind) => {
    for (const boat of ships) {
      if (boat.state === 'venter') continue;
      if ((boat.kind === 1 && boat.state === 'væk') !== behind) continue;
      const home = boat.state !== 'væk',
        alpha = lit || home ? 1 : Math.max(0.16, state.clear),
        bob = Math.sin(state.time * 1.7 + boat.kind) * 0.04,
        hop = boat.joy > 0 ? Math.abs(Math.sin(boat.joy * 9)) * 14 : 0;
      put(
        ...[ctx, boat.x, boat.y - hop, 0.86 + boat.y / 900],
        () => {
          ctx.rotate(bob);
          drawShip(ctx, boat.kind, { lit: home, time: state.time });
        },
        alpha,
        boat.vx < 0 ? -1 : 1,
      );
      if (lit || home) continue;
      const { sx, sy } = spot(boat.x, boat.y - 40),
        glow = 0.6 + 0.4 * Math.sin(state.time * 2.6 + boat.kind * 2);
      if (boat.kind === 1 && Math.abs(boat.x - ROCK.x) < 84) continue;
      dot(ctx, sx, sy, (13 + glow * 5) * z, (13 + glow * 5) * z, 'rgba(255,200,110,.32)');
      dot(ctx, sx, sy, 5.4 * z + 0.8, 5.4 * z + 0.8, '#ffd27a');
    }
  };

  const water = (ctx, sea, wave) => {
    ctx.fillStyle = sea[0];
    ctx.fillRect(0, horizon, view.w, view.h - horizon);
    ctx.fillStyle = sea[1];
    ctx.fillRect(0, horizon + 150 * z, view.w, view.h);
    ctx.save();
    ctx.translate(view.w / 2 - center * z, horizon);
    ctx.scale(z, z);
    const left = center - view.w / z / 2 - 60,
      right = center + view.w / z / 2 + 20;
    waves(ctx, left, right, 34, state.time, wave, 3, 170);
    waves(ctx, left, right, 176, -state.time, wave, 3.4, 230);
    waves(ctx, left, right, 270, state.time, wave, 3.8, 260);
    ctx.restore();
  };

  const fog = (ctx, alpha) => {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = alpha;
    const wide = 900 * z;
    for (let row = 0; row < 3; row++) {
      const shift = center * z * [0.9, 1.15, 0.7][row] + state.time * [-6, 9, 5][row] + row * 200;
      let x = -(((shift % wide) + wide) % wide);
      for (; x < view.w; x += wide)
        ctx.drawImage(mist, x, horizon + [-190, -20, -330][row] * z, wide, 240 * z);
    }
    ctx.globalAlpha = 1;
  };

  const calls = ctx => {
    for (const boat of ships) {
      if (boat.toot > 1.5) continue;
      const { sx, sy } = spot(boat.x, boat.y - 74),
        x = clamp(sx, 26, view.w - 26),
        out = x !== sx,
        k = boat.toot / 1.5,
        big = (boat.loud ? 1.7 : 1) * (out ? 1.25 : 1);
      ctx.strokeStyle = night ? '#ffe27f' : '#fff9ee';
      for (let i = 0; i < 3; i++) {
        const r = (12 + i * 15 + k * 18) * Math.max(0.7, z) * big,
          face = out ? (sx < x ? 0 : Math.PI) : -Math.PI / 2;
        ctx.globalAlpha = clamp((1 - k) * 1.6) * (1 - i * 0.22);
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(x, sy, r, face - 0.75, face + 0.75);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  };

  const rings = ctx => {
    for (const boat of ships) {
      if (boat.state !== 'væk' || boat.ring < 0.02) continue;
      const { sx, sy } = spot(boat.x, boat.y - 40),
        r = Math.max(40, 78 * z);
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, TAU);
      ctx.lineWidth = 11;
      ctx.strokeStyle = 'rgba(43,29,20,.55)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + TAU * boat.ring);
      ctx.lineWidth = 6.5;
      ctx.strokeStyle = '#ffb43f';
      ctx.stroke();
    }
  };

  balcony = createBalcony(stage, state);

  return {
    spot,
    beamAt,
    resize,
    get zoom() {
      return z;
    },
    get center() {
      return center;
    },
    step: dt => {
      aim();
      balcony.step(dt);
      for (const boat of ships) boat.loud = Math.max(0, (boat.loud ?? 0) - dt);
    },
    draw: ctx => {
      camera.screen(ctx, view);
      const jx = Math.sin(state.time * 70) * camera.shake;
      ctx.translate(jx, 0);
      const clear = state.clear;
      ctx.fillStyle = colors.sky[0];
      ctx.fillRect(-20, 0, view.w + 40, horizon);
      ctx.fillStyle = colors.sky[1];
      ctx.fillRect(-20, horizon - 210 * z, view.w + 40, 210 * z);
      if (night)
        for (let i = 0; i < 40; i++)
          dot(ctx, chance(i) * view.w, chance(i + 50) * (horizon - 220 * z), 1.1, 1.1, '#6f7db5');
      if (clear) {
        ctx.globalAlpha = clear;
        ctx.fillStyle = colors.clear[0];
        ctx.fillRect(-20, 0, view.w + 40, horizon);
        ctx.fillStyle = colors.clear[1];
        ctx.fillRect(-20, horizon - 210 * z, view.w + 40, 210 * z);
        ctx.globalAlpha = 1;
        const glow = Math.sin(clamp((state.ending - 1.4) / 2.4) * Math.PI);
        if (glow > 0) {
          ctx.fillStyle = `rgba(255,236,170,${glow * 0.85})`;
          ctx.fillRect(-20, horizon - 260 * z * ease(glow), view.w + 40, 260 * z * ease(glow));
        }
      }
      shapes(ctx, false);
      water(ctx, colors.sea, colors.wave);
      if (clear) {
        ctx.globalAlpha = clear;
        water(ctx, colors.litSea, '#a8def8');
        ctx.globalAlpha = 1;
      }
      fleet(ctx, false, true);
      put(ctx, ROCK.x, ROCK.y, 1.05, () => rock(ctx), Math.max(0.42, clear));
      put(ctx, HARBOUR.x, HARBOUR.y, 1.05, () => harbour(ctx, true), 0.92);
      fog(ctx, 0.62 * (1 - clear));
      cone(ctx, 0.92, 420);
      ctx.fillStyle = colors.halo;
      ctx.fill();
      cone(ctx, 1.5, 190);
      ctx.fillStyle = colors.halo;
      ctx.fill();
      ctx.save();
      cone(ctx, 1, 230);
      ctx.clip();
      ctx.fillStyle = colors.litSky;
      ctx.fillRect(-20, 0, view.w + 40, horizon);
      shapes(ctx, true);
      water(ctx, colors.litSea, '#d9f1fb');
      fleet(ctx, true, true);
      put(ctx, ROCK.x, ROCK.y, 1.05, () => rock(ctx));
      put(ctx, HARBOUR.x, HARBOUR.y, 1.05, () => harbour(ctx, true));
      fog(ctx, (night ? 0.05 : 0.16) * (1 - clear));
      ctx.fillStyle = 'rgba(255,240,170,.16)';
      ctx.fillRect(-20, horizon, view.w + 40, view.h);
      ctx.restore();
      fleet(ctx, false, false);
      ctx.save();
      cone(ctx, 1, 230);
      ctx.clip();
      fleet(ctx, true, false);
      ctx.restore();
      rings(ctx);
      calls(ctx);
      ctx.save();
      ctx.translate(view.w / 2 - center * z, horizon);
      ctx.scale(z, z);
      particles.draw(ctx);
      ctx.restore();
      ctx.strokeStyle = INK;
      balcony.draw(ctx, {
        unit,
        reach: spot(state.x, 0).sx - view.w / 2,
        rise: lampY - horizon - AIM * z,
      });
    },
  };
};
