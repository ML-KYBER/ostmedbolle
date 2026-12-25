const KEY = 'bmo-samtykke';
const SHOWN = 'bmo-samtykke-vist';
const VERSION = 1;
const VALID_MS = 365 * 86400000;
const STAT = '/api/stat.php';
const RECORD = '/api/samtykke.php';
const EVENTS = [
  'kort',
  'sang',
  'quiz',
  'disco',
  'spil-fang',
  'spil-slange',
  'spil-ost',
  'spil-vende',
  'spil-brud',
  'spil-flugt',
  'sol',
  'flere',
  'kiosk',
];
const MAX_QUEUE = 20;
const TEXT =
  'Vi vil gerne vide, hvor mange der kigger forbi, hvor de kommer fra, og hvad de bruger på siden, for eksempel kortet og spillene. Det bliver kun til tal, som kun holdet bag siden kan læse, og ingen andre får dem. Du kan altid ændre dit valg under Cookies og statistik.';

let page = null;
let framed = false;
let calm = () => true;
let card = null;
let status = null;
let buttons = null;
let closer = null;
let asking = false;
let opener = null;
let keyboardUse = false;
let queue = [];
let viewSent = false;
let styled = null;
let closing = 0;
let policy = null;
let choice = null;
let presenter = null;
let held = false;

export const consentWords = {
  heading: 'Må vi tælle med?',
  body: TEXT,
  yes: 'Ja tak',
  no: 'Nej tak',
  more: 'Læs mere',
  href: '/#cookies',
};

const dateText = new Intl.DateTimeFormat('da-DK', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const signal = () =>
  navigator.globalPrivacyControl === true ||
  navigator.doNotTrack === '1' ||
  window.doNotTrack === '1';

function stored() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const age = Date.now() - value?.tid;
    if (
      value?.v === VERSION &&
      (value.valg === 'ja' || value.valg === 'nej') &&
      age >= -86400000 &&
      age < VALID_MS
    )
      return value;
  } catch {}
  return null;
}

function save(value) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {}
}

export const consented = () => !signal() && stored()?.valg === 'ja';

export const consentPending = () => held || Boolean(card && asking && !card.hidden);

function post(url, body) {
  return fetch(url, {
    method: 'POST',
    keepalive: true,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {});
}

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

function referrerHost() {
  try {
    return document.referrer ? new URL(document.referrer).hostname.toLowerCase() : '';
  } catch {
    return '';
  }
}

function internal(host) {
  const own = location.hostname.toLowerCase();
  const base = own.split('.').slice(-2).join('.');
  return host === own || host === base || host.endsWith(`.${base}`);
}

function sendView(restored = false) {
  if (framed || !page || !consented()) return;
  viewSent = true;
  const type = performance.getEntriesByType?.('navigation')?.[0]?.type ?? 'navigate';
  const host = referrerHost();
  const entry = !restored && type === 'navigate' && !internal(host);
  post(STAT, { side: page, ny: entry, fra: entry ? host : '' });
}

function whenIdle(fn) {
  const run = () =>
    'requestIdleCallback' in window
      ? requestIdleCallback(fn, { timeout: 4000 })
      : setTimeout(fn, 1500);
  if (document.prerendering) document.addEventListener('prerenderingchange', run, { once: true });
  else if (document.readyState === 'complete') run();
  else addEventListener('load', run, { once: true });
}

export function track(name) {
  if (!EVENTS.includes(name) || queue.length >= MAX_QUEUE || !consented()) return;
  queue.push(name);
}

function flush() {
  if (queue.length === 0) return;
  const brug = queue;
  queue = [];
  if (consented()) post(STAT, { brug });
}

function el(tag, attributes = {}, text = '') {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (text) element.textContent = text;
  return element;
}

function cookieIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const edge = document.createElementNS(ns, 'path');
  edge.setAttribute(
    'd',
    'M20.4 12.6A8.5 8.5 0 1 1 11.4 3.6a3 3 0 0 0 3.4 3.4 3 3 0 0 0 3.6 3.6 2.4 2.4 0 0 0 2 2z',
  );
  svg.append(edge);
  for (const [x, y] of [
    [8.8, 10.2],
    [14.6, 14.6],
    [9.4, 15.6],
  ]) {
    const dot = document.createElementNS(ns, 'circle');
    for (const [name, value] of Object.entries({
      cx: x,
      cy: y,
      r: 1,
      fill: 'currentColor',
      stroke: 'none',
    }))
      dot.setAttribute(name, value);
    svg.append(dot);
  }
  return svg;
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function loadStyle() {
  styled ??= new Promise(resolve => {
    const link = el('link', { rel: 'stylesheet', href: '/assets/css/samtykke.css?v=3' });
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
    document.head.append(link);
  });
  return styled;
}

function build() {
  card = el('section', {
    class: 'samtykke',
    'aria-labelledby': 'samtykke-titel',
    'data-side': page ?? '',
    tabindex: '-1',
    hidden: '',
  });
  status = el('p', { class: 'samtykke-status', hidden: '' });
  buttons = el('div', { class: 'samtykke-knapper' });
  const yes = el(
    'button',
    { type: 'button', class: 'samtykke-valg', 'data-valg': 'ja' },
    consentWords.yes,
  );
  const no = el(
    'button',
    { type: 'button', class: 'samtykke-valg', 'data-valg': 'nej' },
    consentWords.no,
  );
  buttons.append(yes, no);
  const more = el('a', { class: 'samtykke-mere', href: consentWords.href }, consentWords.more);
  closer = el(
    'button',
    { type: 'button', class: 'samtykke-luk', 'aria-label': 'Luk', hidden: '' },
    '×',
  );
  const foot = el('div', { class: 'samtykke-fod' });
  foot.append(more);
  const sheet = el('div', { class: 'samtykke-kort' });
  sheet.append(
    el('h2', { id: 'samtykke-titel' }, consentWords.heading),
    el('p', { class: 'samtykke-tekst' }, consentWords.body),
    status,
    foot,
    buttons,
  );
  const badge = el('i', { class: 'samtykke-maerke', 'aria-hidden': 'true' });
  badge.append(cookieIcon());
  card.append(sheet, badge, closer);
  yes.addEventListener('click', event => choose('ja', event.detail === 0));
  no.addEventListener('click', event => choose('nej', event.detail === 0));
  closer.addEventListener('click', event => hide(event.detail === 0));
  more.addEventListener('click', event => {
    if (!policy) return;
    event.preventDefault();
    if (!asking) hide();
    policy('cookies');
  });
  card.addEventListener('keydown', event => {
    if (event.key === 'Tab') keyboardUse = true;
    if (event.key === 'Escape' && !asking) hide(keyboardUse);
  });
  document.body.prepend(card);
}

function describe() {
  const value = stored();
  const blocked = signal();
  let line = '';
  if (blocked) line = 'Din browser beder om ikke at blive talt med, så vi tæller dig ikke med.';
  else if (value) line = `Du sagde ${value.valg} den ${dateText.format(value.tid)}.`;
  return { valg: blocked ? null : value?.valg, blocked, line };
}

function mark(group, valg) {
  for (const button of group.querySelectorAll('[data-valg]'))
    button.setAttribute('aria-pressed', String(button.dataset.valg === valg));
}

function refresh() {
  const { valg, blocked, line } = describe();
  status.textContent = line;
  status.hidden = asking || !line;
  buttons.hidden = blocked;
  closer.hidden = asking;
  mark(buttons, asking ? null : valg);
}

function refreshChoice() {
  if (!choice) return;
  const { valg, blocked, line } = describe();
  choice.querySelector('.valg-status').textContent =
    line || 'Du har ikke svaret endnu, så vi tæller dig ikke med.';
  choice.querySelector('.valg-knapper').hidden = blocked;
  mark(choice, valg);
}

async function show(ask, from = null) {
  await loadStyle();
  if (!card) build();
  closing++;
  asking = ask;
  opener = from;
  refresh();
  card.classList.remove('vent', 'ud');
  card.inert = false;
  card.hidden = false;
  if (!ask) card.focus({ preventScroll: true });
  if (ask) watchCalm();
}

function hide(keyboard = false) {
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
  const tick = () => {
    if (!asking || card.hidden) return;
    const quiet = calm();
    card.classList.toggle('vent', !quiet);
    card.inert = !quiet;
    setTimeout(tick, 500);
  };
  tick();
}

function choose(valg, keyboard = false) {
  const before = stored();
  if (valg === 'ja') {
    if (before?.valg !== 'ja' || !before.id) {
      const id = randomId();
      save({ v: VERSION, valg: 'ja', tid: Date.now(), id });
      post(RECORD, { id, valg: 'ja', v: VERSION });
    }
    if (!viewSent) sendView();
  } else {
    if (before?.valg === 'ja' && before.id)
      post(RECORD, { id: before.id, valg: 'nej', v: VERSION });
    if (before?.valg !== 'nej') save({ v: VERSION, valg: 'nej', tid: Date.now() });
    queue = [];
  }
  hide(keyboard);
  refreshChoice();
}

export function openConsent(from = null) {
  show(false, from);
}

export const consentChoice = () => (signal() ? 'nej' : (stored()?.valg ?? null));

export const answerConsent = valg => choose(valg);

export const holdConsent = on => {
  held = on;
};

export const consentCalm = () => calm();

export const markConsentShown = () => {
  try {
    sessionStorage.setItem(SHOWN, '1');
  } catch {}
};

const shownThisSession = () => {
  try {
    return Boolean(sessionStorage.getItem(SHOWN));
  } catch {
    return false;
  }
};

export function openConsentPolicy() {
  if (!policy) return false;
  policy('cookies');
  return true;
}

function askWhenCalm() {
  const wait = () => {
    if (stored() || signal() || shownThisSession()) return;
    if (!calm()) return setTimeout(wait, 500);
    try {
      sessionStorage.setItem(SHOWN, '1');
    } catch {}
    if (presenter) presenter();
    else show(true);
  };
  whenIdle(wait);
}

export function setupConsent(options = {}) {
  page = options.page ?? null;
  framed = Boolean(options.framed);
  if (options.calm) calm = options.calm;
  policy = options.policy ?? null;
  choice = options.choice ?? null;
  presenter = options.presenter ?? null;
  for (const button of choice?.querySelectorAll('[data-valg]') ?? [])
    button.addEventListener('click', () => choose(button.dataset.valg));
  refreshChoice();
  for (const control of document.querySelectorAll('[data-samtykke]'))
    control.addEventListener('click', event => {
      event.preventDefault();
      keyboardUse = event.detail === 0;
      openConsent(control);
    });
  addEventListener('pagehide', flush);
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
  addEventListener('pageshow', event => {
    if (event.persisted) sendView(true);
  });
  if (framed) return;
  if (consented()) return whenIdle(() => sendView());
  if (signal() || stored()) return;
  try {
    if (sessionStorage.getItem(SHOWN)) return;
  } catch {}
  askWhenCalm();
}
