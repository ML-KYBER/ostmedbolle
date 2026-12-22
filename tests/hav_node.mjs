import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const site = file => pathToFileURL(path.join(here, '..', 'site', file)).href;

let ok = 0,
  fail = 0;
export const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
export const same = (name, got, want) =>
  check(name, JSON.stringify(got) === JSON.stringify(want), `${JSON.stringify(got)}`);

export const box = new Map();
globalThis.localStorage = {
  getItem: key => (box.has(key) ? box.get(key) : null),
  setItem: (key, value) => box.set(key, String(value)),
  removeItem: key => box.delete(key),
};
globalThis.document = new EventTarget();
const tabs = [];
globalThis.addEventListener = (type, listener) => type === 'storage' && tabs.push(listener);

export const { REWARDS, GOODS, HATS_EARNED, PLAIN } = await import(site('havet/game/economy.js'));
export const { PLACES, MISSIONS, SIXES, SEA, distance, placeOf } = await import(
  site('havet/game/places.js')
);
export const { FACTS } = await import(site('havet/game/facts.js'));
export const { GOALS } = await import(site('havet/game/lines.js'));
export const daily = await import(site('havet/game/daily.js'));
export const bank = await import(site('assets/js/cheese-bank.js'));
export const hats = await import(site('assets/js/hats.js'));

export const state = await import(site('havet/game/state.js'));
export const goal = await import(site('havet/game/goal.js'));

export const load = (saved, cheese = 0) => {
  box.clear();
  box.set('bmo-ostebank', String(cheese));
  if (saved !== undefined)
    box.set('bmo-hav', typeof saved === 'string' ? saved : JSON.stringify(saved));
  for (const listener of tabs) listener({ key: null });
  return state;
};

export const finish = () => {
  console.log(`${ok} ok, ${fail} fail`);
  process.exit(fail ? 1 : 0);
};
