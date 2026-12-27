import { state } from './state.js';
import { gamePanel, playButton, root, songButton, songPanel } from './dom.js';
import { flySign } from './sign.js';
import { reducedMotion, wideLayout } from './config.js';

export const showPanel = panel => {
  if (panel === state.inlinePanel) return;
  const previous = state.inlinePanel;
  if (previous && previous.contains(document.activeElement)) {
    if (state.keyboardUsed)
      (previous === songPanel ? songButton : playButton).focus({ preventScroll: true });
    else document.activeElement.blur();
  }
  state.inlinePanel = panel;
  playButton.setAttribute('aria-expanded', String(panel === gamePanel));
  songButton.setAttribute('aria-expanded', String(panel === songPanel));
  clearTimeout(state.panelTimer);
  if (previous) previous.classList.add('out');
  if (panel) {
    panel.classList.remove('out');
    panel.show();
    if (!state.keyboardUsed && panel.contains(document.activeElement))
      document.activeElement.blur();
  }
  if (!previous !== !panel) {
    clearTimeout(state.phaseTimer);
    root.classList.remove('tab-in', 'tab-out');
    root.classList.add(panel ? 'tab-in' : 'tab-out');
    root.classList.toggle('tabbed', !!panel);
    flySign(!!panel);
    state.phaseTimer = setTimeout(() => root.classList.remove('tab-in', 'tab-out'), 1700);
  }
  const closeOthers = () => {
    for (const other of [songPanel, gamePanel])
      if (other !== state.inlinePanel) {
        if (other.open) other.close();
        other.classList.remove('out');
      }
  };
  if (reducedMotion) closeOthers();
  else state.panelTimer = setTimeout(closeOthers, 580);
};

const SHIELD_MS = 400;
const shields = new Map();

/**
 * Keeps the rest of a double press, or a held Enter, from doing anything in the card it opened.
 * Returns what to call each time the card opens.
 */
export const createShield = card => {
  let until = 0;
  let early = false;
  let ownKey = false;
  const stop = event => {
    event.preventDefault();
    event.stopPropagation();
  };
  const fresh = () => performance.now() >= until;
  card.addEventListener(
    'pointerdown',
    event => {
      early = !fresh();
      if (early) stop(event);
    },
    true,
  );
  card.addEventListener(
    'click',
    event => {
      if (event.isTrusted && (!fresh() || (early && event.detail))) stop(event);
    },
    true,
  );
  card.addEventListener(
    'keydown',
    event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (!fresh() || (event.repeat && !ownKey)) return stop(event);
      ownKey ||= !event.repeat;
    },
    true,
  );
  return () => {
    until = performance.now() + SHIELD_MS;
    early = false;
    ownKey = false;
  };
};

export const openPanel = panel => {
  if (panel.open) return;
  panel.classList.remove('closing', 'going');
  panel.showModal();
  shields.get(panel)?.();
  const byKeys = state.keyboardUsed;
  // A keyboard is sent to the first button: left to itself, a tall card takes the focus.
  const aim = panel.querySelector(byKeys ? '.card :is(button, a.btn)' : 'h2');
  if (!byKeys) aim.tabIndex = -1;
  aim.focus({ preventScroll: true, focusVisible: byKeys });
};

export const dropFocus = () => {
  if (!state.keyboardUsed) document.activeElement.blur();
};

export const closePanel = (panel, button, leaving) => {
  if (panel === state.inlinePanel) {
    if (!leaving) showPanel(null);
    return;
  }
  if (!panel.open || panel.classList.contains('closing') || panel.classList.contains('going'))
    return;
  const shut = () => {
    panel.close();
    dropFocus();
    if (state.keyboardUsed && !leaving) button?.focus({ preventScroll: true });
  };
  dropFocus();
  if (reducedMotion) {
    shut();
    return;
  }
  panel.classList.add(leaving ? 'going' : 'closing');
  setTimeout(
    () => {
      panel.classList.remove('closing', 'going');
      shut();
    },
    leaving ? 470 : 150,
  );
};

export function setupMenus() {
  for (const panel of [songPanel, gamePanel]) shields.set(panel, createShield(panel));
  wideLayout.addEventListener('change', () => {
    if (state.inlinePanel && !wideLayout.matches) showPanel(null);
  });
}
