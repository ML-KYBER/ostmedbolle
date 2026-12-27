import { storage, tabStorage } from '../core/storage.js';

const KEY = 'bmo-samtykke';
const SHOWN = 'bmo-samtykke-vist';
const VERSION = 1;
const DAY_MS = 86400000;
const VALID_MS = 365 * DAY_MS;

export const refusedByBrowser = () =>
  navigator.globalPrivacyControl === true ||
  navigator.doNotTrack === '1' ||
  window.doNotTrack === '1';

const isValid = value => {
  if (value?.v !== VERSION || !['ja', 'nej'].includes(value.valg)) return false;
  const age = Date.now() - value.tid;
  return age >= -DAY_MS && age < VALID_MS;
};

let unsavedNo = null;

const savedConsent = () => {
  const value = storage.read(KEY);
  return isValid(value) ? value : null;
};

const noInTab = () => {
  const value = tabStorage.read(KEY);
  return isValid(value) && value.valg === 'nej' ? value : null;
};

export const storedConsent = () => unsavedNo ?? noInTab() ?? savedConsent();

/** A no that cannot be saved takes an older yes away, and holds in this tab or at least on this page. */
export function saveConsent(answer, id) {
  const value = { v: VERSION, valg: answer, tid: Date.now(), id };
  const isIn = box => {
    const found = box.read(KEY);
    return found?.valg === answer && found.tid === value.tid;
  };
  unsavedNo = null;
  tabStorage.remove(KEY);
  storage.write(KEY, value);
  if (answer === 'ja' || isIn(storage)) return;
  storage.remove(KEY);
  tabStorage.write(KEY, value);
  if (!isIn(tabStorage)) unsavedNo = value;
}

/** Where a no holds when the browser neither saves it nor lets go of the yes before it. */
export const whereNoHolds = () => {
  if (savedConsent()?.valg !== 'ja') return null;
  if (unsavedNo) return 'page';
  return noInTab() ? 'tab' : null;
};

export const consentRecord = (id, answer) => ({ id, valg: answer, v: VERSION });

export const consented = () => !refusedByBrowser() && storedConsent()?.valg === 'ja';

export const markConsentShown = () => tabStorage.set(SHOWN, '1');

export const shownThisSession = () => Boolean(tabStorage.get(SHOWN));
