import { state } from '../front/state.js';
import {
  gameButtons,
  gameOverEl,
  gamePanel,
  gameStage,
  hintEl,
  hud,
  pauseMenu,
  playButton,
  query,
  root,
  songPanel,
} from '../front/dom.js';
import { ambientBuns, respawnAmbientBun } from '../canvas/ambient-buns.js';
import { closePanel, openPanel, showPanel } from '../front/menus.js';
import { storage } from '../core/storage.js';
import { setPaused, startGame } from './session.js';
import { loadGame } from './loader.js';
import { dropRun } from './run.js';
import { closeStage } from './stage.js';
import { giveFocus } from '../core/quiet-focus.js';
import { fadeWhenScrolls } from '../core/scroll-fade.js';
import { setupBets } from '../cheese/bets.js';
import { setupMenu } from '../cheese/menu.js';
import { GAME_TEXTS } from './texts.js';

let refreshBets = () => {};

export function leaveGame(byKeyboard = false, quick = false) {
  if (state.mode === 'leaving') return;
  document.dispatchEvent(
    new CustomEvent('spil:forlad', { detail: { id: state.gameId, mode: state.mode } }),
  );
  const home = Boolean(GAME_TEXTS[state.gameId]?.full);
  if (home && !quick && state.game && state.gameModule?.leave) {
    state.mode = 'leaving';
    gameOverEl.hidden = true;
    pauseMenu.hidden = true;
    hintEl.hidden = true;
    state.gameModule
      .leave()
      .catch(() => {})
      .then(() => takeDown(byKeyboard, home, quick));
    return;
  }
  takeDown(byKeyboard, home, quick);
}

function takeDown(byKeyboard, home, quick) {
  if (state.gameModule) state.gameModule.stop();
  dropRun(state.game);
  state.mode = 'leaving';
  state.game = null;
  state.gameModule = null;
  state.paused = false;
  hud.hidden = true;
  gameOverEl.hidden = true;
  hintEl.hidden = true;
  pauseMenu.hidden = true;
  closeStage(() => {
    state.mode = 'idle';
    root.classList.remove('playing');
    gameStage.hidden = true;
    gameStage.replaceChildren();
    ambientBuns.forEach(bun => respawnAmbientBun(bun, false));
    if (home)
      document.dispatchEvent(
        new CustomEvent('spil:hjem', { detail: { id: state.gameId, byKeyboard, quick } }),
      );
    else openArcade(state.gameId, byKeyboard);
  });
}

function openArcade(id, byKeyboard = false) {
  for (const button of gameButtons) {
    const best = +storage.get(`bmo-${button.dataset.spil}-rekord`) || 0;
    button.querySelector('span').textContent = best ? `Rekord ${best}` : '';
  }
  refreshBets();
  openPanel(gamePanel, playButton);
  const row = gameButtons.find(button => button.dataset.spil === id);
  if (row) giveFocus(row, byKeyboard);
}

export function setupArcade() {
  refreshBets = setupMenu();
  setupBets();
  for (const panel of [songPanel, gamePanel]) fadeWhenScrolls(panel.querySelector('.card'));
  for (const panel of [songPanel, gamePanel])
    panel.querySelectorAll('li').forEach((el, i) => el.style.setProperty('--n', i));
  gamePanel.addEventListener('click', e => {
    if (e.target === gamePanel || e.target.closest('.shut')) closePanel(gamePanel, playButton);
  });
  gamePanel.addEventListener('cancel', e => {
    e.preventDefault();
    closePanel(gamePanel, playButton);
  });
  gameButtons.forEach(button =>
    button.addEventListener('click', () => {
      if (button.disabled) return;
      button.disabled = true;
      loadGame(button.dataset.spil)
        .then(() => {
          closePanel(gamePanel, playButton, true);
          startGame(button.dataset.spil);
        })
        .catch(() => {})
        .finally(() => {
          button.disabled = false;
        });
    }),
  );
  playButton.addEventListener('click', e => {
    state.keyboardUsed = !e.detail;
    if (state.inlinePanel === gamePanel) showPanel(null);
    else openArcade();
  });
}

export function setupGameButtons() {
  query('.again').addEventListener('click', () => startGame(state.gameId));
  query('.back').addEventListener('click', e => leaveGame(e.detail === 0));
  query('.x').addEventListener('click', () => setPaused(true));
  query('.go-on').addEventListener('click', () => setPaused(false));
  query('.quit').addEventListener('click', e => leaveGame(e.detail === 0));
}
