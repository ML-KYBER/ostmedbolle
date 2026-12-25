import { ASSET_VERSION, reducedMotion } from '../core/config.js';
import { ctx, hintEl, root } from '../core/dom.js';
import { sound } from '../core/sound.js';
import { state } from '../core/state.js';
import { storage } from '../core/utils.js';
import { stage } from '../games/stage.js';
import { wornHat } from '../kiosk/hats.js';
import { scoreApi } from '../scores/api.js';
import { runnerAt } from './actors.js';
import { aim, camera, fitCamera, settleShake } from './camera.js';
import { createControls } from './controls.js';
import { clearEffects, updateEffects } from './effects.js';
import { ARRIVE_TIME, createFrame, lagOf } from './frame.js';
import { createHud } from './hud.js';
import { cheerRecord, react } from './reactions.js';
import { forgetProps } from './scene.js';
import { bakeSheets } from './sprites.js';

const RECORD = 'bmo-flugt-rekord';
const LEAVE_TIME = 1200;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const loadStylesheet = () => {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `assets/css/flugt.css?v=${ASSET_VERSION}`;
  document.head.append(link);
};

const freshPlay = () => ({
  crashX: 0,
  firstLake: true,
  recordShown: false,
  day: null,
  leaveAt: -1,
  leaveFrom: null,
});

const createPlay = hud => {
  const squash = { kind: '', amount: 0, t: 1 };
  return {
    ...freshPlay(),
    game: null,
    best: 0,
    arriveAt: -1,
    hat: wornHat(),
    hud,
    sound,
    still: reducedMotion,
    geysers: [],
    pose: { phase: 0, roll: 0, air: 'hop-op', flame: 0 },
    squash,
    squashFrom: (kind, amount) => Object.assign(squash, { kind, amount, t: 0 }),
  };
};

const ignoreHeldKeyAfterFall = () =>
  addEventListener(
    'keydown',
    event => {
      if (event.repeat && state.mode === 'over' && root.classList.contains('flugt'))
        event.preventDefault();
    },
    true,
  );

const showHudInGame = hud =>
  document.addEventListener('spil:start', ({ detail }) => {
    const mine = detail && detail.id === 'flugt';
    hud.show(mine);
    if (!mine) return;
    hud.reset();
    hintEl.classList.remove('flugt-vaek');
  });

const fetchBestToday = async () => {
  const data = await scoreApi();
  const top = data && data.day && data.day[0];
  return top && top.s > 0 ? { score: top.s, name: String(top.n || '') } : null;
};

function createView() {
  loadStylesheet();
  const hud = createHud();
  const play = createPlay(hud);
  const stats = { far: -99, ahead: 0, shake: 0, pixels: 0, flights: 0, zoneName: false };
  const frame = createFrame(play, stats);
  const leaving = () => play.leaveAt >= 0;
  const controls = createControls(leaving);

  const measureHud = () => {
    camera.hudBottom = hud.measure() || camera.hudBottom;
  };
  const fit = () => {
    fitCamera(stage.width, stage.height);
    if (play.game) aim(play.game.speed);
    frame.forgetLight();
    measureHud();
    return bakeSheets(camera.u * Math.min(2, state.pixelRatio || 1));
  };
  const ready = fit().catch(() => {});

  ignoreHeldKeyAfterFall();
  showHudInGame(hud);

  const start = game => {
    clearEffects();
    forgetProps();
    hud.reset();
    hud.show(true);
    play.geysers.length = 0;
    Object.assign(play.pose, { phase: 0, roll: 0, air: 'hop-op', flame: 0 });
    Object.assign(play.squash, { amount: 0, t: 1 });
    controls.forget();
    Object.assign(play, freshPlay(), { game, hat: wornHat(), best: +storage.get(RECORD) || 0 });
    hud.hint(hintEl.hidden ? '' : 'jump');
    const resized =
      Math.round(stage.width) !== Math.round(camera.width) ||
      Math.round(stage.height) !== Math.round(camera.height);
    if (resized) fit();
    measureHud();
    frame.forgetLight();
    aim(game.speed);
    fetchBestToday()
      .then(day => {
        if (play.game === game && day) play.day = day;
      })
      .catch(() => {});
  };

  const stop = () => {
    controls.forget();
    Object.assign(play, { game: null, leaveAt: -1, leaveFrom: null, arriveAt: -1 });
  };

  const update = dt => {
    const { game, geysers, pose, squash, best } = play;
    if (!game) return;
    updateEffects(dt);
    settleShake(dt, play.still);
    pose.flame = Math.max(0, pose.flame - dt);
    squash.t += dt;
    for (let i = geysers.length - 1; i >= 0; i--)
      if ((geysers[i].t += dt) > geysers[i].life) geysers.splice(i, 1);
    if (!game.over) aim(game.speed);
    if (best <= 0 || play.recordShown || game.score <= best) return;
    play.recordShown = true;
    cheerRecord(play);
  };

  const draw = () => {
    if (state.paused) controls.letGo();
    frame.draw(ctx);
  };

  const effect = (name, ...args) => {
    if (play.game && !leaving()) react(name, args, play);
  };

  const arrive = () => {
    if (play.still) {
      play.arriveAt = -1;
      return Promise.resolve();
    }
    play.arriveAt = state.now;
    return wait(ARRIVE_TIME);
  };

  const leave = () => {
    if (hud.hinting) hud.hint('');
    if (play.still) return Promise.resolve();
    const at = runnerAt(play.game, lagOf(play.game));
    play.leaveFrom = { x: at.x, y: Math.max(0, at.y), camera: camera.x };
    play.leaveAt = state.now;
    sound.whoosh();
    return wait(LEAVE_TIME);
  };

  return {
    always: true,
    ready,
    stats,
    camera,
    start,
    stop,
    resize: () => {
      fit();
    },
    draw,
    update,
    effect,
    down: controls.down,
    move: controls.move,
    up: controls.up,
    key: controls.key,
    arrive,
    leave,
  };
}

export const gameView = createView();
