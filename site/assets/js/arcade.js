import { state } from './state.js';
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
} from './dom.js';
import { ambientBuns, respawnAmbientBun } from './ambient-buns.js';
import { storage } from './utils.js';
import { closePanel, openPanel, showPanel } from './menus.js';
import { setPaused, startGame } from './game-session.js';
import { loadGame } from './game-loader.js';
import { dropRun } from './game-run.js';
import { closeStage } from './game-stage.js';

export function leaveGame() {
  if (state.mode === 'leaving') return;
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
    openArcade(state.gameId);
  });
}

function openArcade(id) {
  for (const button of gameButtons) {
    const best = +storage.get(`bmo-${button.dataset.spil}-rekord`) || 0;
    button.querySelector('span').textContent = best ? `Rekord ${best}` : '';
  }
  openPanel(gamePanel, playButton);
  const row = gameButtons.find(button => button.dataset.spil === id);
  if (row) row.focus({ preventScroll: true });
}

export function setupArcade() {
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
  playButton.addEventListener('click', e =>
    ((state.keyboardUsed = !e.detail), state.inlinePanel === gamePanel)
      ? showPanel(null)
      : openArcade(),
  );
}

export function setupGameButtons() {
  query('.again').addEventListener('click', () => startGame(state.gameId));
  query('.back').addEventListener('click', leaveGame);
  query('.x').addEventListener('click', () => setPaused(true));
  query('.go-on').addEventListener('click', () => setPaused(false));
  query('.quit').addEventListener('click', leaveGame);
}
