import { consentWords, createConsentCard, loadStyle } from './consent-card.js';
import { forgetEvents, post, sendFirstView, sendView, setupStats, track } from './consent-stats.js';
import {
  consented,
  consentRecord,
  markConsentShown,
  refusedByBrowser,
  saveConsent,
  shownThisSession,
  storedConsent,
  whereNoHolds,
} from './consent-store.js';

const RECORD = '/api/samtykke.php';
const LOOK_AGAIN_MS = 500;

const HOW_IT_STOPS =
  'Vil du stoppe det, så slet data fra ostmedbolle.dk i browserens indstillinger. Dine navne og rekorder her forsvinder\u00a0også.';
const NOT_KEPT = {
  tab: `Din browser kan ikke gemme dit nej, så det gælder kun i denne fane. I andre faner og ved dit næste besøg tæller vi dig stadig med. ${HOW_IT_STOPS}`,
  page: `Din browser kan ikke gemme dit nej, så det gælder kun på den side, du er på nu. Åbner du noget andet på ostmedbolle.dk, tæller vi dig stadig med, også i andre faner og ved dit næste besøg. ${HOW_IT_STOPS}`,
};

const settings = {
  page: null,
  framed: false,
  calm: () => true,
  policy: null,
  choice: null,
  presenter: null,
};

let parts = null;
let asking = false;
let opener = null;
let keyboardUse = false;
let closing = 0;
let held = false;

const dateText = new Intl.DateTimeFormat('da-DK', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export { consentWords, markConsentShown, track };

export const consentPending = () => held || Boolean(parts && asking && !parts.card.hidden);

export const consentChoice = () => (refusedByBrowser() ? 'nej' : (storedConsent()?.valg ?? null));

export const answerConsent = valg => choose(valg);

export const holdConsent = on => {
  held = on;
};

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

function whenIdle(act) {
  const run = () =>
    'requestIdleCallback' in window
      ? requestIdleCallback(act, { timeout: 4000 })
      : setTimeout(act, 1500);
  if (document.prerendering) document.addEventListener('prerenderingchange', run, { once: true });
  else if (document.readyState === 'complete') run();
  else addEventListener('load', run, { once: true });
}

function createCard() {
  parts = createConsentCard(settings.page);
  const { card, buttons, closer, more } = parts;
  for (const button of buttons.children)
    button.addEventListener('click', event => choose(button.dataset.valg, event.detail === 0));
  closer.addEventListener('click', event => hide(event.detail === 0));
  more.addEventListener('click', event => {
    if (!settings.policy) return;
    event.preventDefault();
    if (!asking) hide();
    settings.policy('cookies');
  });
  card.addEventListener('keydown', event => {
    if (event.key === 'Tab') keyboardUse = true;
    if (event.key === 'Escape' && !asking) hide(keyboardUse);
  });
  document.body.prepend(card);
}

function describe() {
  if (refusedByBrowser())
    return {
      valg: null,
      blocked: true,
      line: 'Din browser beder om ikke at blive talt med, så vi tæller dig ikke med.',
    };
  const value = storedConsent();
  const where = whereNoHolds();
  if (where) return { valg: 'nej', blocked: false, line: NOT_KEPT[where] };
  const line = value ? `Du sagde ${value.valg} den ${dateText.format(value.tid)}.` : '';
  return { valg: value?.valg, blocked: false, line };
}

function mark(group, valg) {
  for (const button of group.querySelectorAll('[data-valg]'))
    button.setAttribute('aria-pressed', String(button.dataset.valg === valg));
}

function refresh() {
  const { valg, blocked, line } = describe();
  const { status, buttons, closer } = parts;
  status.textContent = line;
  status.hidden = asking || !line;
  buttons.hidden = blocked;
  closer.hidden = asking;
  mark(buttons, asking ? null : valg);
}

function refreshChoice() {
  const { choice } = settings;
  if (!choice) return;
  const { valg, blocked, line } = describe();
  choice.querySelector('.valg-status').textContent =
    line || 'Du har ikke svaret endnu, så vi tæller dig ikke med.';
  choice.querySelector('.valg-knapper').hidden = blocked;
  mark(choice, valg);
}

async function show(ask, from = null) {
  await loadStyle();
  if (!parts) createCard();
  const { card } = parts;
  closing++;
  asking = ask;
  opener = from;
  refresh();
  card.classList.remove('vent', 'ud');
  card.inert = false;
  card.hidden = false;
  if (ask) watchCalm();
  else card.focus({ preventScroll: true });
}

function hide(keyboard = false) {
  const card = parts?.card;
  if (!card || card.hidden || card.classList.contains('ud')) return;
  asking = false;
  const back = keyboard && opener?.isConnected ? opener : null;
  opener = null;
  const token = ++closing;
  const done = () => {
    if (token !== closing) return;
    card.classList.remove('ud');
    card.hidden = true;
    back?.focus({ preventScroll: true });
  };
  if (reduced()) return done();
  card.classList.add('ud');
  setTimeout(done, 340);
}

function watchCalm() {
  const { card } = parts;
  const tick = () => {
    if (!asking || card.hidden) return;
    const quiet = settings.calm();
    card.classList.toggle('vent', !quiet);
    card.inert = !quiet;
    setTimeout(tick, LOOK_AGAIN_MS);
  };
  tick();
}

function agree(before) {
  if (before?.valg !== 'ja' || !before.id) {
    const id = randomId();
    saveConsent('ja', id);
    post(RECORD, consentRecord(id, 'ja'));
  }
  sendFirstView();
}

function decline(before) {
  if (before?.valg === 'ja' && before.id) post(RECORD, consentRecord(before.id, 'nej'));
  if (before?.valg !== 'nej' || whereNoHolds()) saveConsent('nej');
  forgetEvents();
}

function choose(valg, keyboard = false) {
  const before = storedConsent();
  if (valg === 'ja') agree(before);
  else decline(before);
  if (parts && whereNoHolds()) {
    asking = false;
    refresh();
  } else hide(keyboard);
  refreshChoice();
}

export function openConsent(from = null) {
  show(false, from);
}

export function openConsentPolicy() {
  if (!settings.policy) return false;
  settings.policy('cookies');
  return true;
}

const isAnswered = () => Boolean(storedConsent()) || refusedByBrowser() || shownThisSession();

function askWhenCalm() {
  if (isAnswered()) return;
  if (!settings.calm()) return setTimeout(askWhenCalm, LOOK_AGAIN_MS);
  markConsentShown();
  if (settings.presenter) settings.presenter();
  else show(true);
}

export function setupConsent(options = {}) {
  Object.assign(settings, options);
  const { page, framed, choice } = settings;
  for (const button of choice?.querySelectorAll('[data-valg]') ?? [])
    button.addEventListener('click', () => choose(button.dataset.valg));
  refreshChoice();
  for (const control of document.querySelectorAll('[data-samtykke]'))
    control.addEventListener('click', event => {
      event.preventDefault();
      keyboardUse = event.detail === 0;
      openConsent(control);
    });
  setupStats(framed ? null : page);
  if (framed) return;
  if (consented()) whenIdle(() => sendView());
  else if (!isAnswered()) whenIdle(askWhenCalm);
}
