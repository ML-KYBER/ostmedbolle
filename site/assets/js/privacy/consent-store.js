import { storage, tabStorage } from '../core/storage.js';

const KEY = 'bmo-samtykke';
const TRIAL = 'bmo-samtykke-proeve';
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
let isYesLost = false;

const savedConsent = () => {
  const value = storage.read(KEY);
  return isValid(value) ? value : null;
};

const noInTab = () => {
  const value = tabStorage.read(KEY);
  return isValid(value) && value.valg === 'nej' ? value : null;
};

const heldNo = () => unsavedNo ?? noInTab();

export const storedConsent = () => heldNo() ?? savedConsent();

const isIn = (box, value) => {
  const found = box.read(KEY);
  return found?.valg === value.valg && found.tid === value.tid;
};

const save = value => {
  storage.write(KEY, value);
  return isIn(storage, value);
};

const letGoOfNo = () => {
  unsavedNo = null;
  tabStorage.remove(KEY);
};

/** A no that cannot be saved takes an older yes away, and holds in this tab or at least on this page. */
const saveNo = no => {
  if (save(no)) return letGoOfNo();
  storage.remove(KEY);
  tabStorage.write(KEY, no);
  unsavedNo = isIn(tabStorage, no) ? null : no;
};

export function saveConsent(answer, id) {
  // Later than the answer before it, also when the clock has been set back.
  const tid = Math.max(Date.now(), (storedConsent()?.tid ?? 0) + 1);
  const value = { v: VERSION, valg: answer, tid, id };
  isYesLost = false;
  if (answer === 'nej') return saveNo(value);
  letGoOfNo();
  isYesLost = !save(value);
}

/** True when the visitor said yes on this page and the browser saved nothing. */
export const isYesForgotten = () => isYesLost && !storedConsent();

const keepNo = () => {
  const no = heldNo();
  if (!no) return;
  if (savedConsent()?.tid > no.tid) letGoOfNo();
  else saveNo(no);
};

/**
 * Saves a no that only the tab or the page holds as soon as the browser takes it, unless a newer answer is saved.
 * Any storage event can mean that saving works again, such as the trial of another tab.
 */
export function watchNo(onChange) {
  const keep = event => {
    const wasHeld = Boolean(heldNo());
    keepNo();
    if (event.key === KEY || (wasHeld && !heldNo())) onChange();
  };
  keepNo();
  for (const type of ['storage', 'visibilitychange', 'pageshow', 'pagehide'])
    addEventListener(type, keep);
}

// A key of its own, so a tab with an old copy cannot write over an answer. New text each time, so one left behind proves nothing.
const canSave = () => {
  const text = String(Math.random());
  storage.set(TRIAL, text);
  const isSaved = storage.get(TRIAL) === text;
  storage.remove(TRIAL);
  return isSaved;
};

/** True when the browser neither saves the no nor lets go of the yes before it. */
export const isOldYesLeft = () => storedConsent()?.valg === 'nej' && savedConsent()?.valg === 'ja';

export const consentRecord = (id, answer) => ({ id, valg: answer, v: VERSION });

export const saidYes = () => !refusedByBrowser() && storedConsent()?.valg === 'ja';

/** A yes counts only in a browser that could also save a no, so that is tried each time something is sent. */
export const consented = () => saidYes() && canSave();

export const markConsentShown = () => tabStorage.set(SHOWN, '1');

export const shownThisSession = () => Boolean(tabStorage.get(SHOWN));
