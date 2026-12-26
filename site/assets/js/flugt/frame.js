import { state } from '../front/state.js';
import { STEP } from '../games/sim/core.js';
import { stage } from '../games/stage.js';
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
import { aheadOnScreen, camera, flicker, screenX, screenY, shakeAt } from './camera.js';
import {
  drawEmbers,
  drawFlights,
  drawParticles,
  drawStreaks,
  drawWords,
  effectStats,
} from './effects.js';
import { bakeLight, drawDark, lightPixels } from './light.js';
import { drawPolice, drawPoliceLight } from './police.js';
import {
  drawBack,
  drawFront,
  drawGeysers,
  drawGround,
  drawRoof,
  drawStones,
  sceneStats,
} from './scene.js';
import { baked } from './sprites.js';

export const ARRIVE_TIME = 600;
const BLACK = '#07060B';
const CAVE = '#120E1C';

const fillAll = (ctx, color) => {
  ctx.fillStyle = color;
  ctx.fillRect(-20, -20, camera.width + 40, camera.height + 40);
};

const drawFlags = (ctx, { best, day }) => {
  if (best > 0) drawFlag(ctx, 'flag-rekord', best, 'Din rekord', false);
  if (day && Math.abs(day.score - best) > 1.5) drawFlag(ctx, 'flag-dag', day.score, day.name, true);
};

export const lagOf = game => (game ? Math.min(STEP, state.game?.acc ?? 0) : 0);

export const createFrame = (play, stats) => {
  const { geysers, pose, squash, still } = play;
  const now = { dt: 0, lag: 0, runner: null, leaving: -1, rise: 0, lift: 0 };
  let lastDraw = 0;
  let clock = 0;
  let lightKey = '';

  const relight = zone => {
    const key = `${zone}|${Math.round(camera.ox / 4)}`;
    if (key === lightKey) return;
    lightKey = key;
    bakeLight(zone);
  };

  const passTime = () => {
    now.dt = state.paused ? 0 : Math.min(0.05, Math.max(0, (state.now - lastDraw) / 1000));
    lastDraw = state.now;
    clock += now.dt * 1000;
  };

  const cameraSpot = ({ game, leaveFrom, crashX }) => {
    if (leaveFrom) return leaveFrom.camera;
    return game && game.over ? crashX : now.runner.x;
  };

  const look = () => {
    now.lag = lagOf(play.game);
    now.runner = runnerAt(play.game, now.lag);
    camera.x = cameraSpot(play);
    shakeAt(clock);
    now.leaving = play.leaveAt >= 0 ? (state.now - play.leaveAt) / 1000 : -1;
    now.rise = now.leaving >= 0 ? 40 * now.leaving * now.leaving : 0;
    now.lift = now.leaving >= 0 ? 0.6 * Math.max(0, now.rise - 2) * camera.u : 0;
  };

  const drawCave = (ctx, zone) => {
    const { game } = play;
    drawBack(ctx, zone);
    drawEmbers(ctx, clock, still);
    drawStones(ctx, game, itemAlpha);
    drawRoof(ctx);
    drawGround(ctx, game, clock, geysers);
    drawGeysers(ctx, geysers);
    drawFlags(ctx, play);
    drawItems(ctx, game, game ? game.tick + now.lag / STEP : 0, clock);
  };

  const drawLeaving = (ctx, x) => {
    const tall = Math.max(1, (now.rise + 0.6) / 3.9);
    drawGeysers(ctx, [{ x, t: 0.3, life: 1, tall }]);
  };

  const drawPeople = (ctx, shown) => {
    const { game, leaveFrom, crashX, hat } = play;
    if (leaveFrom) drawLeaving(ctx, leaveFrom.x);
    drawPolice(ctx, game, now.runner, now.dt, !!leaveFrom, crashX);
    const sinking = !leaveFrom && !!(game && game.over && game.fall.sink);
    const posture = leaveFrom
      ? { name: 'hop-op', tilt: Math.sin(now.leaving * 9) * 0.2 }
      : runnerPose(pose, game, now.dt);
    drawRunner(ctx, posture, shown, squashScale(squash, still), sinking, hat);
  };

  const blackness = () => {
    let black = 0;
    if (play.arriveAt >= 0) {
      const share = (state.now - play.arriveAt) / ARRIVE_TIME;
      if (share >= 1) play.arriveAt = -1;
      else black = flicker(share * 0.6);
    }
    if (now.leaving < 0) return black;
    return Math.max(black, Math.min(1, (now.leaving - 0.45) / 0.6));
  };

  const drawBlack = ctx => {
    const black = blackness();
    if (black <= 0) return;
    ctx.globalAlpha = black;
    fillAll(ctx, BLACK);
    ctx.globalAlpha = 1;
  };

  const report = () => {
    stats.far = Math.max(actorStats.far, sceneStats.far);
    stats.ahead = aheadOnScreen();
    stats.shake = Math.hypot(camera.shakeX, camera.shakeY);
    stats.pixels = baked.pixels + lightPixels();
    stats.flights = effectStats.flights;
    stats.zoneName = effectStats.zoneName;
  };

  const draw = ctx => {
    passTime();
    if (!baked.ready) {
      ctx.fillStyle = BLACK;
      ctx.fillRect(0, 0, camera.width || stage.width, camera.height || stage.height);
      return;
    }
    const { game, leaveFrom } = play;
    const zone = game ? game.zone : 0;
    relight(zone);
    look();
    actorStats.far = -99;
    fillAll(ctx, CAVE);
    ctx.save();
    ctx.translate(camera.shakeX, camera.shakeY + now.lift);
    drawCave(ctx, zone);
    const shown = leaveFrom ? { x: leaveFrom.x, y: leaveFrom.y + now.rise } : now.runner;
    drawPeople(ctx, shown);
    drawParticles(ctx);
    if (!still && game && !game.over) drawStreaks(ctx, game.speed, clock);
    drawFront(ctx);
    ctx.restore();
    drawDark(ctx, screenX(shown.x), Math.max(0, screenY(shown.y + 0.6) + now.lift));
    drawPoliceLight(ctx, clock, camera.shakeX, camera.shakeY + now.lift);
    drawFlights(ctx);
    drawWords(ctx);
    drawBlack(ctx);
    report();
  };

  return {
    draw,
    forgetLight: () => {
      lightKey = '';
    },
  };
};
