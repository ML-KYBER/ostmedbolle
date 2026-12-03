import { heldKeys, plate, state } from './state.js';
import { bunSprites, burntSprites, goldenSprites } from './sprites.js';
import { clamp, randomBetween } from './utils.js';
import { ASH_COLORS, BUN_ASPECT, GOLD_COLORS, INK } from './config.js';
import { addPopup, burstCrumbs } from './particles.js';
import { sound } from './sound.js';
import { loseLife, updateCombo } from './game-session.js';
import { ctx, scoreEl } from './dom.js';

function spawnBun() {
  const t = state.game.t,
    w = state.width < 600 ? 66 : 84;
  const burntChance = t < 5 ? 0 : Math.min(0.3, 0.1 + t * 0.004);
  const goldChance =
    t < 8 || state.game.buns.some(bun => bun.kind === 2 && bun.st === 0) ? 0 : 0.045;
  const roll = Math.random(),
    kind = roll < goldChance ? 2 : roll < goldChance + burntChance ? 1 : 0;
  const spriteIndex = (Math.random() * bunSprites.length) | 0;
  state.game.buns.push({
    s: [bunSprites, burntSprites, goldenSprites][kind][spriteIndex],
    kind,
    w,
    st: 0,
    t: 0,
    x: randomBetween(w * 0.6, state.width - w * 0.6),
    y: -w,
    vy: (200 + Math.min(t * 8, 340)) * (state.height / 800) * randomBetween(0.9, 1.15),
    vx: randomBetween(-30, 30),
    r: randomBetween(-0.4, 0.4),
    vr: randomBetween(-1.2, 1.2),
    f: Math.random() < 0.5 ? -1 : 1,
  });
  state.game.next = Math.max(0.36, 1.05 - t * 0.011) * randomBetween(0.8, 1.2);
}

export function swatBun(bun, pointerX) {
  bun.st = 2;
  bun.vx = (bun.x < pointerX ? -1 : 1) * randomBetween(500, 700);
  bun.vy = -randomBetween(350, 500);
  bun.vr = randomBetween(-14, 14);
  burstCrumbs(bun.x, bun.y, 12, ASH_COLORS, 1.2);
  sound.swat();
}

function catchBun(bun, plateTop) {
  bun.st = 1;
  bun.t = 0;
  bun.dx = bun.x - plate.x;
  if (bun.kind === 1) {
    plate.shake = 1;
    burstCrumbs(plate.x, plateTop, 16, ASH_COLORS, 1.1);
    addPopup(plate.x, plateTop - 40, 'Av!');
    loseLife();
    return;
  }
  const multiplier = state.game.streak >= 10 ? 2 : 1,
    points = (bun.kind === 2 ? 5 : 1) * multiplier;
  state.game.streak++;
  state.game.score += points;
  scoreEl.textContent = state.game.score;
  plate.bump = 1;
  if (bun.kind === 2) {
    state.game.slow = 3;
    burstCrumbs(bun.x, plateTop, 24, GOLD_COLORS, 1.3);
    addPopup(bun.x, plateTop - 30, `+${points}`, '#C98A00');
    sound.gold();
  } else {
    addPopup(bun.x, plateTop - 30, `+${points}`);
    sound.plop();
  }
  if (state.game.streak === 10) {
    addPopup(state.width / 2, state.height * 0.3, 'Combo ×2!');
    sound.combo();
  }
  updateCombo();
}

export function updateCatchGame(dt) {
  const gameDt = dt * (state.game.slow > 0 ? 0.5 : 1);
  state.game.slow = Math.max(0, state.game.slow - dt);
  if (state.mode === 'play') {
    state.game.t += gameDt;
    state.game.next -= gameDt;
    if (state.game.next <= 0) spawnBun();
    const direction =
      (heldKeys.ArrowRight || heldKeys.d ? 1 : 0) - (heldKeys.ArrowLeft || heldKeys.a ? 1 : 0);
    plate.x += direction * Math.min(760, state.width * 1.1) * dt;
  }
  plate.x = clamp(plate.x, plate.w / 2, state.width - plate.w / 2);
  plate.bump = Math.max(0, plate.bump - dt * 5);
  plate.shake = Math.max(0, plate.shake - dt * 2.5);
  const plateTop = plate.y - plate.w * 0.1;
  for (const bun of state.game.buns) {
    if (bun.st === 0) {
      const prevBottom = bun.y + bun.w * BUN_ASPECT * 0.44;
      bun.y += bun.vy * gameDt;
      bun.x += bun.vx * gameDt;
      bun.r += bun.vr * gameDt;
      if (bun.x < bun.w / 2 || bun.x > state.width - bun.w / 2) bun.vx *= -1;
      const bottom = bun.y + bun.w * BUN_ASPECT * 0.44;
      if (
        state.mode === 'play' &&
        prevBottom < plateTop &&
        bottom >= plateTop &&
        Math.abs(bun.x - plate.x) < plate.w * 0.5 + bun.w * 0.15
      )
        catchBun(bun, plateTop);
      else if (bun.y - bun.w > state.height) {
        bun.st = 9;
        if (state.mode === 'play' && bun.kind === 0) {
          addPopup(clamp(bun.x, 40, state.width - 40), state.height - 40, 'Øv!');
          loseLife();
        }
      }
    } else if (bun.st === 1) {
      bun.t += dt;
      bun.x = plate.x + bun.dx;
      bun.y = plateTop - bun.w * BUN_ASPECT * 0.3;
      if (bun.t > 0.3) bun.st = 9;
    } else if (bun.st === 2) {
      bun.vy += 1400 * dt;
      bun.x += bun.vx * dt;
      bun.y += bun.vy * dt;
      bun.r += bun.vr * dt;
      if (bun.y - bun.w > state.height || bun.x < -bun.w || bun.x > state.width + bun.w) bun.st = 9;
    }
  }
  state.game.buns = state.game.buns.filter(bun => bun.st !== 9);
}

export function drawSmoke(bun) {
  ctx.save();
  ctx.strokeStyle = 'rgba(107,90,76,.55)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const startX = bun.x + side * bun.w * 0.14,
      startY = bun.y - bun.w * BUN_ASPECT * 0.42;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    for (let j = 1; j <= 6; j++)
      ctx.lineTo(startX + Math.sin(state.now * 0.006 + j + side) * 3, startY - j * 4);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawSparkles(bun) {
  ctx.save();
  ctx.fillStyle = '#FFE680';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  for (let sparkleIndex = 0; sparkleIndex < 3; sparkleIndex++) {
    const angle = state.now * 0.003 + sparkleIndex * 2.1,
      x = bun.x + Math.cos(angle) * bun.w * 0.62,
      y = bun.y + Math.sin(angle) * bun.w * 0.42,
      size = 5 + Math.sin(state.now * 0.01 + sparkleIndex) * 2;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const spike = i % 2 ? size * 0.35 : size,
        spikeAngle = (i * Math.PI) / 4;
      ctx.lineTo(x + Math.cos(spikeAngle) * spike, y + Math.sin(spikeAngle) * spike);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPlate() {
  const w = plate.w,
    h = w * 0.2,
    squash = 1 + plate.bump * 0.06;
  ctx.save();
  ctx.translate(plate.x + Math.sin(state.now * 0.06) * 6 * plate.shake, plate.y);
  ctx.scale(squash, 1 / squash);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = INK;
  const drawEllipse = (y, rx, ry, fill, stroke) => {
    ctx.beginPath();
    ctx.ellipse(0, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) ctx.stroke();
  };
  drawEllipse(h * 0.2, w / 2, h / 2, '#E3D6BD', true);
  drawEllipse(0, w / 2, h / 2, '#FFF9EE', true);
  drawEllipse(0, w * 0.32, h * 0.28, '#EFE5D2', false);
  ctx.restore();
}
