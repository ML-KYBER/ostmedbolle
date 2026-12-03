import { gamePanel, hero, logo, playButton, query, root, songButton, songPanel } from './dom.js';
import { state } from './state.js';
import { reducedMotion } from './config.js';
import { flyTitle } from './title-letters.js';

const privacyButton = query('.pol'),
  privacyPanel = query('#privat'),
  privacyHeading = query('#privat-h');

let privacyTimer = 0;

const fitPrivacy = () => {
  const logoHeight = logo.offsetHeight,
    shrink = 0.3889,
    mainTop = hero.main.getBoundingClientRect().top + scrollY,
    padding = parseFloat(getComputedStyle(document.body).paddingTop) || 0;
  logo.style.setProperty('--k', String(shrink));
  logo.style.setProperty(
    '--up',
    `${Math.max(0, mainTop + logo.offsetTop + (logoHeight * (1 - shrink)) / 2 - padding)}px`,
  );
  privacyPanel.style.setProperty('--pt', `${padding - mainTop + logoHeight * shrink + 24}px`);
};

const openPrivacy = () => {
  if (state.privacyOpen) return;
  state.privacyOpen = true;
  clearTimeout(privacyTimer);
  const previous = state.inlinePanel;
  if (previous) {
    state.inlinePanel = null;
    playButton.setAttribute('aria-expanded', 'false');
    songButton.setAttribute('aria-expanded', 'false');
    previous.classList.add('out');
    clearTimeout(state.panelTimer);
    state.panelTimer = setTimeout(
      () => {
        for (const panel of [songPanel, gamePanel]) {
          if (panel.open) panel.close();
          panel.classList.remove('out');
        }
      },
      reducedMotion ? 0 : 580,
    );
  }
  privacyButton.setAttribute('aria-expanded', 'true');
  if (scrollY) scrollTo(0, 0);
  fitPrivacy();
  privacyPanel.classList.remove('out');
  privacyPanel.classList.toggle('in', !reducedMotion);
  privacyPanel.hidden = false;
  clearTimeout(state.phaseTimer);
  root.classList.remove('tab-out', 'tabbed', 'privat-ud');
  root.classList.add('tab-in', 'privat-ind');
  if (!previous) flyTitle(true);
  privacyHeading.focus({ preventScroll: true });
  privacyTimer = setTimeout(
    () => {
      root.classList.remove('tab-in');
      hero.h1.style.visibility = 'hidden';
    },
    reducedMotion ? 0 : 1700,
  );
};

export const closePrivacy = byKeyboard => {
  if (!state.privacyOpen) return;
  state.privacyOpen = false;
  clearTimeout(privacyTimer);
  privacyButton.setAttribute('aria-expanded', 'false');
  const finish = () => {
    const y = scrollY;
    privacyPanel.hidden = true;
    privacyPanel.classList.remove('in', 'out');
    scrollTo(0, 0);
    if (y && !reducedMotion)
      hero.main.animate(
        [{ translate: `0 ${-Math.min(y, innerHeight * 0.6)}px` }, { translate: '0 0' }],
        { duration: 750, easing: 'cubic-bezier(.2,.75,.3,1)' },
      );
    logo.style.removeProperty('--k');
    logo.style.removeProperty('--up');
    root.classList.remove('privat-ind', 'tab-in');
    root.classList.add('privat-ud', 'tab-out');
    flyTitle(false);
    if (byKeyboard) privacyButton.focus({ preventScroll: true });
    privacyTimer = setTimeout(
      () => root.classList.remove('privat-ud', 'tab-out'),
      reducedMotion ? 0 : 1800,
    );
  };
  if (reducedMotion) return finish();
  privacyPanel.classList.add('out');
  privacyTimer = setTimeout(finish, 300);
};

export function setupPrivacy() {
  privacyButton.addEventListener('click', e => {
    state.privacyByKeyboard = !e.detail;
    openPrivacy();
  });
  query('.retur').addEventListener('click', e => closePrivacy(!e.detail));
  if (location.hash === '#privatliv') {
    history.replaceState(history.state, '', location.pathname + location.search);
    openPrivacy();
  }
  addEventListener('resize', () => {
    if (state.privacyOpen) fitPrivacy();
  });
}
