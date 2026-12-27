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

export const openPanel = panel => {
  if (panel.open) return;
  panel.classList.remove('closing', 'going');
  const heading = panel.querySelector('h2');
  // Focusable for a press only: a keyboard goes to the first button, as a dialog does by itself.
  heading.removeAttribute('tabindex');
  panel.showModal();
  if (state.keyboardUsed) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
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
  wideLayout.addEventListener('change', () => {
    if (state.inlinePanel && !wideLayout.matches) showPanel(null);
  });
}
