import { frames, put } from './flugt-sprites.js';
import { addCheese } from './cheese-bank.js';
import { camera, kick, screenX, screenY } from './flugt-camera.js';

const ZONES = ['Glødegrotten', 'Fonduefloden', 'Flagermusehulen', 'Ostekernen'],
  POOL = 96,
  EMBERS = 22,
  CREAM = '#F9F3E8',
  NIGHT = '#0E0B15',
  CHEESE = '#FFB43F',
  KINDS = {
    dust: { names: ['stoev-1', 'stoev-2', 'stoev-3'], life: 0.32, gravity: 0 },
    puff: { names: ['pust-1', 'pust-2', 'pust-3'], life: 0.42, gravity: -1 },
    crumb: { names: ['krumme-1', 'krumme-2', 'krumme-3'], life: 0.9, gravity: -22 },
    spark: { names: ['gnist-1', 'gnist-2'], life: 0.35, gravity: 0 },
  };

const particles = Array.from({ length: POOL }, () => ({ on: false })),
  flights = [],
  words = [],
  embers = Array.from({ length: EMBERS }, (_, i) => ({
    x: (i * 0.618) % 1,
    y: (i * 0.371) % 1,
    s: 0.6 + ((i * 0.43) % 1) * 0.8,
  }));

let zoneName = null;

export const effectStats = { flights: 0, zoneName: false };

export function spawn(kind, x, y, vx = 0, vy = 0, scale = 1, spin = 0) {
  const slot = particles.find(p => !p.on);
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
  for (const p of particles) p.on = false;
  for (const flight of flights) flight.done();
  flights.length = 0;
  words.length = 0;
  zoneName = null;
}

export function updateEffects(dt) {
  for (const p of particles) {
    if (!p.on) continue;
    p.t += dt;
    if (p.t >= p.kind.life) {
      p.on = false;
      continue;
    }
    p.vy += p.kind.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.r += p.spin * dt;
  }
  for (let i = flights.length - 1; i >= 0; i--) {
    flights[i].t += dt;
    if (flights[i].t >= flights[i].life) {
      flights[i].done();
      flights.splice(i, 1);
    }
  }
  for (let i = words.length - 1; i >= 0; i--)
    if ((words[i].t += dt) > words[i].life) words.splice(i, 1);
  if (zoneName && (zoneName.t += dt) > zoneName.life) zoneName = null;
  effectStats.flights = flights.length;
  effectStats.zoneName = !!zoneName;
  for (const ember of embers) {
    ember.y -= dt * 0.035 * ember.s;
    ember.x -= dt * 0.01;
    if (ember.y < 0) ember.y += 1;
    if (ember.x < 0) ember.x += 1;
  }
}

export function drawEmbers(ctx, now, still) {
  const { width, height } = camera,
    drift = (camera.x * 0.25 * camera.u) / width;
  ctx.fillStyle = '#FF8A3D';
  for (const ember of embers) {
    const x = (((ember.x - drift) % 1) + 1) % 1,
      flicker = still ? 0.5 : 0.35 + 0.3 * Math.sin(now * 0.004 + ember.s * 9);
    ctx.globalAlpha = flicker;
    const size = Math.max(1.5, camera.u * 0.035 * ember.s);
    ctx.fillRect(x * width, ember.y * height, size, size);
  }
  ctx.globalAlpha = 1;
}

export function drawParticles(ctx) {
  const u = camera.u;
  for (const p of particles) {
    if (!p.on) continue;
    const k = p.t / p.kind.life,
      names = p.kind.names,
      frame = frames[names[Math.min(names.length - 1, Math.floor(k * names.length))]];
    ctx.globalAlpha = Math.min(1, (1 - k) * 2.2);
    if (p.spin) {
      ctx.save();
      ctx.translate(screenX(p.x), screenY(p.y));
      ctx.rotate(p.r);
      put(ctx, frame, 0, 0, u, p.scale);
      ctx.restore();
    } else put(ctx, frame, screenX(p.x), screenY(p.y), u, p.scale);
  }
  ctx.globalAlpha = 1;
}

export function drawStreaks(ctx, speed, now) {
  if (speed < 12) return;
  const { width, height } = camera,
    strength = Math.min(1, (speed - 12) / 2);
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const y = ((i * 0.137 + 0.09) % 1) * height,
      x = width - ((now * (0.9 + i * 0.07) + i * 211) % (width + 300));
    ctx.globalAlpha = 0.07 * strength;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 80 + i * 12, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawFlights(ctx) {
  const frame = frames.skive,
    u = camera.u;
  for (const flight of flights) {
    const k = flight.t / flight.life,
      ease = 1 - (1 - k) * (1 - k),
      tx = flight.toRect.x,
      ty = flight.toRect.y,
      x = flight.fromX + (tx - flight.fromX) * ease,
      y = flight.fromY + (ty - flight.fromY) * ease - Math.sin(Math.PI * k) * 1.2 * u;
    put(ctx, frame, x, y, u, 1 - 0.45 * k);
  }
}

function outlined(ctx, text, x, y, size, color, alpha) {
  ctx.globalAlpha = alpha;
  ctx.font = `400 ${size}px "Caveat Brush", cursive`;
  ctx.lineWidth = Math.max(4, size * 0.16);
  ctx.strokeStyle = NIGHT;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function drawWords(ctx) {
  const u = camera.u;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  for (const word of words) {
    const k = word.t / word.life,
      size = Math.max(22, Math.round(word.size * u * (k < 0.12 ? 0.7 + 2.5 * k : 1)));
    outlined(
      ctx,
      word.text,
      word.x,
      word.y - k * 0.9 * u,
      size,
      word.color,
      Math.min(1, (1 - k) * 3),
    );
  }
  if (zoneName) {
    const k = zoneName.t / zoneName.life,
      size = Math.max(34, Math.round(Math.min(camera.width / 9, 1.05 * u))),
      room = screenY(11.6) - camera.hudBottom,
      high = room > size * 1.25 ? camera.hudBottom + (room + size * 0.75) / 2 : camera.height * 0.3,
      rise = Math.min(1, k * 4),
      alpha = Math.min(rise, (1 - k) * 4);
    outlined(ctx, zoneName.text, camera.width / 2, high + (1 - rise) * 0.8 * u, size, CREAM, alpha);
  }
  ctx.globalAlpha = 1;
}

const random = (min, max) => min + Math.random() * (max - min);

export function react(name, [a, b, c], scene) {
  const { game, hud, pose, geysers, snd, still } = scene;
  const u = camera.u;
  if (name === 'jump') {
    scene.squashFrom('stretch', 1);
    snd.hop();
    if (!still) spawn('dust', game.x - 0.15, 0, -1.2, 0, 0.8);
    if (hud.hinting === 'jump') hud.hint('');
  } else if (name === 'land') {
    scene.squashFrom('squash', Math.max(0.25, a));
    spawn('dust', game.x - 0.1, 0, -1.6, 0, 0.7 + a * 0.5);
    if (!still && a > 0.45) spawn('dust', game.x + 0.25, 0, 1, 0, 0.6);
    if (a > 0.7 && !still) kick(5);
    snd.tone('sine', 150, 70, 0.09, 0.08 + a * 0.22);
  } else if (name === 'puff') {
    pose.flame = 0.14;
    spawn('puff', game.x - 0.32, game.y + 0.3, -2.6, -1.4, 0.9);
    snd.puff();
    if (hud.hinting === 'fly') hud.hint('');
  } else if (name === 'geyser') {
    const lake = game.lakes.find(l => game.x >= l.x0 - 0.1 && game.x <= l.x1) || { x0: game.x };
    geysers.push({ x: lake.x0 + 0.6, t: 0, life: 0.8, tall: 1 });
    snd.whoosh();
    if (scene.firstLake) {
      scene.firstLake = false;
      hud.hint('fly');
    }
  } else if (name === 'shore') {
    snd.sputter();
    spawn('puff', game.x - 0.3, game.y + 0.3, -1.5, -0.6, 0.6);
  } else if (name === 'slice') {
    addCheese(1, 'flugt');
    const from = { x: screenX(a) + camera.shakeX, y: screenY(b) + camera.shakeY };
    fly(from.x, from.y, hud.target, () => hud.add(1));
    spawn('spark', a, b, 0, 0, 1.2);
    snd.pling(c);
  } else if (name === 'near') {
    addCheese(1, 'flugt');
    const at = { x: screenX(game.x), y: screenY(game.y + 0.5) };
    say('Tæt på!', at.x, at.y - 1.3 * u, '#F9F3E8', 0.5);
    say('+1', at.x + 0.9 * u, at.y - 0.5 * u, CHEESE, 0.45);
    hud.add(1);
    snd.tone('triangle', 1320, 1760, 0.1, 0.12);
  } else if (name === 'zone') {
    addCheese(5, 'flugt');
    announceZone(ZONES[a] || '');
    const at = { x: screenX(game.x), y: screenY(game.y + 0.5) };
    say('+5', at.x + 0.6 * u, at.y - 1.1 * u, CHEESE, 0.6);
    hud.add(5);
    snd.gong();
  } else if (name === 'crash') {
    scene.crashX = game.x;
    snd.crash();
    if (!still) {
      kick(14);
      if (navigator.vibrate) navigator.vibrate(30);
    }
    for (let i = 0; i < (still ? 4 : 12); i++)
      spawn('crumb', game.x, game.y + 0.6, random(-3, 4), random(2, 7), 1, random(-9, 9));
    if (hud.hinting) hud.hint('');
  }
}
