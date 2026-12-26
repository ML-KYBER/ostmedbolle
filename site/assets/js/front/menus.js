import { state } from '../core/state.js';
import { gamePanel, playButton, root, songButton, songPanel } from '../core/dom.js';
import { flySign } from './sign.js';
import { reducedMotion, wideLayout } from '../core/config.js';
import { leaveCard } from '../doors/dive.js';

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

const aimPanel = (panel, button) => {
  const rect = button ? button.getBoundingClientRect() : null;
  const hasRect = rect && rect.width;
  panel.style.setProperty(
    '--fx',
    `${hasRect ? Math.round(rect.left + rect.width / 2 - innerWidth / 2) : 0}px`,
  );
  panel.style.setProperty(
    '--fy',
    `${hasRect ? Math.round(rect.top + rect.height / 2 - innerHeight / 2) : 40}px`,
  );
};

export const openPanel = (panel, button) => {
  if (panel.open) return;
  panel.classList.remove('closing', 'going');
  aimPanel(panel, button);
  panel.showModal();
  if (!state.keyboardUsed && panel.contains(document.activeElement)) document.activeElement.blur();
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
  };
  dropFocus();
  if (reducedMotion) {
    shut();
    return;
  }
  if (!leaving && leaveCard(button, shut)) return;
  aimPanel(panel, button);
  panel.classList.add(leaving ? 'going' : 'closing');
  setTimeout(
    () => {
      panel.classList.remove('closing', 'going');
      shut();
    },
    leaving ? 470 : 570,
  );
};

export function setupMenus() {
  wideLayout.addEventListener('change', () => {
    if (state.inlinePanel && !wideLayout.matches) showPanel(null);
  });
}
