import { state } from '../../front/state.js';
import { bunSprites, burntSprites, drawBun, goldenSprites } from '../../canvas/sprites.js';
import { ASH_COLORS, BUN_ASPECT, GOLD_COLORS, INK } from '../../front/config.js';
import { addPopup, burstCrumbs } from '../../canvas/particles.js';
import { sound } from '../../core/sound.js';
import { ctx } from '../../front/dom.js';
import { clamp } from '../../core/numbers.js';
import { queueInput } from '../run.js';
import { BURNT, CAUGHT, FALLING, GOLDEN, hitsBun } from '../sim/fang.js';
import { setLives, shakeLives, updateCombo } from '../hud.js';
import { drawPlate, drawStar } from '../marks.js';
import { drawTable, stage } from '../stage.js';
import { drawScenery } from '../scenery.js';

const KEYS = { ArrowLeft: 0, ArrowRight: 1, a: 2, d: 3 };
const SPRITES = [bunSprites, burntSprites, goldenSprites];

let game = null;
let drag = null;

const swattable = (x, y, scale) =>
  game.buns.some(bun => bun.kind === BURNT && bun.st === FALLING && hitsBun(bun, x, y, scale));

function drawSmoke(bun) {
  ctx.save();
  ctx.strokeStyle = 'rgba(107,90,76,.55)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const startX = bun.x + side * bun.w * 0.14;
    const startY = bun.y - bun.w * BUN_ASPECT * 0.42;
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
  for (let i = 0; i < 3; i++) {
    const angle = state.now * 0.003 + i * 2.1;
    drawStar(
      bun.x + Math.cos(angle) * bun.w * 0.62,
      bun.y + Math.sin(angle) * bun.w * 0.42,
      5 + Math.sin(state.now * 0.01 + i) * 2,
    );
  }
  ctx.restore();
}

function drawGlow() {
  const { width, height } = stage;
  const [x, y] = [width / 2, height / 2];
  const inner = Math.min(width, height) * 0.3;
  const outer = Math.max(width, height) * 0.75;
  const glow = ctx.createRadialGradient(x, y, inner, x, y, outer);
  glow.addColorStop(0, 'rgba(255,196,40,0)');
  glow.addColorStop(1, `rgba(255,196,40,${(Math.min(1, game.slow) * 0.35).toFixed(3)})`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawFallingBun(bun) {
  bun.s ||= SPRITES[bun.kind][bun.si];
  const caught = bun.st === CAUGHT;
  const life = caught ? 1 - bun.t / 0.3 : 1;
  drawBun(bun, life, bun.kind === BURNT ? life : 1);
  if (bun.kind === BURNT && !caught) drawSmoke(bun);
  if (bun.kind === GOLDEN && bun.st === FALLING) drawSparkles(bun);
}

const effects = {
  lives(count) {
    setLives(count);
    updateCombo();
    sound.av();
    shakeLives();
  },
  burnt(x, y) {
    burstCrumbs(x, y, 16, ASH_COLORS, 1.1);
    addPopup(x, y - 40, 'Av!');
  },
  catch(bun, y, points) {
    const golden = bun.kind === GOLDEN;
    if (golden) burstCrumbs(bun.x, y, 24, GOLD_COLORS, 1.3);
    addPopup(bun.x, y - 30, `+${points}`, golden ? '#C98A00' : undefined);
    if (golden) sound.gold();
    else sound.plop();
    updateCombo();
  },
  combo() {
    addPopup(stage.width / 2, stage.height * 0.3, 'Combo ×2!');
    sound.combo();
  },
  drop: x => addPopup(clamp(x, 40, stage.width - 40), stage.height - 40, 'Øv!'),
  swat(bun) {
    burstCrumbs(bun.x, bun.y, 12, ASH_COLORS, 1.2);
    sound.swat();
  },
};

export const gameView = {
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
    if (game && !stage.framed) queueInput('r', Math.round(stage.width), Math.round(stage.height));
  },
  effect(name, ...details) {
    effects[name]?.(...details);
  },
  key(key, down) {
    if (key in KEYS) queueInput('k', KEYS[key], down ? 1 : 0);
  },
  down(e) {
    if (!game) return;
    const x = Math.round(e.clientX);
    const y = Math.round(e.clientY);
    const scale = e.pointerType === 'mouse' ? 115 : 150;
    if (swattable(x, y, scale / 100)) queueInput('s', x, y, scale);
    else if (e.pointerType !== 'mouse') drag = { id: e.pointerId, x };
  },
  move(e) {
    if (!game) return;
    const x = Math.round(e.clientX);
    if (e.pointerType === 'mouse') queueInput('x', x);
    else if (drag && drag.id === e.pointerId) {
      queueInput('d', x - drag.x);
      drag.x = x;
    }
  },
  up(e) {
    if (drag && drag.id === e.pointerId) drag = null;
  },
  hover: point => !!game && swattable(point.clientX, point.clientY, 1.15),
  draw() {
    if (!game) return;
    const { plate } = game;
    drawScenery('bakery');
    if (game.slow > 0) drawGlow();
    drawTable(plate.y + 16);
    const shake = Math.sin(state.now * 0.06) * 6 * plate.shake;
    drawPlate(plate.x + shake, plate.y, plate.w, plate.bump, 2.4);
    game.buns.forEach(drawFallingBun);
  },
};
