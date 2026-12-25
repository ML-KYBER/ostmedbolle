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

let typed = '';

const endDrag = e => {
  if (state.gameModule && state.gameModule.up) state.gameModule.up(toStage(e));
};

export function setupInput() {
  addEventListener('pointerdown', e => {
    sound.init();
    if (e.target.closest('a, button, input, .over, .pause, .plist, .logo, .space, .privat')) return;
    const x = e.clientX,
      y = e.clientY;
    if (state.mode === 'idle') {
      for (let i = ambientBuns.length - 1; i >= 0; i--)
        if (!ambientBuns[i].die && hitsBun(ambientBuns[i], x, y, 1.1))
          return biteBun(ambientBuns[i], x, y);
      return;
    }
    if (state.mode !== 'play' || state.paused) return;
    if (state.gameModule.down) state.gameModule.down(toStage(e));
  });
  addEventListener('pointermove', e => {
    const x = e.clientX,
      y = e.clientY;
    if (state.mode === 'play' && !state.paused && state.gameModule.move)
      state.gameModule.move(toStage(e));
    if (e.pointerType !== 'mouse') return;
    const overBun =
      state.mode === 'idle'
        ? ambientBuns.some(bun => !bun.die && hitsBun(bun, x, y, 1.1))
        : state.mode === 'play' && !!state.gameModule.hover && state.gameModule.hover(toStage(e));
    root.style.cursor = overBun ? 'pointer' : '';
  });
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);
  addEventListener('keydown', e => {
    sound.init();
    if (state.introPlaying) {
      sound.init().then(startBreathing);
      return;
    }
    if (state.mode === 'idle') {
      if (e.key === 'Tab') state.keyboardUsed = true;
      if (e.key === 'Escape' && state.privacyOpen) {
        closePrivacy(state.privacyByKeyboard);
        return;
      }
      if (e.key === 'Escape' && state.inlinePanel) {
        showPanel(null);
        dropFocus();
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        typed = (typed + e.key.toLowerCase()).slice(-3);
        if (typed.endsWith('bm')) warmDisco();
        if (typed === 'bmo') {
          typed = '';
          startDisco();
        }
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      return state.mode === 'play' ? setPaused(!state.paused) : leaveGame(state.keyboardUsed);
    }
    if (state.mode !== 'play') return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === 'p') return setPaused(!state.paused);
    if (state.paused) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's', ' '].includes(key))
      e.preventDefault();
    if (state.gameModule.key && !e.repeat) state.gameModule.key(key, true);
  });
  addEventListener('keyup', e => {
    if (state.mode !== 'play' || state.paused || !state.gameModule.key) return;
    state.gameModule.key(e.key.length === 1 ? e.key.toLowerCase() : e.key, false);
  });
  addEventListener('blur', () => releaseKeys(state.game));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.mode === 'play') setPaused(true);
  });
  addEventListener('resize', resize);
}
