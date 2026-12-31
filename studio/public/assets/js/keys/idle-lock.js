import { state, subscribe } from '../core/state.js';
import { lock } from './e2e-keys.js';
import { isAsking } from './lock-reasons.js';

const IDLE_MS = 5 * 60 * 1000;
const SIGNS_OF_LIFE = ['pointerdown', 'keydown', 'input', 'wheel', 'touchmove'];

let last = 0;
let timer = null;

const holdsKeys = () => !state.locked || isAsking();

function check() {
  clearTimeout(timer);
  if (!holdsKeys()) return;
  const left = last + IDLE_MS - Date.now();
  if (left > 0) {
    timer = setTimeout(check, left);
    return;
  }
  // A field that is left is saved the usual way, and that takes the key.
  document.activeElement?.blur();
  lock('stille');
}

/** A phone sleeps through its timers, so the time is looked at before a touch counts. */
function onLife() {
  if (Date.now() - last >= IDLE_MS) check();
  last = Date.now();
}

/** Forgets the keys when nobody has touched Studio for five minutes. What is written stays. */
export function startIdleLock() {
  for (const kind of SIGNS_OF_LIFE) {
    window.addEventListener(kind, onLife, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', check);
  subscribe((current, patch) => {
    if (!('locked' in patch) || !holdsKeys()) return;
    last = Date.now();
    check();
  });
}
