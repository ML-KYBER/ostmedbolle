const KEY = 'bmo-samtykke';
const SHOWN = 'bmo-samtykke-vist';
const VERSION = 1;
const VALID_MS = 365 * 86400000;
const STAT = '/api/stat.php';
const RECORD = '/api/samtykke.php';
const EVENTS = ['kort', 'sang', 'quiz', 'disco', 'spil-fang', 'spil-slange', 'spil-ost', 'spil-vende', 'spil-brud'];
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
let queue = [];
let viewSent = false;
let styled = null;

const dateText = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });

const signal = () =>
  navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';

function stored() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const age = Date.now() - value?.tid;
    if (value?.v === VERSION && (value.valg === 'ja' || value.valg === 'nej') && age >= -86400000 && age < VALID_MS)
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

export const consentPending = () => Boolean(card && asking && !card.hidden);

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
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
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
  const run = () => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 1500));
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

function loadStyle() {
  styled ??= new Promise(resolve => {
    const link = el('link', { rel: 'stylesheet', href: '/assets/samtykke.css?v=1' });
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
  const yes = el('button', { type: 'button', class: 'samtykke-valg', 'data-valg': 'ja' }, 'Ja tak');
  const no = el('button', { type: 'button', class: 'samtykke-valg', 'data-valg': 'nej' }, 'Nej tak');
  buttons.append(yes, no);
  const more = el('a', { class: 'samtykke-mere', href: '/#privatliv' }, 'Læs mere');
  closer = el('button', { type: 'button', class: 'samtykke-luk', hidden: '' }, 'Luk');
  const foot = el('div', { class: 'samtykke-fod' });
  foot.append(more, closer);
  card.append(el('h2', { id: 'samtykke-titel' }, 'Må vi tælle med?'), el('p', { class: 'samtykke-tekst' }, TEXT), status, buttons, foot);
  yes.addEventListener('click', () => choose('ja'));
  no.addEventListener('click', () => choose('nej'));
  closer.addEventListener('click', hide);
  more.addEventListener('click', event => {
    const policy = location.pathname === '/' ? document.querySelector('.mini .pol') : null;
    if (!policy) return;
    event.preventDefault();
    if (!asking) hide();
    policy.click();
    setTimeout(
      () =>
        document.querySelector('#privat-statistik')?.scrollIntoView({
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          block: 'start',
        }),
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900,
    );
  });
  card.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !asking) hide();
  });
  document.body.prepend(card);
}

function refresh() {
  const value = stored();
  const blocked = signal();
  let line = '';
  if (blocked) line = 'Din browser beder om ikke at blive talt med, så vi tæller dig ikke med.';
  else if (value) line = `Du sagde ${value.valg} den ${dateText.format(value.tid)}.`;
  status.textContent = line;
  status.hidden = asking || !line;
  buttons.hidden = blocked;
  closer.hidden = asking;
  for (const button of buttons.querySelectorAll('button'))
    button.setAttribute('aria-pressed', String(!asking && !blocked && value?.valg === button.dataset.valg));
}

async function show(ask, from = null) {
  await loadStyle();
  if (!card) build();
  asking = ask;
  opener = from;
  refresh();
  card.classList.remove('vent');
  card.inert = false;
  card.hidden = false;
  if (!ask) card.focus({ preventScroll: true });
  if (ask) watchCalm();
}

function hide() {
  if (!card || card.hidden) return;
  card.hidden = true;
  asking = false;
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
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

function choose(valg) {
  const before = stored();
  if (valg === 'ja') {
    if (before?.valg !== 'ja' || !before.id) {
      const id = randomId();
      save({ v: VERSION, valg: 'ja', tid: Date.now(), id });
      post(RECORD, { id, valg: 'ja', v: VERSION });
    }
    if (!viewSent) sendView();
  } else {
    if (before?.valg === 'ja' && before.id) post(RECORD, { id: before.id, valg: 'nej', v: VERSION });
    if (before?.valg !== 'nej') save({ v: VERSION, valg: 'nej', tid: Date.now() });
    queue = [];
  }
  hide();
}

export function openConsent(from = null) {
  show(false, from);
}

function askWhenCalm() {
  const wait = () => {
    if (stored() || signal()) return;
    if (!calm()) return setTimeout(wait, 500);
    try {
      sessionStorage.setItem(SHOWN, '1');
    } catch {}
    show(true);
  };
  whenIdle(wait);
}

export function setupConsent(options = {}) {
  page = options.page ?? null;
  framed = Boolean(options.framed);
  if (options.calm) calm = options.calm;
  for (const control of document.querySelectorAll('[data-samtykke]'))
    control.addEventListener('click', event => {
      event.preventDefault();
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
