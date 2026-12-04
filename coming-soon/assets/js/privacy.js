import { gamePanel, hero, logo, playButton, query, root, songButton, songPanel } from './dom.js';
import { state } from './state.js';
import { reducedMotion } from './config.js';
import { flyTitle } from './title-letters.js';

const privacyButton = query('.pol'),
  privacyPanel = query('#privat'),
  privacyHeading = query('#privat-h');

let privacyTimer = 0;

const tabs = [...privacyPanel.querySelectorAll('[role="tab"]')];

const selectTab = name => {
  for (const tab of tabs) {
    const on = tab.dataset.fane === name;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    query(`#${tab.getAttribute('aria-controls')}`).hidden = !on;
  }
};

const switchTab = (name, focus = false) => {
  privacyPanel.classList.remove('in');
  selectTab(name);
  if (focus) tabs.find(tab => tab.dataset.fane === name)?.focus();
};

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

const openPrivacy = (tab = 'privatliv') => {
  if (state.privacyOpen) return switchTab(tab);
  selectTab(tab);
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

export const openPolicy = tab => {
  state.privacyByKeyboard = false;
  openPrivacy(tab);
};

export function setupPrivacy() {
  privacyButton.addEventListener('click', e => {
    state.privacyByKeyboard = !e.detail;
    openPrivacy();
  });
  query('.retur').addEventListener('click', e => closePrivacy(!e.detail));
  for (const tab of tabs) tab.addEventListener('click', () => switchTab(tab.dataset.fane));
  query('.faner').addEventListener('keydown', e => {
    const at = tabs.indexOf(e.target);
    if (at < 0) return;
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    switchTab(tabs[(next + tabs.length) % tabs.length].dataset.fane, true);
  });
  privacyPanel.addEventListener('click', e => {
    const link = e.target.closest('a[data-fane]');
    if (!link) return;
    e.preventDefault();
    switchTab(link.dataset.fane);
    query('.faner').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  });
  const start = { '#privatliv': 'privatliv', '#cookies': 'cookies' }[location.hash];
  if (start) {
    history.replaceState(history.state, '', location.pathname + location.search);
    openPrivacy(start);
  }
  addEventListener('resize', () => {
    if (state.privacyOpen) fitPrivacy();
  });
}
