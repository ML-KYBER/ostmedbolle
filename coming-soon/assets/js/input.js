import { heldKeys, plate, state } from './state.js';
import { sound } from './sound.js';
import { ambientBuns, biteBun, hitsBun } from './ambient-buns.js';
import { swatBun } from './catch-game.js';
import { root } from './dom.js';
import { startBreathing } from './space-intro.js';
import { closePrivacy } from './privacy.js';
import { dropFocus, showPanel } from './menus.js';
import { startDisco } from './disco.js';
import { setPaused } from './game-session.js';
import { leaveGame } from './arcade.js';
import { resize } from './frame-loop.js';

let typed = '';

const endDrag = e => {
  if (state.drag && state.drag.id === e.pointerId) state.drag = null;
  if (state.gameModule && state.gameModule.up) state.gameModule.up(e);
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
    if (state.gameModule) {
      if (state.gameModule.down) state.gameModule.down(e);
      return;
    }
    const hitScale = e.pointerType === 'mouse' ? 1.15 : 1.5;
    for (let i = state.game.buns.length - 1; i >= 0; i--) {
      const bun = state.game.buns[i];
      if (bun.kind === 1 && bun.st === 0 && hitsBun(bun, x, y, hitScale)) return swatBun(bun, x);
    }
    if (e.pointerType !== 'mouse') state.drag = { id: e.pointerId, x };
  });
  addEventListener('pointermove', e => {
    const x = e.clientX,
      y = e.clientY;
    if (state.mode === 'play' && !state.paused) {
      if (state.gameModule) {
        if (state.gameModule.move) state.gameModule.move(e);
      } else if (e.pointerType === 'mouse') plate.x = x;
      else if (state.drag && state.drag.id === e.pointerId) {
        plate.x += (x - state.drag.x) * 1.3;
        state.drag.x = x;
      }
    }
    if (e.pointerType !== 'mouse') return;
    const overBun =
      state.mode === 'idle'
        ? ambientBuns.some(bun => !bun.die && hitsBun(bun, x, y, 1.1))
        : state.mode === 'play' &&
          !state.gameModule &&
          state.game.buns.some(bun => bun.kind === 1 && bun.st === 0 && hitsBun(bun, x, y, 1.15));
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
        if (typed === 'bmo') {
          typed = '';
          startDisco();
        }
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      return state.mode === 'play' ? setPaused(!state.paused) : leaveGame();
    }
    if (state.mode !== 'play') return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === 'p') return setPaused(!state.paused);
    if (state.paused) return;
    if (
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's', ' '].includes(key)
    ) {
      heldKeys[key] = true;
      e.preventDefault();
    }
    if (state.gameModule && state.gameModule.key && !e.repeat) state.gameModule.key(key);
  });
  addEventListener('keyup', e => {
    delete heldKeys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  });
  addEventListener('blur', () => {
    for (const key in heldKeys) delete heldKeys[key];
  });
  addEventListener('resize', resize);
}
