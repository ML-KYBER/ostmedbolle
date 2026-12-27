import {
  footer,
  gamePanel,
  hero,
  playButton,
  query,
  root,
  songButton,
  songPanel,
} from '../front/dom.js';
import { state } from '../front/state.js';
import { reducedMotion } from '../front/config.js';
import { flySign } from '../front/sign.js';
import { giveFocus } from '../core/quiet-focus.js';
import { refreshChoice } from './consent.js';

const privacyButton = query('.pol');
const privacyPanel = query('#privat');
const privacyHeading = query('#privat-h');
const town = [hero.main, footer];
const sheetLayer = document.createElement('div');
const wideSheet = matchMedia('(min-width: 48rem)');

const RISE_MS = 1100;
const FALL_MS = 900;
const FADE_MS = 160;
const RISE_EASING = 'cubic-bezier(0.4, 0.12, 0.08, 1)';
const FALL_EASING = 'cubic-bezier(0.4, 0, 0.3, 1)';
const ITEM_MS = 640;
const ITEM_STEP_MS = 80;
const ITEM_DELAY_MS = 300;

let privacyTimer = 0;
let opener = null;
let townWasInert = [];
let running = [];

const tabs = [...privacyPanel.querySelectorAll('[role="tab"]')];

const play = (element, keyframes, options) => {
  const animation = element.animate(keyframes, options);
  running.push(animation);
  return animation;
};

const stopAnimations = () => {
  for (const animation of running) animation.cancel();
  running = [];
};

const selectTab = name => {
  for (const tab of tabs) {
    const on = tab.dataset.fane === name;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    query(`#${tab.getAttribute('aria-controls')}`).hidden = !on;
  }
};

const switchTab = (name, focus = false) => {
  selectTab(name);
  if (!reducedMotion)
    privacyPanel.querySelector('.tekst:not([hidden])').animate(
      [
        { opacity: 0, translate: '0 8px' },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  if (focus) tabs.find(tab => tab.dataset.fane === name)?.focus();
};

const revealItems = () => {
  const groups = [
    [privacyHeading],
    [privacyPanel.querySelector('.ingress')],
    [privacyPanel.querySelector('.valg')],
    [privacyPanel.querySelector('.faner')],
    [
      privacyPanel.querySelector('.tekst:not([hidden])'),
      privacyPanel.querySelector('.dato'),
      privacyPanel.querySelector('.vilkaar'),
    ],
  ];
  groups.forEach((items, step) => {
    for (const item of items)
      play(
        item,
        [
          { opacity: 0, translate: '0 8px' },
          { opacity: 1, translate: '0 0' },
        ],
        {
          duration: ITEM_MS,
          delay: ITEM_DELAY_MS + step * ITEM_STEP_MS,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
          fill: 'backwards',
        },
      );
  });
};

const openPrivacy = (tab = 'privatliv') => {
  if (state.privacyOpen) return switchTab(tab);
  clearTimeout(privacyTimer);
  stopAnimations();
  const active = document.activeElement;
  opener =
    active instanceof HTMLElement && active !== document.body && !privacyPanel.contains(active)
      ? active
      : privacyButton;
  selectTab(tab);
  refreshChoice();
  state.privacyOpen = true;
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
    clearTimeout(state.phaseTimer);
    root.classList.remove('tab-in', 'tabbed');
    root.classList.add('tab-out');
    flySign(false);
    state.phaseTimer = setTimeout(() => root.classList.remove('tab-out'), 1700);
  }
  privacyButton.setAttribute('aria-expanded', 'true');
  townWasInert = town.map(part => part.inert);
  for (const part of town) part.inert = true;
  privacyPanel.setAttribute('role', 'dialog');
  privacyPanel.setAttribute('aria-modal', 'true');
  privacyPanel.classList.toggle('in', !reducedMotion);
  privacyPanel.scrollTop = 0;
  sheetLayer.hidden = false;
  privacyPanel.hidden = false;
  root.classList.remove('privat-ud');
  root.classList.add('privat-ind');
  sheetLayer.getBoundingClientRect();
  sheetLayer.classList.add('dim');
  if (reducedMotion)
    play(sheetLayer, [{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, fill: 'backwards' });
  else {
    play(privacyPanel, [{ translate: '0 100%' }, { translate: '0 0' }], {
      duration: RISE_MS,
      easing: RISE_EASING,
      fill: 'backwards',
    });
    revealItems();
  }
  privacyHeading.focus({ preventScroll: true });
};

const returnFocus = target => giveFocus(target, state.privacyByKeyboard);

export const closePrivacy = () => {
  if (!state.privacyOpen) return;
  state.privacyOpen = false;
  clearTimeout(privacyTimer);
  const from = getComputedStyle(privacyPanel).translate;
  stopAnimations();
  privacyButton.setAttribute('aria-expanded', 'false');
  root.classList.add('privat-ud');
  sheetLayer.classList.remove('dim');
  const finish = () => {
    stopAnimations();
    sheetLayer.hidden = true;
    privacyPanel.hidden = true;
    privacyPanel.classList.remove('in');
    town.forEach((part, at) => {
      part.inert = townWasInert[at];
    });
    root.classList.remove('privat-ind', 'privat-ud');
    const target = opener?.isConnected && !opener.inert ? opener : privacyButton;
    returnFocus(target);
    if (document.activeElement !== target) returnFocus(privacyButton);
    opener = null;
  };
  if (reducedMotion) {
    play(sheetLayer, [{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' });
    privacyTimer = setTimeout(finish, FADE_MS);
  } else {
    play(privacyPanel, [{ translate: from === 'none' ? '0 0' : from }, { translate: '0 100%' }], {
      duration: FALL_MS,
      easing: FALL_EASING,
      fill: 'forwards',
    });
    privacyTimer = setTimeout(finish, FALL_MS);
  }
};

export const openPolicy = tab => {
  state.privacyByKeyboard = false;
  openPrivacy(tab);
};

export function setupPrivacy() {
  sheetLayer.className = 'privat-lag';
  sheetLayer.hidden = true;
  sheetLayer.append(privacyPanel);
  document.body.append(sheetLayer);
  sheetLayer.addEventListener('click', e => {
    if (e.target === sheetLayer && wideSheet.matches) closePrivacy();
  });
  privacyButton.addEventListener('click', e => {
    state.privacyByKeyboard = !e.detail;
    openPrivacy();
  });
  query('.retur').addEventListener('click', closePrivacy);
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
}
