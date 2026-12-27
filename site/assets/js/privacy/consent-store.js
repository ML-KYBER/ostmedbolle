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
let latestNo = null;
let isSaving = null;

const savedConsent = () => {
  const value = storage.read(KEY);
  return isValid(value) ? value : null;
};

const noInTab = () => {
  const value = tabStorage.read(KEY);
  return isValid(value) && value.valg === 'nej' ? value : null;
};

export const storedConsent = () => unsavedNo ?? noInTab() ?? savedConsent();

const isIn = (box, value) => {
  const found = box.read(KEY);
  return found?.valg === value.valg && found.tid === value.tid;
};

const save = value => {
  storage.write(KEY, value);
  const isSaved = isIn(storage, value);
  isSaving = isSaved || null;
  return isSaved;
};

/** A no that cannot be saved takes an older yes away, and holds in this tab or at least on this page. */
const saveNo = no => {
  if (save(no)) {
    unsavedNo = null;
    tabStorage.remove(KEY);
    return;
  }
  storage.remove(KEY);
  tabStorage.write(KEY, no);
  unsavedNo = isIn(tabStorage, no) ? null : no;
};

export function saveConsent(answer, id) {
  const value = { v: VERSION, valg: answer, tid: Date.now(), id };
  latestNo = answer === 'nej' ? value : null;
  if (latestNo) return saveNo(value);
  unsavedNo = null;
  tabStorage.remove(KEY);
  save(value);
}

const keepNo = () => {
  const unsaved = unsavedNo ?? noInTab();
  const no = unsaved ?? latestNo;
  const saved = savedConsent();
  if (!no || saved?.tid >= no.tid) return;
  if (unsaved || saved) saveNo(no);
};

/** Saves a no as soon as the browser takes it, and again when another tab writes its older yes over it. */
export function watchNo() {
  keepNo();
  addEventListener('pagehide', keepNo);
  addEventListener('pageshow', event => {
    if (event.persisted) isSaving = null;
  });
  addEventListener('storage', event => {
    if (event.key === KEY) keepNo();
  });
}

// The same record with a space after it, and then as it was: no new key, and nothing is left behind.
const canSave = () => {
  const text = storage.get(KEY);
  storage.set(KEY, `${text} `);
  if (storage.get(KEY) !== `${text} `) return false;
  storage.set(KEY, text);
  return storage.get(KEY) === text;
};

/** True when the browser neither saves the no nor lets go of the yes before it. */
export const isOldYesLeft = () => storedConsent()?.valg === 'nej' && savedConsent()?.valg === 'ja';

export const consentRecord = (id, answer) => ({ id, valg: answer, v: VERSION });

/** A yes counts only in a browser that could also save a no. It is tried once each time a page is shown. */
export const consented = () =>
  !refusedByBrowser() && storedConsent()?.valg === 'ja' && (isSaving ??= canSave());

export const markConsentShown = () => tabStorage.set(SHOWN, '1');

export const shownThisSession = () => Boolean(tabStorage.get(SHOWN));
