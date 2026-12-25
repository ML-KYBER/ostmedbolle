import { batAt, lanternAt } from '../games/sim/flugt.js';
import { ATLAS } from './atlas.js';
import { camera, reachAlpha, screenX, screenY } from './camera.js';
import { drawWarmGlow } from './light.js';
import { frames, put } from './sprites.js';

const CREAM = '#F9F3E8';
const NIGHT = '#0E0B15';
const CHAIN = '#A898D0';
const SURFACE = -0.3;
const FREEZE = 22;
const SQUASH_TIME = 0.12;
const WINGBEAT = ['flagermus-1', 'flagermus-2', 'flagermus-3', 'flagermus-2'];

export const actorStats = { far: -99 };

export function itemAlpha(item, left, right) {
  const alpha = reachAlpha(left, right);
  if (alpha > 0) actorStats.far = Math.max(actorStats.far, left - camera.x);
  return alpha;
}

const rockFrame = item => {
  if (item.h > 1) return frames['sten-hoej'];
  return frames[item.w > 1 ? 'sten-bred' : 'sten-lille'];
};

function drawRock(ctx, item) {
  const frame = rockFrame(item);
  const centre = item.x + item.w / 2;
  const alpha = itemAlpha(item, centre - frame.axU, centre + frame.axU);
  if (!alpha) return;
  ctx.globalAlpha = alpha;
  const across = item.w / (frame === frames['sten-bred'] ? 1.5 : 0.7);
  put(ctx, frame, screenX(centre), screenY(0), Math.max(1, across), 1);
}

function drawBat(ctx, item, tick, now) {
  const at = batAt(item, tick);
  const alpha = itemAlpha(item, at.x - 0.55, at.x + 0.55);
  if (!alpha) return;
  ctx.globalAlpha = alpha;
  put(ctx, frames[WINGBEAT[Math.floor(now / 70) % 4]], screenX(at.x), screenY(at.y));
}

function drawLantern(ctx, item, tick) {
  const { u } = camera;
  const at = lanternAt(item, tick);
  const left = Math.min(item.x, at.x) - 0.45;
  const alpha = itemAlpha(item, left, Math.max(item.x, at.x) + 0.45);
  if (!alpha) return;
  ctx.globalAlpha = alpha;
  const reach = (item.len - 0.47) * u;
  drawWarmGlow(ctx, screenX(at.x), screenY(at.y), 2.6 * u);
  ctx.save();
  ctx.translate(screenX(item.x), screenY(item.top));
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
  put(ctx, frames.lanterne, 0, reach);
  ctx.restore();
}

function drawSlice(ctx, item, tick, now) {
  if (item.taken) return;
  const alpha = itemAlpha(item, item.x - 0.35, item.x + 0.35);
  if (!alpha) return;
  ctx.globalAlpha = alpha * (item.missed ? 0.75 : 1);
  const bob = Math.sin(now * 0.005 + item.id) * 0.06;
  put(ctx, frames.skive, screenX(item.x), screenY(item.y + bob));
}

const DRAWN = { rock: drawRock, bat: drawBat, lantern: drawLantern, slice: drawSlice };

export function drawItems(ctx, game, tick, now) {
  if (!game) return;
  for (const item of game.items) DRAWN[item.k]?.(ctx, item, tick, now);
  ctx.globalAlpha = 1;
}

export function drawFlag(ctx, name, x, label, small) {
  const frame = frames[name];
  const alpha = reachAlpha(x - 0.3, x + 0.7);
  if (!alpha) return;
  const { u } = camera;
  const foot = screenX(x);
  const ground = screenY(0);
  ctx.globalAlpha = alpha;
  put(ctx, frame, foot, ground);
  ctx.font = `400 ${Math.max(15, Math.round((small ? 0.3 : 0.34) * u))}px "Caveat Brush", cursive`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = NIGHT;
  ctx.fillStyle = CREAM;
  const middle = foot + 0.25 * u;
  const line = ground - (frame.ayU + 0.12) * u;
  ctx.strokeText(label, middle, line);
  ctx.fillText(label, middle, line);
  ctx.globalAlpha = 1;
}

const stride = view => ({ name: `loeb-${1 + (Math.floor(view.phase) % 6)}`, tilt: 0 });

const fallPose = (view, { tick, crash, fall }, dt) => {
  if (tick - crash.tick <= FREEZE) return { name: 'stoed', tilt: 0 };
  view.roll += dt * (fall.sink ? 1.5 : 7 * Math.max(0.15, fall.vx / 5));
  return { name: 'fald', tilt: view.roll };
};

const airPose = (view, speed) => {
  if (speed > 1) view.air = 'hop-op';
  else if (speed < -1) view.air = 'hop-ned';
  return { name: view.air, tilt: 0 };
};

export function runnerPose(view, game, dt) {
  if (!game) {
    view.phase += (dt * 7) / 0.3;
    return stride(view);
  }
  if (game.over) return fallPose(view, game, dt);
  if (game.mode === 'fly')
    return {
      name: view.flame > 0 ? 'flyv-2' : 'flyv-1',
      tilt: Math.max(-0.35, Math.min(0.35, -game.vy * 0.03)),
    };
  if (!game.grounded) return airPose(view, game.vy);
  view.phase += (dt * game.speed) / (0.3 + (game.speed - 7) * 0.035);
  return stride(view);
}

function drawHat(ctx, hat, pose, squash) {
  const mount = ATLAS.mounts[pose];
  const drawing = frames[`hat-${hat}`];
  if (!mount || !drawing) return;
  const { axU, ayU } = frames[pose];
  const scale = camera.u / ATLAS.unit;
  ctx.translate(
    (mount.x - axU * ATLAS.unit) * scale * squash.x,
    (mount.y - ayU * ATLAS.unit) * scale * squash.y,
  );
  ctx.rotate((mount.r * Math.PI) / 180);
  put(ctx, drawing, 0, 0, squash.x, squash.y);
}

export function drawRunner(ctx, pose, at, squash, sinking, hat) {
  const { u } = camera;
  const x = screenX(at.x);
  const y = screenY(at.y);
  ctx.save();
  if (sinking) {
    ctx.beginPath();
    ctx.rect(x - 2 * u, y - 3 * u, 4 * u, screenY(SURFACE) - y + 3 * u + 0.04 * u);
    ctx.clip();
  }
  ctx.translate(x, y);
  if (pose.tilt) {
    ctx.translate(0, -0.55 * u);
    ctx.rotate(pose.tilt);
    ctx.translate(0, 0.55 * u);
  }
  put(ctx, frames[pose.name], 0, 0, squash.x, squash.y);
  if (hat) drawHat(ctx, hat, pose.name, squash);
  ctx.restore();
}

export function squashScale(squash, still) {
  const share = Math.min(1, squash.t / SQUASH_TIME);
  const left = squash.amount * (1 - share) * (1 - share);
  if (!left || still) return { x: 1, y: 1 };
  return squash.kind === 'stretch'
    ? { x: 1 - 0.14 * left, y: 1 + 0.2 * left }
    : { x: 1 + 0.24 * left, y: 1 - 0.24 * left };
}

const fallenAt = ({ x, y, vy, tick, crash, fall }, lag) => {
  const moving = tick - crash.tick > FREEZE;
  const across = moving ? fall.vx * (fall.sink ? 0.2 : 1) : 0;
  const down = moving && !fall.sink && y > 0 ? vy : 0;
  return { x: x + across * lag, y: Math.max(-1.5, y + down * lag) };
};

export function runnerAt(game, lag) {
  if (!game) return { x: 0, y: 0 };
  if (game.over) return fallenAt(game, lag);
  return {
    x: game.x + game.speed * lag,
    y: game.grounded ? game.y : Math.max(-1.5, game.y + game.vy * lag),
  };
}
