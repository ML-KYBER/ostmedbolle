import { disco, plate, state } from './state.js';
import { ctx, lightsCanvas, playButton, rainCanvas, root } from './dom.js';
import { clamp } from './utils.js';
import {
  bakeSprite,
  bunSprites,
  burntSprites,
  drawBun,
  goldenSprites,
  loadImage,
} from './sprites.js';
import { ambientBuns, fillAmbientBuns, respawnAmbientBun } from './ambient-buns.js';
import { fitDiscoBalls, updateDisco } from './disco.js';
import { reducedMotion } from './config.js';
import { drawPlate, drawSmoke, drawSparkles, updateCatchGame } from './catch-game.js';
import { crumbs, popups } from './particles.js';
import { drawBall, drawFloor } from './disco-scene.js';

let lastTime = 0,
  ambientAlpha = 1;

export function resize() {
  state.width = innerWidth;
  state.height = innerHeight;
  state.pixelRatio = Math.min(2, devicePixelRatio || 1);
  rainCanvas.width = Math.round(state.width * state.pixelRatio);
  rainCanvas.height = Math.round(state.height * state.pixelRatio);
  plate.w = clamp(state.width * 0.3, 118, 170);
  plate.y = state.height - Math.max(70, state.height * 0.11);
  plate.x = clamp(plate.x || state.width / 2, plate.w / 2, state.width - plate.w / 2);
  if (bunSprites.length) fillAmbientBuns();
  lightsCanvas.width = state.width;
  lightsCanvas.height = state.height;
  if (disco.on) fitDiscoBalls();
  if (state.gameModule && state.gameModule.resize) state.gameModule.resize();
}

function frame(t) {
  state.now = t;
  const dt = Math.min(0.05, (t - lastTime) / 1000 || 0);
  lastTime = t;
  if (state.introFullscreen || root.classList.contains('kort')) {
    requestAnimationFrame(frame);
    return;
  }
  ambientAlpha += ((state.mode === 'idle' ? 1 : 0) - ambientAlpha) * Math.min(1, dt * 6);
  for (const bun of ambientBuns) {
    bun.pop = Math.max(0, bun.pop - dt * 5);
    if (bun.die) {
      bun.die += dt;
      if (bun.die > 0.25) respawnAmbientBun(bun, true);
      continue;
    }
    bun.y += bun.vy * dt;
    bun.r += bun.vr * dt;
    if (!reducedMotion) bun.x += Math.sin((t / 1000) * 0.6 + bun.ph) * 8 * dt;
    if (bun.y - bun.w > state.height) respawnAmbientBun(bun, true);
  }
  if (disco.on) updateDisco(t);
  if (state.game && !state.gameModule && !state.paused) updateCatchGame(dt);
  if (state.gameModule && !state.paused) state.gameModule.update(dt);
  for (const crumb of crumbs) {
    crumb.t += dt;
    crumb.vy += 900 * dt;
    crumb.x += crumb.vx * dt;
    crumb.y += crumb.vy * dt;
    crumb.r += crumb.vr * dt;
  }
  for (let i = crumbs.length - 1; i >= 0; i--) if (crumbs[i].t > crumbs[i].l) crumbs.splice(i, 1);
  for (const popup of popups) popup.t += dt;
  for (let i = popups.length - 1; i >= 0; i--) if (popups[i].t > 0.8) popups.splice(i, 1);

  ctx.setTransform(state.pixelRatio, 0, 0, state.pixelRatio, 0, 0);
  ctx.clearRect(0, 0, state.width, state.height);
  if (disco.on && disco.env > 0.002) {
    drawFloor();
    for (const [x, y, radius] of disco.balls) drawBall(x, y, radius);
  }
  const danceAmount = disco.on && !reducedMotion ? disco.env : 0;
  if (ambientAlpha > 0.01)
    for (const bun of ambientBuns) {
      const life = bun.die ? 1 - bun.die / 0.25 : 1,
        swing = danceAmount * Math.sin(Math.PI * disco.beat) * bun.f;
      drawBun(
        bun,
        (1 - 0.1 * bun.pop) * (0.6 + 0.4 * life),
        ambientAlpha * life,
        -Math.abs(swing) * bun.w * 0.15,
        swing * 0.35,
      );
    }
  if (state.game && !state.gameModule) {
    if (state.game.slow > 0) {
      const glow = ctx.createRadialGradient(
        state.width / 2,
        state.height / 2,
        Math.min(state.width, state.height) * 0.3,
        state.width / 2,
        state.height / 2,
        Math.max(state.width, state.height) * 0.75,
      );
      glow.addColorStop(0, 'rgba(255,196,40,0)');
      glow.addColorStop(1, `rgba(255,196,40,${(Math.min(1, state.game.slow) * 0.35).toFixed(3)})`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, state.width, state.height);
    }
    drawPlate();
    for (const bun of state.game.buns) {
      const life = bun.st === 1 ? 1 - bun.t / 0.3 : 1;
      drawBun(bun, life, bun.kind === 1 && bun.st === 1 ? life : 1);
      if (bun.kind === 1 && bun.st !== 1) drawSmoke(bun);
      if (bun.kind === 2 && bun.st === 0) drawSparkles(bun);
    }
  }
  if (state.gameModule && state.gameModule.draw) state.gameModule.draw();
  for (const crumb of crumbs) {
    ctx.save();
    ctx.globalAlpha = 1 - crumb.t / crumb.l;
    ctx.translate(crumb.x, crumb.y);
    ctx.rotate(crumb.r);
    ctx.fillStyle = crumb.c;
    ctx.fillRect(-crumb.s / 2, -crumb.s / 2, crumb.s, crumb.s * 0.8);
    ctx.restore();
  }
  ctx.font = `400 ${state.width < 600 ? 30 : 36}px "Caveat Brush", cursive`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  for (const popup of popups) {
    const y = popup.y - popup.t * 50;
    ctx.globalAlpha = 1 - popup.t / 0.8;
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#F9F3E8';
    ctx.strokeText(popup.txt, popup.x, y);
    ctx.fillStyle = popup.col;
    ctx.fillText(popup.txt, popup.x, y);
  }
  ctx.globalAlpha = 1;
  requestAnimationFrame(frame);
}

export function startFrameLoop() {
  Promise.all([1, 2, 3, 4, 5, 6].map(i => loadImage(`assets/bun-${i}.svg`)))
    .then(images => {
      for (const img of images) {
        bunSprites.push(bakeSprite(img));
        burntSprites.push(bakeSprite(img, 'rgba(40,20,8,.62)'));
        goldenSprites.push(bakeSprite(img, 'rgba(255,200,30,.5)'));
      }
      resize();
      if (document.fonts) document.fonts.load('36px "Caveat Brush"');
      requestAnimationFrame(t => {
        lastTime = t;
        frame(t);
      });
    })
    .catch(() => {
      playButton.hidden = true;
    });
  resize();
}
