import { camera, screenX, screenY } from './camera.js';
import { frames, put } from './sprites.js';

const POOL = 96;
const EMBERS = 22;
const CREAM = '#F9F3E8';
const NIGHT = '#0E0B15';
const KINDS = {
  dust: { names: ['stoev-1', 'stoev-2', 'stoev-3'], life: 0.32, gravity: 0 },
  puff: { names: ['pust-1', 'pust-2', 'pust-3'], life: 0.42, gravity: -1 },
  crumb: { names: ['krumme-1', 'krumme-2', 'krumme-3'], life: 0.9, gravity: -22 },
  spark: { names: ['gnist-1', 'gnist-2'], life: 0.35, gravity: 0 },
};

const particles = Array.from({ length: POOL }, () => ({ on: false }));
const flights = [];
const words = [];
const embers = Array.from({ length: EMBERS }, (_, i) => ({
  x: (i * 0.618) % 1,
  y: (i * 0.371) % 1,
  size: 0.6 + ((i * 0.43) % 1) * 0.8,
}));

let zoneName = null;

export const effectStats = { flights: 0, zoneName: false };

export function spawn(kind, x, y, { vx = 0, vy = 0, scale = 1, spin = 0 } = {}) {
  const slot = particles.find(particle => !particle.on);
  if (!slot) return;
  Object.assign(slot, { on: true, kind: KINDS[kind], x, y, vx, vy, t: 0, scale, spin, r: 0 });
}

export function fly(fromX, fromY, toRect, done) {
  flights.push({ fromX, fromY, toRect, t: 0, life: 0.5, done });
}

export function say(text, x, y, color = CREAM, size = 0.5) {
  words.push({ text, x, y, color, size, t: 0, life: 1 });
}

export function announceZone(text) {
  zoneName = { text, t: 0, life: 2 };
}

export function clearEffects() {
  for (const particle of particles) particle.on = false;
  for (const flight of flights) flight.done();
  flights.length = 0;
  words.length = 0;
  zoneName = null;
}

const moveParticle = (particle, dt) => {
  const { kind } = particle;
  particle.t += dt;
  if (particle.t >= kind.life) {
    particle.on = false;
    return;
  }
  particle.vy += kind.gravity * dt;
  particle.x += particle.vx * dt;
  particle.y += particle.vy * dt;
  particle.r += particle.spin * dt;
};

const moveFlights = dt => {
  for (let i = flights.length - 1; i >= 0; i--) {
    flights[i].t += dt;
    if (flights[i].t >= flights[i].life) {
      flights[i].done();
      flights.splice(i, 1);
    }
  }
};

const moveEmber = (ember, dt) => {
  ember.y -= dt * 0.035 * ember.size;
  ember.x -= dt * 0.01;
  if (ember.y < 0) ember.y += 1;
  if (ember.x < 0) ember.x += 1;
};

export function updateEffects(dt) {
  for (const particle of particles) if (particle.on) moveParticle(particle, dt);
  moveFlights(dt);
  for (let i = words.length - 1; i >= 0; i--)
    if ((words[i].t += dt) > words[i].life) words.splice(i, 1);
  if (zoneName && (zoneName.t += dt) > zoneName.life) zoneName = null;
  effectStats.flights = flights.length;
  effectStats.zoneName = !!zoneName;
  for (const ember of embers) moveEmber(ember, dt);
}

export function drawEmbers(ctx, now, still) {
  const { width, height } = camera;
  const drift = (camera.x * 0.25 * camera.u) / width;
  ctx.fillStyle = '#FF8A3D';
  for (const ember of embers) {
    const x = (((ember.x - drift) % 1) + 1) % 1;
    ctx.globalAlpha = still ? 0.5 : 0.35 + 0.3 * Math.sin(now * 0.004 + ember.size * 9);
    const size = Math.max(1.5, camera.u * 0.035 * ember.size);
    ctx.fillRect(x * width, ember.y * height, size, size);
  }
  ctx.globalAlpha = 1;
}

export function drawParticles(ctx) {
  for (const particle of particles) {
    if (!particle.on) continue;
    const { names, life } = particle.kind;
    const share = particle.t / life;
    const frame = frames[names[Math.min(names.length - 1, Math.floor(share * names.length))]];
    const x = screenX(particle.x);
    const y = screenY(particle.y);
    ctx.globalAlpha = Math.min(1, (1 - share) * 2.2);
    if (!particle.spin) {
      put(ctx, frame, x, y, particle.scale);
      continue;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(particle.r);
    put(ctx, frame, 0, 0, particle.scale);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function drawStreaks(ctx, speed, now) {
  if (speed < 12) return;
  const { width, height } = camera;
  const strength = Math.min(1, (speed - 12) / 2);
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const y = ((i * 0.137 + 0.09) % 1) * height;
    const x = width - ((now * (0.9 + i * 0.07) + i * 211) % (width + 300));
    ctx.globalAlpha = 0.07 * strength;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 80 + i * 12, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawFlights(ctx) {
  for (const { fromX, fromY, toRect, t, life } of flights) {
    const share = t / life;
    const ease = 1 - (1 - share) * (1 - share);
    const x = fromX + (toRect.x - fromX) * ease;
    const arc = Math.sin(Math.PI * share) * 1.2 * camera.u;
    const y = fromY + (toRect.y - fromY) * ease - arc;
    put(ctx, frames.skive, x, y, 1 - 0.45 * share);
  }
}

function writeOutlined(ctx, text, x, y, size, color) {
  ctx.font = `400 ${size}px "Caveat Brush", cursive`;
  ctx.lineWidth = Math.max(4, size * 0.16);
  ctx.strokeStyle = NIGHT;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

const drawWord = (ctx, { text, x, y, size, color, t, life }) => {
  const share = t / life;
  const swell = share < 0.12 ? 0.7 + 2.5 * share : 1;
  const pixels = Math.max(22, Math.round(size * camera.u * swell));
  ctx.globalAlpha = Math.min(1, (1 - share) * 3);
  writeOutlined(ctx, text, x, y - share * 0.9 * camera.u, pixels, color);
};

const drawZoneName = (ctx, { text, t, life }) => {
  const { width, height, hudBottom, u } = camera;
  const share = t / life;
  const size = Math.max(34, Math.round(Math.min(width / 9, 1.05 * u)));
  const room = screenY(11.6) - hudBottom;
  const middle = room > size * 1.25 ? hudBottom + (room + size * 0.75) / 2 : height * 0.3;
  const rise = Math.min(1, share * 4);
  ctx.globalAlpha = Math.min(rise, (1 - share) * 4);
  writeOutlined(ctx, text, width / 2, middle + (1 - rise) * 0.8 * u, size, CREAM);
};

export function drawWords(ctx) {
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  for (const word of words) drawWord(ctx, word);
  if (zoneName) drawZoneName(ctx, zoneName);
  ctx.globalAlpha = 1;
}
