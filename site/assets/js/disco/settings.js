export const DISCO_SECONDS = 10;

export const DISCO_COLORS = [
  [255, 62, 165],
  [46, 230, 255],
  [182, 255, 59],
  [255, 213, 74],
  [155, 92, 255],
  [255, 138, 31],
];

export const toRgba = (color, alpha = 1) =>
  `rgba(${color[0]},${color[1]},${color[2]},${alpha.toFixed(3)})`;
