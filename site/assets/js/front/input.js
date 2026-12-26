import { state } from '../core/state.js';
import { sound } from '../core/sound.js';
import { ambientBuns, biteBun, hitsBun } from '../canvas/ambient-buns.js';
import { root } from '../core/dom.js';
import { startBreathing } from '../intro/space-intro.js';
import { closePrivacy } from '../privacy/privacy.js';
import { dropFocus, showPanel } from './menus.js';
import { startDisco, warmDisco } from '../disco/disco.js';
import { setPaused } from '../games/session.js';
import { releaseKeys } from '../games/run.js';
import { leaveGame } from '../games/arcade.js';
import { resize } from '../canvas/frame-loop.js';
import { toStage } from '../games/stage.js';

const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's', ' '];

let typed = '';

const liveBunAt = (x, y) => {
  for (let i = ambientBuns.length - 1; i >= 0; i--)
    if (!ambientBuns[i].die && hitsBun(ambientBuns[i], x, y, 1.1)) return ambientBuns[i];
  return null;
};

const gameKeyOf = e => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

const endDrag = e => {
  if (state.gameModule && state.gameModule.up) state.gameModule.up(toStage(e));
};

const isOverTarget = e => {
  if (state.mode === 'idle') return Boolean(liveBunAt(e.clientX, e.clientY));
  return state.mode === 'play' && !!state.gameModule.hover && state.gameModule.hover(toStage(e));
};

const listenForCode = e => {
  if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
  typed = (typed + e.key.toLowerCase()).slice(-3);
  if (typed.endsWith('bm')) warmDisco();
  if (typed !== 'bmo') return;
  typed = '';
  startDisco();
};

const onTownKey = e => {
  if (e.key === 'Tab') state.keyboardUsed = true;
  if (e.key === 'Escape' && state.privacyOpen) closePrivacy();
  else if (e.key === 'Escape' && state.inlinePanel) {
    showPanel(null);
    dropFocus();
  } else listenForCode(e);
};

const onGameKey = e => {
  if (e.key === 'Escape') {
    e.preventDefault();
    if (state.mode === 'play') setPaused(!state.paused);
    else leaveGame(state.keyboardUsed);
    return;
  }
  if (state.mode !== 'play') return;
  const key = gameKeyOf(e);
  if (key === 'p') return setPaused(!state.paused);
  if (state.paused) return;
  if (GAME_KEYS.includes(key)) e.preventDefault();
  if (state.gameModule.key && !e.repeat) state.gameModule.key(key, true);
};

export function setupInput() {
  addEventListener('pointerdown', e => {
    sound.init();
    if (e.target.closest('a, button, input, .over, .pause, .plist, .logo, .space, .privat')) return;
    if (state.mode === 'idle') {
      const bun = liveBunAt(e.clientX, e.clientY);
      if (bun) biteBun(bun, e.clientX, e.clientY);
      return;
    }
    if (state.mode !== 'play' || state.paused) return;
    if (state.gameModule.down) state.gameModule.down(toStage(e));
  });
  addEventListener('pointermove', e => {
    if (state.mode === 'play' && !state.paused && state.gameModule.move)
      state.gameModule.move(toStage(e));
    if (e.pointerType === 'mouse') root.style.cursor = isOverTarget(e) ? 'pointer' : '';
  });
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);
  addEventListener('keydown', e => {
    sound.init();
    if (state.introPlaying) sound.init().then(startBreathing);
    else if (state.mode === 'idle') onTownKey(e);
    else onGameKey(e);
  });
  addEventListener('keyup', e => {
    if (state.mode !== 'play' || state.paused || !state.gameModule.key) return;
    state.gameModule.key(gameKeyOf(e), false);
  });
  addEventListener('blur', () => releaseKeys(state.game));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.mode === 'play') setPaused(true);
  });
  addEventListener('resize', resize);
}
