export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

export const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
