import { state } from '../core/state.js';
import { hintEl, root } from '../core/dom.js';
import { ASSET_VERSION } from '../core/config.js';
import { scoreApi } from '../scores/leaderboard.js';
import { storage } from '../core/utils.js';
import { wornHat } from '../kiosk/hats.js';
import { STEP } from '../games/sim/core.js';
import { baked, bakeSheets } from './sprites.js';
import {
  aheadOnScreen,
  aim,
  camera,
  fitCamera,
  flicker,
  screenX,
  screenY,
  settleShake,
  shakeAt,
} from './camera.js';
import {
  bakeLight,
  drawBack,
  drawDark,
  drawFront,
  drawGeysers,
  drawGround,
  drawRoof,
  drawStones,
  forgetProps,
  lightPixels,
  sceneStats,
} from './scene.js';
import {
  actorStats,
  drawFlag,
  drawItems,
  drawRunner,
  itemAlpha,
  runnerAt,
  runnerPose,
  squashScale,
} from './actors.js';
import {
  clearEffects,
  drawEmbers,
  drawFlights,
  drawParticles,
  drawStreaks,
  drawWords,
  effectStats,
  react,
  say,
  updateEffects,
} from './effects.js';
import { createHud } from './hud.js';
import { drawPolice, drawPoliceLight } from './police.js';

const JUMP_KEYS = [' ', 'ArrowUp', 'w'],
  DIVE_KEYS = ['ArrowDown', 's'],
  SWIPE = 26,
  ARRIVE_TIME = 600,
  LEAVE_TIME = 1200,
  BLACK = '#07060B';

export function createFlugtView(kit, sim) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `assets/css/flugt.css?v=${ASSET_VERSION}`;
  document.head.append(link);

  const still = kit.still,
    hud = createHud(),
    pointers = new Set(),
    keys = new Set(),
    swipes = new Map(),
    geysers = [],
    pose = { phase: 0, roll: 0, air: 'hop-op', flame: 0 },
    squash = { kind: '', amount: 0, t: 1 },
    stats = { far: -99, drawn: 0, ahead: 0, shake: 0, pixels: 0, ready: false, frames: 0 },
    scene = {
      game: null,
      hud,
      pose,
      geysers,
      snd: kit.snd,
      still,
      crashX: 0,
      firstLake: true,
      squashFrom: (kind, amount) => Object.assign(squash, { kind, amount, t: 0 }),
    };
  let game = null,
    best = 0,
    day = null,
    recordShown = false,
    lastDraw = 0,
    clock = 0,
    arriveAt = -1,
    leaveAt = -1,
    leaveFrom = null,
    diver = null,
    hat = wornHat(),
    lightKey = '';

  const fit = () => {
    fitCamera(kit.W, kit.H);
    if (game) aim(game.speed);
    lightKey = '';
    camera.hudBottom = hud.measure() || camera.hudBottom;
    return bakeSheets(camera.u * Math.min(2, state.pixelRatio || 1)).then(() => {
      stats.ready = true;
    });
  };

  const relight = () => {
    const key = `${game ? game.zone : 0}|${Math.round(camera.ox / 4)}`;
    if (key === lightKey) return;
    lightKey = key;
    bakeLight(game ? game.zone : 0);
  };

  const ready = fit().catch(() => {});

  const press = () => leaveAt < 0 && kit.input('d');
  const release = () => {
    if (!pointers.size && !keys.size) kit.input('e');
  };

  addEventListener(
    'keydown',
    e => {
      if (e.repeat && state.mode === 'over' && root.classList.contains('flugt')) e.preventDefault();
    },
    true,
  );

  document.addEventListener('spil:start', e => {
    const mine = e.detail && e.detail.id === 'flugt';
    hud.show(mine);
    if (!mine) return;
    hud.reset();
    hintEl.classList.remove('flugt-vaek');
  });

  const effect = (name, ...args) => {
    if (game && leaveAt < 0) react(name, args, scene);
  };

  const update = dt => {
    if (!game) return;
    updateEffects(dt);
    settleShake(dt, still);
    pose.flame = Math.max(0, pose.flame - dt);
    squash.t += dt;
    for (let i = geysers.length - 1; i >= 0; i--)
      if ((geysers[i].t += dt) > geysers[i].life) geysers.splice(i, 1);
    if (!game.over) aim(game.speed);
    if (best > 0 && !recordShown && game.score > best) {
      recordShown = true;
      kit.snd.fanfare();
      const at = { x: screenX(game.x), y: screenY(game.y + 0.5) };
      say('Ny rekord!', at.x + 1.2 * camera.u, at.y - 1.8 * camera.u, '#F9F3E8', 0.6);
    }
  };

  const draw = () => {
    const ctx = kit.ctx,
      now = kit.now,
      dt = state.paused ? 0 : Math.min(0.05, Math.max(0, (now - lastDraw) / 1000));
    lastDraw = now;
    clock += dt * 1000;
    if (state.paused) {
      pointers.clear();
      keys.clear();
    }
    if (!baked.ready) {
      ctx.fillStyle = BLACK;
      ctx.fillRect(0, 0, camera.width || kit.W, camera.height || kit.H);
      return;
    }
    relight();
    const t0 = performance.now(),
      lag = game ? Math.min(STEP, kit.lag) : 0,
      runner = runnerAt(game, lag),
      u = camera.u;
    camera.x = leaveFrom ? leaveFrom.cam : game && game.over ? scene.crashX : runner.x;
    shakeAt(clock);
    const leaving = leaveAt >= 0 ? (now - leaveAt) / 1000 : -1,
      rise = leaving >= 0 ? 40 * leaving * leaving : 0,
      lift = leaving >= 0 ? 0.6 * Math.max(0, rise - 2) * u : 0;
    actorStats.far = -99;
    actorStats.drawn = 0;
    ctx.fillStyle = '#120E1C';
    ctx.fillRect(-20, -20, camera.width + 40, camera.height + 40);
    ctx.save();
    ctx.translate(camera.shakeX, camera.shakeY + lift);
    drawBack(ctx, game ? game.zone : 0);
    drawEmbers(ctx, clock, still);
    drawStones(ctx, game, itemAlpha);
    drawRoof(ctx);
    drawGround(ctx, game, clock, geysers);
    drawGeysers(ctx, geysers);
    if (best > 0) drawFlag(ctx, 'flag-rekord', best, 'Din rekord', false);
    if (day && Math.abs(day.s - best) > 1.5) drawFlag(ctx, 'flag-dag', day.s, day.n, true);
    const tick = game ? game.tick + lag / STEP : 0;
    drawItems(ctx, game, tick, clock, sim);
    const shown = leaveFrom ? { x: leaveFrom.x, y: leaveFrom.y + rise } : runner;
    if (leaveFrom)
      drawGeysers(ctx, [
        { x: leaveFrom.x, t: 0.3, life: 1, tall: Math.max(1, (rise + 0.6) / 3.9) },
      ]);
    drawPolice(ctx, game, runner, dt, !!leaveFrom, scene.crashX);
    const sinking = !!(game && game.over && game.fall && game.fall.sink);
    drawRunner(
      ctx,
      leaveFrom
        ? { name: 'hop-op', tilt: Math.sin(leaving * 9) * 0.2 }
        : runnerPose(pose, game, dt),
      shown.x,
      shown.y,
      squashScale(squash, still),
      sinking && !leaveFrom,
      hat,
    );
    drawParticles(ctx);
    if (!still && game && !game.over) drawStreaks(ctx, game.speed, clock);
    drawFront(ctx);
    ctx.restore();
    drawDark(ctx, screenX(shown.x), Math.max(0, screenY(shown.y + 0.6) + lift));
    drawPoliceLight(ctx, clock, camera.shakeX, camera.shakeY + lift);
    drawFlights(ctx);
    drawWords(ctx);
    let black = 0;
    if (arriveAt >= 0) {
      const t = (now - arriveAt) / ARRIVE_TIME;
      if (t >= 1) arriveAt = -1;
      else black = flicker(t * 0.6);
    }
    if (leaving >= 0) black = Math.max(black, Math.min(1, (leaving - 0.45) / 0.6));
    if (black > 0) {
      ctx.globalAlpha = black;
      ctx.fillStyle = BLACK;
      ctx.fillRect(-20, -20, camera.width + 40, camera.height + 40);
      ctx.globalAlpha = 1;
    }
    stats.far = Math.max(actorStats.far, sceneStats.far);
    stats.drawn = actorStats.drawn + sceneStats.holes;
    stats.ahead = aheadOnScreen();
    stats.shake = Math.hypot(camera.shakeX, camera.shakeY);
    stats.pixels = baked.pixels + lightPixels();
    stats.frames++;
    stats.ms = performance.now() - t0;
    stats.flights = effectStats.flights;
    stats.zoneName = effectStats.zoneName;
  };

  const start = run => {
    game = run;
    hat = wornHat();
    clearEffects();
    forgetProps();
    hud.reset();
    hud.show(true);
    geysers.length = 0;
    Object.assign(pose, { phase: 0, roll: 0, air: 'hop-op', flame: 0 });
    Object.assign(squash, { amount: 0, t: 1 });
    pointers.clear();
    keys.clear();
    swipes.clear();
    diver = null;
    recordShown = false;
    scene.game = run;
    scene.firstLake = true;
    scene.crashX = 0;
    leaveAt = -1;
    leaveFrom = null;
    best = +storage.get('bmo-flugt-rekord') || 0;
    day = null;
    hud.hint(hintEl.hidden ? '' : 'jump');
    if (
      Math.round(kit.W) !== Math.round(camera.width) ||
      Math.round(kit.H) !== Math.round(camera.height)
    )
      fit();
    camera.hudBottom = hud.measure() || camera.hudBottom;
    lightKey = '';
    aim(run.speed);
    scoreApi()
      .then(data => {
        const top = data && data.day && data.day[0];
        if (game === run && top && top.s > 0) day = { s: top.s, n: String(top.n || '') };
      })
      .catch(() => {});
  };

  return {
    always: true,
    ready,
    stats,
    camera,
    start,
    stop() {
      game = scene.game = null;
      pointers.clear();
      keys.clear();
      swipes.clear();
      diver = null;
      leaveAt = -1;
      leaveFrom = null;
      arriveAt = -1;
    },
    resize() {
      fit();
    },
    draw,
    update,
    effect,
    down(e) {
      pointers.add(e.pointerId);
      swipes.set(e.pointerId, e.clientY);
      press();
    },
    move(e) {
      const from = swipes.get(e.pointerId);
      if (from === undefined || diver !== null || e.clientY - from < SWIPE) return;
      diver = e.pointerId;
      kit.input('s');
    },
    up(e) {
      swipes.delete(e.pointerId);
      if (diver === e.pointerId) {
        diver = null;
        kit.input('t');
      }
      if (pointers.delete(e.pointerId)) release();
    },
    key(key, down) {
      if (JUMP_KEYS.includes(key)) {
        if (down) {
          keys.add(key);
          press();
        } else if (keys.delete(key)) release();
      } else if (DIVE_KEYS.includes(key)) kit.input(down ? 's' : 't');
    },
    arrive() {
      if (still) {
        arriveAt = -1;
        return Promise.resolve();
      }
      arriveAt = kit.now;
      return new Promise(resolve => setTimeout(resolve, ARRIVE_TIME));
    },
    leave() {
      if (hud.hinting) hud.hint('');
      if (still) return Promise.resolve();
      const at = runnerAt(game, game ? Math.min(STEP, kit.lag) : 0);
      leaveFrom = { x: at.x, y: Math.max(0, at.y), cam: camera.x };
      leaveAt = kit.now;
      kit.snd.whoosh();
      return new Promise(resolve => setTimeout(resolve, LEAVE_TIME));
    },
  };
}
