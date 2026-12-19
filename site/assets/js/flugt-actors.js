import { ATLAS } from './flugt-atlas.js';
import { frames, put } from './flugt-sprites.js';
import { camera, reachAlpha, screenX, screenY } from './flugt-camera.js';
import { drawWarmGlow } from './flugt-scene.js';

const CREAM = '#F9F3E8',
  NIGHT = '#0E0B15',
  CHAIN = '#A898D0',
  SURFACE = -0.3,
  FREEZE = 22,
  SQUASH_TIME = 0.12;

export const actorStats = { far: -99, drawn: 0 };

const rockFrame = item =>
  frames[item.h > 1 ? 'sten-hoej' : item.w > 1 ? 'sten-bred' : 'sten-lille'];

export function itemAlpha(item, left, right) {
  const alpha = reachAlpha(left, right);
  if (alpha > 0) {
    actorStats.drawn++;
    actorStats.far = Math.max(actorStats.far, left - camera.x);
  }
  return alpha;
}

function drawLantern(ctx, item, tick, sim) {
  const u = camera.u,
    at = sim.lanternAt(item, tick),
    left = Math.min(item.x, at.x) - 0.45,
    alpha = itemAlpha(item, left, Math.max(item.x, at.x) + 0.45);
  if (!alpha) return;
  ctx.globalAlpha = alpha;
  const px = screenX(item.x),
    py = screenY(item.top),
    reach = (item.len - 0.47) * u;
  drawWarmGlow(ctx, screenX(at.x), screenY(at.y), 2.6 * u);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-at.angle);
  ctx.strokeStyle = CHAIN;
  ctx.lineWidth = Math.max(1.5, 0.05 * u);
  ctx.lineCap = 'round';
  ctx.setLineDash([0.09 * u, 0.07 * u]);
  ctx.beginPath();
  ctx.moveTo(0, -0.4 * u);
  ctx.lineTo(0, reach);
  ctx.stroke();
  ctx.setLineDash([]);
  put(ctx, frames.lanterne, 0, reach, u);
  ctx.restore();
}

export function drawItems(ctx, game, tick, now, sim) {
  if (!game) return;
  const u = camera.u,
    flap = Math.floor(now / 70) % 4;
  for (const item of game.items) {
    if (item.k === 'rock') {
      const frame = rockFrame(item),
        centre = item.x + item.w / 2,
        alpha = itemAlpha(item, centre - frame.axU, centre + frame.axU);
      if (!alpha) continue;
      ctx.globalAlpha = alpha;
      const across = item.w / (frame === frames['sten-bred'] ? 1.5 : 0.7);
      put(ctx, frame, screenX(centre), screenY(0), u, Math.max(1, across), 1);
    } else if (item.k === 'bat') {
      const at = sim.batAt(item, tick),
        alpha = itemAlpha(item, at.x - 0.55, at.x + 0.55);
      if (!alpha) continue;
      ctx.globalAlpha = alpha;
      put(ctx, frames[`flagermus-${[1, 2, 3, 2][flap]}`], screenX(at.x), screenY(at.y), u);
    } else if (item.k === 'lantern') drawLantern(ctx, item, tick, sim);
    else if (item.k === 'slice' && !item.taken) {
      const alpha = itemAlpha(item, item.x - 0.35, item.x + 0.35);
      if (!alpha) continue;
      ctx.globalAlpha = alpha * (item.missed ? 0.75 : 1);
      const bob = Math.sin(now * 0.005 + item.id) * 0.06;
      put(ctx, frames.skive, screenX(item.x), screenY(item.y + bob), u);
    }
  }
  ctx.globalAlpha = 1;
}

export function drawFlag(ctx, name, x, label, small) {
  const frame = frames[name],
    alpha = reachAlpha(x - 0.3, x + 0.7);
  if (!alpha) return;
  const u = camera.u,
    fx = screenX(x),
    fy = screenY(0);
  ctx.globalAlpha = alpha;
  put(ctx, frame, fx, fy, u);
  ctx.font = `400 ${Math.max(15, Math.round((small ? 0.3 : 0.34) * u))}px "Caveat Brush", cursive`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = NIGHT;
  ctx.fillStyle = CREAM;
  const ty = fy - (frame.ayU + 0.12) * u;
  ctx.strokeText(label, fx + 0.25 * u, ty);
  ctx.fillText(label, fx + 0.25 * u, ty);
  ctx.globalAlpha = 1;
}

export function runnerPose(view, game, dt) {
  if (!game) {
    view.phase += (dt * 7) / 0.3;
    return { name: `loeb-${1 + (Math.floor(view.phase) % 6)}`, tilt: 0 };
  }
  if (game.over) {
    const since = game.tick - game.crash.tick;
    if (since <= FREEZE) return { name: 'stoed', tilt: 0 };
    view.roll += dt * (game.fall.sink ? 1.5 : 7 * Math.max(0.15, game.fall.vx / 5));
    return { name: 'fald', tilt: view.roll };
  }
  if (game.mode === 'fly')
    return {
      name: view.flame > 0 ? 'flyv-2' : 'flyv-1',
      tilt: Math.max(-0.35, Math.min(0.35, -game.vy * 0.03)),
    };
  if (!game.grounded) {
    if (game.vy > 1) view.air = 'hop-op';
    else if (game.vy < -1) view.air = 'hop-ned';
    return { name: view.air, tilt: 0 };
  }
  view.phase += (dt * game.speed) / (0.3 + (game.speed - 7) * 0.035);
  return { name: `loeb-${1 + (Math.floor(view.phase) % 6)}`, tilt: 0 };
}

export function drawRunner(ctx, pose, x, y, squash, sinking, hat) {
  const u = camera.u,
    frame = frames[pose.name],
    sx = screenX(x),
    sy = screenY(y);
  ctx.save();
  if (sinking) {
    ctx.beginPath();
    ctx.rect(sx - 2 * u, sy - 3 * u, 4 * u, screenY(SURFACE) - sy + 3 * u + 0.04 * u);
    ctx.clip();
  }
  ctx.translate(sx, sy);
  if (pose.tilt) {
    ctx.translate(0, -0.55 * u);
    ctx.rotate(pose.tilt);
    ctx.translate(0, 0.55 * u);
  }
  put(ctx, frame, 0, 0, u, squash.x, squash.y);
  const mount = hat && ATLAS.mounts[pose.name],
    hatFrame = hat && frames[`hat-${hat}`];
  if (mount && hatFrame) {
    const k = u / ATLAS.unit;
    ctx.translate(
      (mount.x - frame.axU * ATLAS.unit) * k * squash.x,
      (mount.y - frame.ayU * ATLAS.unit) * k * squash.y,
    );
    ctx.rotate((mount.r * Math.PI) / 180);
    put(ctx, hatFrame, 0, 0, u, squash.x, squash.y);
  }
  ctx.restore();
}

export function squashScale(squash, still) {
  const k = Math.min(1, squash.t / SQUASH_TIME),
    left = squash.amount * (1 - k) * (1 - k);
  if (!left || still) return { x: 1, y: 1 };
  return squash.kind === 'stretch'
    ? { x: 1 - 0.14 * left, y: 1 + 0.2 * left }
    : { x: 1 + 0.24 * left, y: 1 - 0.24 * left };
}

export function runnerAt(game, lag) {
  if (!game) return { x: 0, y: 0 };
  if (game.over) {
    const moving = game.tick - game.crash.tick > FREEZE,
      vx = moving ? game.fall.vx * (game.fall.sink ? 0.2 : 1) : 0,
      vy = moving && !game.fall.sink && game.y > 0 ? game.vy : 0;
    return { x: game.x + vx * lag, y: Math.max(-1.5, game.y + vy * lag) };
  }
  return {
    x: game.x + game.speed * lag,
    y: game.grounded ? game.y : Math.max(-1.5, game.y + game.vy * lag),
  };
}
