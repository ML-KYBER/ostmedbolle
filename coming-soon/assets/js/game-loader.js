import { policy, trustedHTML } from './trusted-types.js';
import { ctx, gameStage, hud, livesEl, scoreEl, statEl } from './dom.js';
import { sound } from './sound.js';
import { heldKeys, loadedGames, state } from './state.js';
import {
  ASH_COLORS,
  ASSET_VERSION,
  BREAD_COLORS,
  BUN_ASPECT,
  GOLD_COLORS,
  INK,
  finePointer,
  reducedMotion,
} from './config.js';
import { clamp, pickRandom, randomBetween, storage } from './utils.js';
import { bunSprites, burntSprites, drawBun, goldenSprites } from './sprites.js';
import { addPopup, burstCrumbs } from './particles.js';
import { gameOver, setLives } from './game-session.js';

const gameKit = {
  html: trustedHTML,
  ctx,
  snd: sound,
  stage: gameStage,
  keys: heldKeys,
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
  get W() {
    return state.width;
  },
  get H() {
    return state.height;
  },
  get now() {
    return state.now;
  },
  get top() {
    return hud.getBoundingClientRect().bottom;
  },
  score(value) {
    if (state.game) {
      state.game.score = value;
      scoreEl.textContent = value;
    }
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
  end() {
    gameOver();
  },
};

export const loadGame = id =>
  id === 'fang' || loadedGames[id]
    ? Promise.resolve()
    : new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const url = `assets/spil/${id}.js?v=${ASSET_VERSION}`;
        script.src = policy ? policy.createScriptURL(url) : url;
        script.onload = () => {
          const factory = window.bmoSpil[id];
          if (factory) {
            loadedGames[id] = factory(gameKit);
            resolve();
          } else reject();
        };
        script.onerror = reject;
        document.head.append(script);
      });

export function setupGameLoader() {
  window.bmoSpil = {};
}
