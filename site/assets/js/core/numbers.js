export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export const roundTo = (value, decimals) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

/** Smallest first, for dates and other text as well as numbers. */
export const inOrder = (a, b) => {
  if (a < b) return -1;
  return a > b ? 1 : 0;
};

/** Null when there is nothing to take the mean of. */
export const mean = values =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

export const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
