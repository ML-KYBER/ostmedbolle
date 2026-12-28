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
import { giveFocus } from '../core/quiet-focus.js';
import { keepTabIn } from '../core/keep-tab.js';
import { fadeWhenScrolls } from '../core/scroll-fade.js';
import { setupBets } from '../cheese/bets.js';
import { setupMenu } from '../cheese/menu.js';
import { setPaused, startGame } from './session.js';
import { loadGame } from './loader.js';
import { dropRun } from './run.js';
import { closeStage } from './stage.js';
import { GAME_TEXTS } from './texts.js';

let refreshBets = () => {};

export function leaveGame(byKeyboard = false, quick = false) {
  if (state.mode === 'leaving') return;
  document.dispatchEvent(
    new CustomEvent('game:leave', { detail: { id: state.gameId, mode: state.mode } }),
  );
  const home = Boolean(GAME_TEXTS[state.gameId]?.full);
  if (home && !quick && state.run && state.gameModule?.leave) {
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
  dropRun(state.run);
  state.mode = 'leaving';
  state.run = null;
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
        new CustomEvent('game:home', { detail: { id: state.gameId, byKeyboard, quick } }),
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
  openPanel(gamePanel);
  const row = gameButtons.find(button => button.dataset.spil === id);
  if (row) giveFocus(row, byKeyboard);
}

function setupGameChoice(button) {
  const line = button.querySelector('small');
  const about = line.textContent;
  let failures = 0;
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    // Safari never asks again for a module it could not get, so in the end the page starts over.
    if (failures > 1) return location.reload();
    button.disabled = true;
    try {
      await loadGame(button.dataset.spil);
      failures = 0;
      line.textContent = about;
      closePanel(gamePanel, playButton, true);
      startGame(button.dataset.spil);
    } catch (error) {
      reportError(error);
      failures += 1;
      line.textContent =
        failures > 1 ? 'Kunne ikke hentes. Genindlæs siden' : 'Kunne ikke hentes. Prøv igen';
    }
    button.disabled = false;
    if (failures && gamePanel.open) giveFocus(button, state.keyboardUsed);
  });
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
  gameButtons.forEach(setupGameChoice);
  playButton.addEventListener('click', e => {
    state.keyboardUsed = !e.detail;
    if (state.inlinePanel === gamePanel) showPanel(null);
    else openArcade();
  });
}

export function setupGameButtons() {
  keepTabIn(pauseMenu);
  keepTabIn(gameOverEl);
  query('.again').addEventListener('click', () => startGame(state.gameId));
  query('.back').addEventListener('click', e => leaveGame(e.detail === 0));
  query('.x').addEventListener('click', () => setPaused(true));
  query('.go-on').addEventListener('click', () => setPaused(false));
  query('.quit').addEventListener('click', e => leaveGame(e.detail === 0));
}
