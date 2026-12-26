export const randomBetween = (min, max) => min + Math.random() * (max - min);

export const pickRandom = items => items[(Math.random() * items.length) | 0];

export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

export const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export const twoFrames = () =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

export const toRgba = (color, alpha = 1) =>
  `rgba(${color[0]},${color[1]},${color[2]},${alpha.toFixed(3)})`;
