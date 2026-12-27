import { consented, saidYes } from './consent-store.js';

const STAT = '/api/stat.php';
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

let page = null;
let queue = [];
let viewSent = false;

export function post(url, body) {
  return fetch(url, {
    method: 'POST',
    keepalive: true,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {});
}

function referrerHost() {
  try {
    return document.referrer ? new URL(document.referrer).hostname.toLowerCase() : '';
  } catch {
    return '';
  }
}

function isOurs(host) {
  const own = location.hostname.toLowerCase();
  const base = own.split('.').slice(-2).join('.');
  return host === own || host === base || host.endsWith(`.${base}`);
}

export function sendView(restored = false) {
  if (!page || !consented()) return;
  viewSent = true;
  const type = performance.getEntriesByType?.('navigation')?.[0]?.type ?? 'navigate';
  const host = referrerHost();
  const entry = !restored && type === 'navigate' && !isOurs(host);
  post(STAT, { side: page, ny: entry, fra: entry ? host : '' });
}

export const sendFirstView = () => {
  if (!viewSent) sendView();
};

export function track(name) {
  if (!EVENTS.includes(name) || queue.length >= MAX_QUEUE || !saidYes()) return;
  queue.push(name);
}

export const forgetEvents = () => {
  queue = [];
};

function flush() {
  if (queue.length === 0) return;
  const events = queue;
  queue = [];
  if (consented()) post(STAT, { brug: events });
}

export function setupStats(countedPage) {
  page = countedPage;
  addEventListener('pagehide', flush);
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
  addEventListener('pageshow', event => {
    if (event.persisted) sendView(true);
  });
}
