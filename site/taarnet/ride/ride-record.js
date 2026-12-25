const KEY = 'bmo-taarn-rekord';

export const readRecord = () => {
  try {
    const seconds = Number.parseFloat(localStorage.getItem(KEY));
    return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  } catch {
    return null;
  }
};

export const keepRecord = seconds => {
  const before = readRecord(),
    best = before === null || seconds < before;
  if (best)
    try {
      localStorage.setItem(KEY, String(seconds));
    } catch {
      return { best, before };
    }
  return { best, before };
};

export const secondsText = seconds => seconds.toFixed(1).replace('.', ',');
