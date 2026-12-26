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

export function storedConsent() {
  const value = storage.read(KEY);
  return isValid(value) ? value : null;
}

export function saveConsent(answer, id) {
  storage.write(KEY, { v: VERSION, valg: answer, tid: Date.now(), id });
}

export const consentRecord = (id, answer) => ({ id, valg: answer, v: VERSION });

export const consented = () => !refusedByBrowser() && storedConsent()?.valg === 'ja';

export const markConsentShown = () => tabStorage.set(SHOWN, '1');

export const shownThisSession = () => Boolean(tabStorage.get(SHOWN));
