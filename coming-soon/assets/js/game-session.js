import { track } from './consent.js';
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
} from './dom.js';
import { heldKeys, loadedGames, plate, state } from './state.js';
import { sound } from './sound.js';
import { board, loadBoard, scoreApi } from './leaderboard.js';
import { stopDisco } from './disco.js';
import { GAME_TEXTS, finePointer } from './config.js';
import { trustedHTML } from './trusted-types.js';
import { storage } from './utils.js';

export function setLives(count) {
  const slots = Math.max(3, count);
  while (livesEl.children.length < slots) livesEl.append(document.createElement('i'));
  while (livesEl.children.length > slots) livesEl.lastElementChild.remove();
  [...livesEl.children].forEach((el, i) => el.classList.toggle('lost', i >= count));
  livesEl.setAttribute('aria-label', `${count} liv tilbage`);
}

export function updateCombo() {
  comboEl.hidden = !state.game || state.game.streak < 10;
}

export function startGame(id) {
  track(`spil-${id}`);
  sound.init();
  if (state.gameModule) state.gameModule.stop();
  state.gameId = id;
  state.gameModule = loadedGames[id] || null;
  state.mode = 'play';
  state.paused = false;
  const game = (state.game = {
    id,
    t: 0,
    next: 0.7,
    score: 0,
    lives: 3,
    streak: 0,
    slow: 0,
    buns: [],
    token: null,
  });
  scoreApi({ action: 'start', game: id })
    .then(data => {
      game.token = data.token;
    })
    .catch(() => {});
  plate.x = state.width / 2;
  plate.bump = 0;
  plate.shake = 0;
  stopDisco();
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
  hintEl.style.top = id === 'slange' ? '27%' : id === 'brud' ? '60%' : '';
  hintEl.hidden = true;
  void hintEl.offsetWidth;
  hintEl.hidden = !GAME_TEXTS[id].hint;
  if (state.gameModule) state.gameModule.start();
}

export function setPaused(on) {
  if (state.mode !== 'play' || state.paused === on) return;
  state.paused = on;
  pauseMenu.hidden = !on;
  for (const key in heldKeys) delete heldKeys[key];
  if (on) query('.go-on').focus({ preventScroll: true });
}

export function gameOver() {
  if (state.mode !== 'play') return;
  state.mode = 'over';
  sound.over();
  const meta = GAME_TEXTS[state.gameId],
    recordKey = `bmo-${state.gameId}-rekord`;
  const best = +storage.get(recordKey) || 0,
    isRecord = state.game.score > best;
  if (isRecord) storage.set(recordKey, state.game.score);
  resultLeadEl.textContent = meta.lead;
  resultEl.textContent = `${state.game.score} ${state.game.score === 1 ? meta.one : meta.many}`;
  bestEl.textContent =
    isRecord && state.game.score > 0
      ? 'Ny rekord!'
      : `Din rekord: ${Math.max(best, state.game.score)}`;
  scoreForm.hidden = state.game.score < 1;
  savedMessage.hidden = true;
  nameInput.value = storage.get('bmo-navn') || '';
  board.mine = null;
  board.data = null;
  loadBoard();
  setTimeout(() => {
    if (state.mode !== 'over') return;
    gameOverEl.hidden = false;
    gameOverEl.querySelector('.card').scrollTop = 0;
    if (finePointer)
      (scoreForm.hidden ? query('.again') : nameInput).focus({ preventScroll: true });
  }, 650);
}

export function loseLife() {
  state.game.lives--;
  state.game.streak = 0;
  setLives(state.game.lives);
  updateCombo();
  sound.av();
  livesEl.classList.remove('hit');
  void livesEl.offsetWidth;
  livesEl.classList.add('hit');
  if (state.game.lives <= 0) gameOver();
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
