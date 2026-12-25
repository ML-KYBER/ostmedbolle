import { storage } from '../core/utils.js';

const BANK = 'bmo-ostebank';
const EATEN = 'bmo-by-ost';
const LIMIT = 999999999;

const eaten = () => {
  try {
    const list = JSON.parse(storage.get(EATEN));
    return Array.isArray(list)
      ? new Set(list.filter(key => typeof key === 'string' && /^(gate|g\d+)$/.test(key))).size
      : 0;
  } catch (error) {
    return 0;
  }
};

const valid = raw => typeof raw === 'string' && /^\d{1,9}$/.test(raw);

export function cheeseBank() {
  const raw = storage.get(BANK);
  if (valid(raw)) return Number(raw);
  const start = eaten();
  if (raw === null) storage.set(BANK, String(start));
  return start;
}

const announce = (change, source) =>
  document.dispatchEvent(
    new CustomEvent('ost:skift', { detail: { bank: cheeseBank(), change, source } }),
  );

const whole = count => (Number.isInteger(count) && count > 0 ? count : 0);

export function addCheese(count, source = 'andet') {
  const added = whole(count);
  const before = cheeseBank();
  if (!added) return before;
  const next = Math.min(LIMIT, before + added);
  storage.set(BANK, String(next));
  announce(next - before, source);
  return next;
}

export function spendCheese(count, source = 'sats') {
  const spent = whole(count);
  const before = cheeseBank();
  if (!spent || spent > before) return false;
  storage.set(BANK, String(before - spent));
  announce(-spent, source);
  return true;
}

addEventListener('storage', event => {
  if (event.key === null || event.key === BANK) announce(0, 'fane');
});

cheeseBank();
