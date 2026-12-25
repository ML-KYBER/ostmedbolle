import { policy, trustedHTML } from '../core/trusted-types.js';
import { ctx, gameStage, livesEl, statEl } from '../core/dom.js';
import { sound } from '../core/sound.js';
import { loadedGames, state } from '../core/state.js';
import {
  ASH_COLORS,
  ASSET_VERSION,
  BREAD_COLORS,
  BUN_ASPECT,
  GOLD_COLORS,
  INK,
  finePointer,
  reducedMotion,
} from '../core/config.js';
import { clamp, pickRandom, randomBetween, storage } from '../core/utils.js';
import { bunSprites, burntSprites, drawBun, goldenSprites } from '../canvas/sprites.js';
import { addPopup, burstCrumbs } from '../canvas/particles.js';
import { setLives } from './session.js';
import { loadSim, queueInput, simFor } from './run.js';
import { catchGame } from './views/fang.js';
import { drawTable, stage, stageTop } from './stage.js';
import { drawRisingKitchen, drawScenery } from './scenery.js';
import { boardColors } from './colors.js';

const gameKit = {
  html: trustedHTML,
  ctx,
  snd: sound,
  stage: gameStage,
  still: reducedMotion,
  fine: finePointer,
  store: storage,
  sprites: bunSprites,
  burnt: burntSprites,
  golden: goldenSprites,
  AR: BUN_ASPECT,
  INK,
  BREAD: BREAD_COLORS,
  ASH: ASH_COLORS,
  GOLD: GOLD_COLORS,
  R: randomBetween,
  pick: pickRandom,
  clamp,
  burst: burstCrumbs,
  pop: addPopup,
  drawBun,
  table: drawTable,
  scenery: drawScenery,
  risingKitchen: drawRisingKitchen,
  colors: boardColors,
  get W() {
    return stage.width;
  },
  get H() {
    return stage.height;
  },
  get now() {
    return state.now;
  },
  get top() {
    return stageTop();
  },
  get framed() {
    return stage.framed;
  },
  get lag() {
    return state.game ? state.game.acc : 0;
  },
  input(code, ...args) {
    queueInput(state.game, code, ...args);
  },
  lives(count) {
    setLives(count);
  },
  hit() {
    livesEl.classList.remove('hit');
    void livesEl.offsetWidth;
    livesEl.classList.add('hit');
  },
  stat(text, warn) {
    statEl.hidden = !text;
    statEl.textContent = text || '';
    statEl.classList.toggle('warn', !!warn);
  },
};

const loadView = id =>
  new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const url = `assets/js/games/views/${id}.js?v=${ASSET_VERSION}`;
    script.src = policy ? policy.createScriptURL(url) : url;
    script.onload = () => (window.bmoSpil[id] ? resolve() : reject());
    script.onerror = reject;
    document.head.append(script);
  });

export const loadGame = id =>
  loadedGames[id]
    ? Promise.resolve()
    : loadSim(id)
        .then(() =>
          id === 'flugt'
            ? import('../flugt/view.js')
            : id === 'fang' || window.bmoSpil[id]
              ? null
              : loadView(id),
        )
        .then(module => {
          loadedGames[id] ||=
            id === 'fang'
              ? catchGame
              : id === 'flugt'
                ? module.createFlugtView(gameKit, simFor(id))
                : window.bmoSpil[id](gameKit, simFor(id));
        });

export function setupGameLoader() {
  window.bmoSpil = {};
}
