import { clamp } from '../../assets/js/core/numbers.js';

const SKIN_STOPS = [
  [0, [239, 224, 189]],
  [0.55, [232, 204, 147]],
  [1, [201, 138, 60]],
  [1.35, [168, 96, 42]],
  [1.7, [116, 64, 28]],
  [2.2, [59, 34, 16]],
  [3, [22, 16, 11]],
];

const DOUGH_SKIN = {
  hvede: [236, 196, 134],
  fuldkorn: [184, 134, 80],
  surdej: [220, 178, 116],
  brioche: [240, 176, 74],
};

const CRUMB = {
  hvede: [242, 223, 178],
  fuldkorn: [201, 160, 106],
  surdej: [236, 213, 162],
  brioche: [247, 215, 122],
};

export const CHEESE_COLOURS = {
  mild: [255, 217, 120],
  lagret: [248, 190, 84],
  ekstra: [238, 168, 62],
  gammel: [222, 140, 44],
  vegansk: [244, 231, 196],
};

export const BUTTER_COLOUR = [255, 229, 138];
export const MELTED_COLOUR = [255, 207, 61];
export const HONEY_COLOUR = [232, 163, 23];
export const JAM_COLOUR = [141, 28, 58];
export const PEPPER_COLOUR = [42, 36, 32];
export const SALT_COLOUR = [250, 248, 244];
export const BOARD_COLOUR = [196, 150, 98];

const byte = value => Math.round(clamp(value, 0, 255));

export const mixRgb = (from, to, share) => from.map((value, i) => value + (to[i] - value) * share);

export const skinColour = (amount, doughId) => {
  const last = SKIN_STOPS.length - 1;
  const clamped = Math.min(amount, SKIN_STOPS[last][0]);
  let index = SKIN_STOPS.findIndex(([at]) => clamped <= at);
  if (index <= 0) index = 1;
  const [fromAt, from] = SKIN_STOPS[index - 1];
  const [toAt, to] = SKIN_STOPS[index];
  const colour = mixRgb(from, to, (clamped - fromAt) / (toAt - fromAt));
  const doughShare = 0.4 * Math.max(0, 1 - amount / 1.2);
  return mixRgb(colour, DOUGH_SKIN[doughId], doughShare);
};

export const crumbColour = (doughId, toasted, amount) => {
  const toastedColour = mixRgb(CRUMB[doughId], [150, 92, 40], 0.65);
  const base = toasted ? toastedColour : CRUMB[doughId];
  return mixRgb(base, [40, 24, 12], clamp((amount - 1.7) / 1.5, 0, 0.9));
};

export const hex = rgb =>
  `#${rgb.map(value => byte(value).toString(16).padStart(2, '0')).join('')}`;

export const css = (rgb, alpha = 1) => `rgba(${rgb.map(byte).join(',')},${alpha})`;

export const shade = (rgb, factor) => rgb.map(v => v * factor);

export const CREAM_COLOUR = [255, 249, 238];
export const BERRY_COLOUR = [176, 30, 72];
export const STEAM_COLOUR = [255, 249, 238];
export const FLOUR_COLOUR = [255, 249, 238];
export const SMOKE_COLOUR = [90, 74, 66];
