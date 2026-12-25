import { state } from '../../core/state.js';
import { bunSprites, burntSprites, drawBun, goldenSprites } from '../../canvas/sprites.js';
import { clamp } from '../../core/utils.js';
import { ASH_COLORS, BUN_ASPECT, GOLD_COLORS, INK } from '../../core/config.js';
import { addPopup, burstCrumbs } from '../../canvas/particles.js';
import { sound } from '../../core/sound.js';
import { setLives, updateCombo } from '../session.js';
import { ctx, livesEl } from '../../core/dom.js';
import { queueInput } from '../run.js';
import { hitsBun } from '../sim/fang.js';
import { drawTable, stage } from '../stage.js';
import { drawScenery } from '../scenery.js';

const KEYS = { ArrowLeft: 0, ArrowRight: 1, a: 2, d: 3 };

let game = null,
  drag = null;

const input = (code, ...args) => queueInput(state.game, code, ...args);

const swattable = (x, y, scale) =>
  game.buns.some(bun => bun.kind === 1 && bun.st === 0 && hitsBun(bun, x, y, scale));

function drawSmoke(bun) {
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

function drawSparkles(bun) {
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

function drawPlate() {
  const plate = game.plate,
    w = plate.w,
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

function drawGlow() {
  const glow = ctx.createRadialGradient(
    stage.width / 2,
    stage.height / 2,
    Math.min(stage.width, stage.height) * 0.3,
    stage.width / 2,
    stage.height / 2,
    Math.max(stage.width, stage.height) * 0.75,
  );
  glow.addColorStop(0, 'rgba(255,196,40,0)');
  glow.addColorStop(1, `rgba(255,196,40,${(Math.min(1, game.slow) * 0.35).toFixed(3)})`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, stage.width, stage.height);
}

export const catchGame = {
  start(sim) {
    game = sim;
    drag = null;
    if (Math.round(stage.width) !== sim.w || Math.round(stage.height) !== sim.h) this.resize();
  },
  stop() {
    game = null;
    drag = null;
  },
  resize() {
    if (game && !stage.framed) input('r', Math.round(stage.width), Math.round(stage.height));
  },
  effect(name, a, b, c) {
    if (name === 'lives') {
      setLives(a);
      updateCombo();
      sound.av();
      livesEl.classList.remove('hit');
      void livesEl.offsetWidth;
      livesEl.classList.add('hit');
    } else if (name === 'burnt') {
      burstCrumbs(a, b, 16, ASH_COLORS, 1.1);
      addPopup(a, b - 40, 'Av!');
    } else if (name === 'catch') {
      if (a.kind === 2) {
        burstCrumbs(a.x, b, 24, GOLD_COLORS, 1.3);
        addPopup(a.x, b - 30, `+${c}`, '#C98A00');
        sound.gold();
      } else {
        addPopup(a.x, b - 30, `+${c}`);
        sound.plop();
      }
      updateCombo();
    } else if (name === 'combo') {
      addPopup(stage.width / 2, stage.height * 0.3, 'Combo ×2!');
      sound.combo();
    } else if (name === 'drop') addPopup(clamp(a, 40, stage.width - 40), stage.height - 40, 'Øv!');
    else if (name === 'swat') {
      burstCrumbs(a.x, a.y, 12, ASH_COLORS, 1.2);
      sound.swat();
    }
  },
  key(key, down) {
    if (key in KEYS) input('k', KEYS[key], down ? 1 : 0);
  },
  down(e) {
    if (!game) return;
    const x = Math.round(e.clientX),
      y = Math.round(e.clientY),
      scale = e.pointerType === 'mouse' ? 115 : 150;
    if (swattable(x, y, scale / 100)) input('s', x, y, scale);
    else if (e.pointerType !== 'mouse') drag = { id: e.pointerId, x };
  },
  move(e) {
    if (!game) return;
    const x = Math.round(e.clientX);
    if (e.pointerType === 'mouse') input('x', x);
    else if (drag && drag.id === e.pointerId) {
      input('d', x - drag.x);
      drag.x = x;
    }
  },
  up(e) {
    if (drag && drag.id === e.pointerId) drag = null;
  },
  hover: point => !!game && swattable(point.clientX, point.clientY, 1.15),
  draw() {
    if (!game) return;
    drawScenery('bakery');
    if (game.slow > 0) drawGlow();
    drawTable(game.plate.y + 16);
    drawPlate();
    for (const bun of game.buns) {
      bun.s ||= [bunSprites, burntSprites, goldenSprites][bun.kind][bun.si];
      const life = bun.st === 1 ? 1 - bun.t / 0.3 : 1;
      drawBun(bun, life, bun.kind === 1 && bun.st === 1 ? life : 1);
      if (bun.kind === 1 && bun.st !== 1) drawSmoke(bun);
      if (bun.kind === 2 && bun.st === 0) drawSparkles(bun);
    }
  },
};
