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
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (isValid(value)) return value;
  } catch {}
  return null;
}

export function saveConsent(valg, id) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: VERSION, valg, tid: Date.now(), id }));
  } catch {}
}

export const consentRecord = (id, valg) => ({ id, valg, v: VERSION });

export const consented = () => !refusedByBrowser() && storedConsent()?.valg === 'ja';

export const markConsentShown = () => {
  try {
    sessionStorage.setItem(SHOWN, '1');
  } catch {}
};

export const shownThisSession = () => {
  try {
    return Boolean(sessionStorage.getItem(SHOWN));
  } catch {
    return false;
  }
};
