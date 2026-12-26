import { storage } from '../../assets/js/core/storage.js';

const KEY = 'bmo-taarn-rekord';

const readRecord = () => {
  const seconds = Number.parseFloat(storage.get(KEY));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
};

export const keepRecord = seconds => {
  const before = readRecord();
  const best = before === null || seconds < before;
  if (best) storage.set(KEY, String(seconds));
  return { best, before };
};

export const secondsText = seconds => seconds.toFixed(1).replace('.', ',');
