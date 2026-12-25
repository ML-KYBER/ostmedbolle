import { track } from '../privacy/consent.js';
import {
  bestEl,
  comboEl,
  gameOverEl,
  hintEl,
  hud,
  livesEl,
  nameInput,
  pauseMenu,
  query,
  resultEl,
  resultLeadEl,
  root,
  savedMessage,
  scoreEl,
  scoreForm,
  soundButton,
  statEl,
} from '../core/dom.js';
import { loadedGames, state } from '../core/state.js';
import { sound } from '../core/sound.js';
import { board, loadBoard } from '../scores/leaderboard.js';
import { lastName } from '../scores/name-key.js';
import { resetNameTools } from '../scores/name-tools.js';
import { advanceRun, beginRun, createRun, dropRun, pauseRun } from './run.js';
import { stopDisco } from '../disco/disco.js';
import { GAME_TEXTS, finePointer } from '../core/config.js';
import { trustedHTML } from '../core/trusted-types.js';
import { storage } from '../core/utils.js';
import { giveFocus } from '../core/quiet-focus.js';
import { openStage, stage, stageTop } from './stage.js';

export function setLives(count) {
  const slots = Math.max(3, count);
  while (livesEl.children.length < slots) livesEl.append(document.createElement('i'));
  while (livesEl.children.length > slots) livesEl.lastElementChild.remove();
  [...livesEl.children].forEach((el, i) => el.classList.toggle('lost', i >= count));
  livesEl.setAttribute('aria-label', `${count} liv tilbage`);
}

export function updateCombo() {
  comboEl.hidden = !(
    state.gameId === 'fang' &&
    state.game &&
    state.game.game &&
    state.game.game.streak >= 10
  );
}

export function startGame(id) {
  track(`spil-${id}`);
  document.dispatchEvent(new CustomEvent('spil:start', { detail: { id } }));
  sound.init();
  if (state.gameModule) state.gameModule.stop();
  dropRun(state.game);
  state.gameId = id;
  state.gameModule = loadedGames[id];
  state.mode = 'play';
  state.paused = false;
  const run = (state.game = createRun(id)),
    view = state.gameModule;
  stopDisco();
  openStage(!!GAME_TEXTS[id].full);
  for (const [selector, text] of [
    ['.back', 'Tilbage'],
    ['.quit', 'Afslut'],
  ])
    query(selector).textContent = GAME_TEXTS[id].back || text;
  root.classList.add('playing');
  gameOverEl.hidden = true;
  pauseMenu.hidden = true;
  hud.hidden = false;
  scoreEl.textContent = '0';
  statEl.hidden = true;
  statEl.classList.remove('warn');
  livesEl.hidden = id !== 'fang' && id !== 'brud';
  setLives(3);
  updateCombo();
  hintEl.innerHTML = trustedHTML(GAME_TEXTS[id].hint);
  hintEl.style.top = stage.framed ? '' : id === 'slange' ? '27%' : id === 'brud' ? '60%' : '';
  hintEl.hidden = true;
  void hintEl.offsetWidth;
  hintEl.hidden = !GAME_TEXTS[id].hint;
  const head = {
    w: Math.round(stage.width),
    h: Math.round(stage.height),
    top: Math.round(stageTop()),
  };
  beginRun(run, head, (name, ...args) => {
    if (state.game !== run || !run.game) return;
    if (name === 'end') gameOver();
    else if (view.effect) view.effect(name, ...args);
  }).then(() => {
    if (state.game !== run) return dropRun(run);
    view.start(run.game);
    if (state.paused) pauseRun(run, true);
  });
}

export function advanceGame(dt) {
  const run = state.game;
  if (!run || !run.game || state.paused) return;
  advanceRun(run, dt);
  if (run.game.score !== run.shown) {
    run.shown = run.game.score;
    scoreEl.textContent = run.shown;
  }
  if (state.gameModule.update) state.gameModule.update(dt);
}

const onTab = key => key === 'Tab';

export function setPaused(on) {
  if (state.mode !== 'play' || state.paused === on) return;
  state.paused = on;
  pauseMenu.hidden = !on;
  pauseRun(state.game, on);
  if (on) giveFocus(query('.go-on'), false, onTab);
}

export function gameOver() {
  if (state.mode !== 'play') return;
  state.mode = 'over';
  const run = state.game;
  sound.over();
  const meta = GAME_TEXTS[state.gameId],
    recordKey = `bmo-${state.gameId}-rekord`;
  const score = state.game.game.score,
    best = +storage.get(recordKey) || 0,
    isRecord = score > best,
    holds = [];
  if (isRecord) storage.set(recordKey, score);
  document.dispatchEvent(
    new CustomEvent('spil:slut', {
      detail: {
        id: state.gameId,
        score,
        best: Math.max(best, score),
        record: isRecord && score > 0,
        hold: promise => holds.push(promise),
      },
    }),
  );
  scoreEl.textContent = score;
  resultLeadEl.textContent = meta.lead;
  resultEl.textContent = `${score} ${score === 1 ? meta.one : meta.many}`;
  bestEl.textContent =
    isRecord && score > 0 ? 'Ny rekord!' : `Din rekord: ${Math.max(best, score)}`;
  scoreForm.hidden = score < 1;
  savedMessage.hidden = true;
  nameInput.value = lastName();
  nameInput.removeAttribute('aria-invalid');
  resetNameTools();
  board.mine = null;
  board.data = null;
  loadBoard();
  const shown = new Promise(resolve => setTimeout(resolve, 650));
  Promise.all([shown, ...holds].map(promise => promise.catch(() => {}))).then(() => {
    if (state.mode !== 'over' || state.game !== run) return;
    gameOverEl.hidden = false;
    gameOverEl.querySelector('.card').scrollTop = 0;
    if (!finePointer) return;
    if (scoreForm.hidden || meta.full) giveFocus(query('.again'), false, onTab);
    else nameInput.focus({ preventScroll: true });
  });
}

const updateSoundButton = () => {
  soundButton.classList.toggle('off', !sound.on);
  soundButton.setAttribute('aria-pressed', String(sound.on));
};

export function setupSoundButton() {
  soundButton.addEventListener('click', () => {
    sound.toggle();
    updateSoundButton();
    if (sound.on) sound.plop();
  });
  updateSoundButton();
}
