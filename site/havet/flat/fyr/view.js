import { clamp } from '../../../assets/js/core/numbers.js';
import { smooth } from '../../../assets/js/core/easing.js';
import { INK, TAU, at, bake, chance, dot } from '../draw.js';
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
  const { view, night, particles, camera } = stage;
  const colors = night ? NIGHT : DAY;
  const balcony = createBalcony(stage, state);
  let zoom = 1;
  let horizon = 0;
  let lampY = 0;
  let unit = 1;
  let center = 0;
  let mist = null;

  const spot = (x, y) => ({ sx: view.w / 2 + (x - center) * zoom, sy: horizon + y * zoom, zoom });

  const beamAt = sy => {
    const { sx } = spot(state.x, 0);
    const share = (lampY - sy) / (lampY - horizon - AIM * zoom);
    return {
      x: view.w / 2 + (sx - view.w / 2) * share,
      half: 12 * unit + (state.half * zoom - 12 * unit) * share,
    };
  };

  const aim = () => {
    const room = Math.max(0, EDGE - view.w / zoom / 2);
    center = clamp(state.x * 0.8, -room, room);
  };

  const horizonShare = () => {
    if (view.h > view.w) return 0.42;
    return view.h < 480 ? 0.36 : 0.44;
  };

  const resize = () => {
    zoom = clamp(Math.min(view.w / 620, view.h / 600), 0.5, 1.35);
    unit = clamp(Math.min(view.w / 400, view.h / 620), 0.62, 1.3);
    horizon = view.h * horizonShare();
    lampY = view.h - 104 * unit;
    mist = bake(900, 240, 1, ctx => {
      ctx.fillStyle = colors.mist;
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 6; i++) {
          const x = ((i * 150 + row * 60 + chance(i + row * 9) * 60) % 760) + 70;
          const y = 60 + row * 60;
          const w = 52 + chance(i * 3 + row) * 34;
          ctx.beginPath();
          ctx.roundRect(x - w, y - 15, w * 2, 30, 15);
          ctx.roundRect(x - w * 0.5, y - 32, w * 1.1, 34, 17);
          ctx.fill();
        }
    });
    aim();
  };

  const cone = (ctx, wide, high) => {
    const top = horizon - high * zoom;
    const far = beamAt(top);
    const half = far.half * wide;
    const foot = 12 * unit * wide;
    ctx.beginPath();
    ctx.moveTo(view.w / 2 - foot, lampY);
    ctx.lineTo(far.x - half, top);
    ctx.quadraticCurveTo(far.x, top - half * 0.35, far.x + half, top);
    ctx.lineTo(view.w / 2 + foot, lampY);
    ctx.closePath();
  };

  const put = (ctx, x, y, size, draw, { alpha = 1, flip = 1 } = {}) => {
    const { sx, sy } = spot(x, y);
    if (sx < -260 * zoom || sx > view.w + 260 * zoom) return;
    at(ctx, sx, sy, { sx: zoom * size * flip, sy: zoom * size, alpha }, draw);
  };

  const shapes = (ctx, lit) => {
    for (const shape of GLIMPSES) {
      const age = seen.get(shape.id);
      const pop = age === undefined ? 1 : 1 + 0.16 * Math.exp(-age * 4) * Math.cos(age * 14);
      const alpha = lit ? 1 : Math.max(state.clear, age === undefined ? 0.07 : 0.3);
      put(ctx, shape.x, shape.y, shape.size * pop, () => shape.draw(ctx, state.time), { alpha });
    }
  };

  const fleet = (ctx, lit, behind) => {
    for (const boat of ships) {
      if (boat.state === 'waiting') continue;
      if ((boat.kind === 1 && boat.state === 'lost') !== behind) continue;
      const home = boat.state !== 'lost';
      const alpha = lit || home ? 1 : Math.max(0.16, state.clear);
      const bob = Math.sin(state.time * 1.7 + boat.kind) * 0.04;
      const hop = boat.joy > 0 ? Math.abs(Math.sin(boat.joy * 9)) * 14 : 0;
      const draw = () => {
        ctx.rotate(bob);
        drawShip(ctx, boat.kind, { lit: home, time: state.time });
      };
      put(ctx, boat.x, boat.y - hop, 0.86 + boat.y / 900, draw, {
        alpha,
        flip: boat.vx < 0 ? -1 : 1,
      });
      if (lit || home) continue;
      const { sx, sy } = spot(boat.x, boat.y - 40);
      const glow = 0.6 + 0.4 * Math.sin(state.time * 2.6 + boat.kind * 2);
      if (boat.kind === 1 && Math.abs(boat.x - ROCK.x) < 84) continue;
      dot(ctx, sx, sy, (13 + glow * 5) * zoom, (13 + glow * 5) * zoom, 'rgba(255,200,110,.32)');
      dot(ctx, sx, sy, 5.4 * zoom + 0.8, 5.4 * zoom + 0.8, '#ffd27a');
    }
  };

  const water = (ctx, sea, wave) => {
    ctx.fillStyle = sea[0];
    ctx.fillRect(0, horizon, view.w, view.h - horizon);
    ctx.fillStyle = sea[1];
    ctx.fillRect(0, horizon + 150 * zoom, view.w, view.h);
    ctx.save();
    ctx.translate(view.w / 2 - center * zoom, horizon);
    ctx.scale(zoom, zoom);
    const left = center - view.w / zoom / 2 - 60;
    const right = center + view.w / zoom / 2 + 20;
    waves(ctx, left, right, 34, state.time, { color: wave, gap: 170 });
    waves(ctx, left, right, 176, -state.time, { color: wave, width: 3.4, gap: 230 });
    waves(ctx, left, right, 270, state.time, { color: wave, width: 3.8, gap: 260 });
    ctx.restore();
  };

  const fog = (ctx, alpha) => {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = alpha;
    const wide = 900 * zoom;
    for (let row = 0; row < 3; row++) {
      const shift =
        center * zoom * [0.9, 1.15, 0.7][row] + state.time * [-6, 9, 5][row] + row * 200;
      let x = -(((shift % wide) + wide) % wide);
      for (; x < view.w; x += wide)
        ctx.drawImage(mist, x, horizon + [-190, -20, -330][row] * zoom, wide, 240 * zoom);
    }
    ctx.globalAlpha = 1;
  };

  const tootsTowards = (sx, x) => {
    if (sx === x) return -Math.PI / 2;
    return sx < x ? 0 : Math.PI;
  };

  const calls = ctx => {
    for (const boat of ships) {
      if (boat.toot > 1.5) continue;
      const { sx, sy } = spot(boat.x, boat.y - 74);
      const x = clamp(sx, 26, view.w - 26);
      const out = x !== sx;
      const share = boat.toot / 1.5;
      const face = tootsTowards(sx, x);
      const big = (boat.loud ? 1.7 : 1) * (out ? 1.25 : 1);
      ctx.strokeStyle = night ? '#ffe27f' : '#fff9ee';
      for (let i = 0; i < 3; i++) {
        const radius = (12 + i * 15 + share * 18) * Math.max(0.7, zoom) * big;
        ctx.globalAlpha = clamp((1 - share) * 1.6) * (1 - i * 0.22);
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(x, sy, radius, face - 0.75, face + 0.75);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  };

  const rings = ctx => {
    for (const boat of ships) {
      if (boat.state !== 'lost' || boat.ring < 0.02) continue;
      const { sx, sy } = spot(boat.x, boat.y - 40);
      const r = Math.max(40, 78 * zoom);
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

  const drawSky = (ctx, [high, low]) => {
    ctx.fillStyle = high;
    ctx.fillRect(-20, 0, view.w + 40, horizon);
    ctx.fillStyle = low;
    ctx.fillRect(-20, horizon - 210 * zoom, view.w + 40, 210 * zoom);
  };

  const stars = ctx => {
    for (let i = 0; i < 40; i++)
      dot(ctx, chance(i) * view.w, chance(i + 50) * (horizon - 220 * zoom), 1.1, 1.1, '#6f7db5');
  };

  const clearSky = (ctx, clear) => {
    ctx.globalAlpha = clear;
    drawSky(ctx, colors.clear);
    ctx.globalAlpha = 1;
    const glow = Math.sin(clamp((state.ending - 1.4) / 2.4) * Math.PI);
    if (glow <= 0) return;
    ctx.fillStyle = `rgba(255,236,170,${glow * 0.85})`;
    ctx.fillRect(-20, horizon - 260 * zoom * smooth(glow), view.w + 40, 260 * zoom * smooth(glow));
  };

  const halo = ctx => {
    cone(ctx, 0.92, 420);
    ctx.fillStyle = colors.halo;
    ctx.fill();
    cone(ctx, 1.5, 190);
    ctx.fillStyle = colors.halo;
    ctx.fill();
  };

  const insideBeam = (ctx, clear) => {
    ctx.save();
    cone(ctx, 1, 230);
    ctx.clip();
    ctx.fillStyle = colors.litSky;
    ctx.fillRect(-20, 0, view.w + 40, horizon);
    shapes(ctx, true);
    water(ctx, colors.litSea, '#d9f1fb');
    fleet(ctx, true, true);
    put(ctx, ROCK.x, ROCK.y, 1.05, () => rock(ctx));
    put(ctx, HARBOUR.x, HARBOUR.y, 1.05, () => harbour(ctx));
    fog(ctx, (night ? 0.05 : 0.16) * (1 - clear));
    ctx.fillStyle = 'rgba(255,240,170,.16)';
    ctx.fillRect(-20, horizon, view.w + 40, view.h);
    ctx.restore();
  };

  return {
    spot,
    beamAt,
    resize,
    get zoom() {
      return zoom;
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
      const { clear } = state;
      camera.screen(ctx, view);
      ctx.translate(Math.sin(state.time * 70) * camera.shake, 0);
      drawSky(ctx, colors.sky);
      if (night) stars(ctx);
      if (clear) clearSky(ctx, clear);
      shapes(ctx, false);
      water(ctx, colors.sea, colors.wave);
      if (clear) {
        ctx.globalAlpha = clear;
        water(ctx, colors.litSea, '#a8def8');
        ctx.globalAlpha = 1;
      }
      fleet(ctx, false, true);
      put(ctx, ROCK.x, ROCK.y, 1.05, () => rock(ctx), { alpha: Math.max(0.42, clear) });
      put(ctx, HARBOUR.x, HARBOUR.y, 1.05, () => harbour(ctx), { alpha: 0.92 });
      fog(ctx, 0.62 * (1 - clear));
      halo(ctx);
      insideBeam(ctx, clear);
      fleet(ctx, false, false);
      ctx.save();
      cone(ctx, 1, 230);
      ctx.clip();
      fleet(ctx, true, false);
      ctx.restore();
      rings(ctx);
      calls(ctx);
      ctx.save();
      ctx.translate(view.w / 2 - center * zoom, horizon);
      ctx.scale(zoom, zoom);
      particles.draw(ctx);
      ctx.restore();
      ctx.strokeStyle = INK;
      balcony.draw(ctx, {
        unit,
        reach: spot(state.x, 0).sx - view.w / 2,
        rise: lampY - horizon - AIM * zoom,
      });
    },
  };
};
