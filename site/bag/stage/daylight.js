import { clamp } from '../../assets/js/core/numbers.js';
import { hex, mixRgb } from '../bun/colours.js';

const SKY = [
  [0, '#1B2446'],
  [0.4, '#3A3470'],
  [0.7, '#8F6BBF'],
  [1, '#7CC8F2'],
];
const HORIZON = [
  [0, '#2A3765'],
  [0.4, '#8F6BBF'],
  [0.7, '#FF9AC8'],
  [1, '#FFC9A3'],
];
const ROOFS = [
  [0, '#2B2340'],
  [1, '#5A4B73'],
];
const LANTERN = [
  [0, '#FFD84A'],
  [0.7, '#FFD84A'],
  [1, '#FFF3D6'],
];

const channels = colour => [1, 3, 5].map(at => parseInt(colour.slice(at, at + 2), 16));

const colourAt = (stops, level) => {
  const next = Math.max(
    1,
    stops.findIndex(([at]) => level <= at),
  );
  const [fromAt, from] = stops[next - 1];
  const [toAt, to] = stops[next];
  const share = clamp((level - fromAt) / (toAt - fromAt), 0, 1);
  return hex(mixRgb(channels(from), channels(to), share));
};

export const ramp = (level, from, length) => {
  const share = clamp((level - from) / length, 0, 1);
  return share * share * (3 - 2 * share);
};

export const daylight = level => ({
  himmel: colourAt(SKY, level),
  'himmel-lav': colourAt(HORIZON, level),
  tage: colourAt(ROOFS, level),
  lygte: colourAt(LANTERN, level),
  stjerner: (1 - ramp(level, 0, 0.6)).toFixed(3),
  gadelys: (1 - ramp(level, 0.5, 0.4)).toFixed(3),
  sol: ramp(level, 0.45, 0.5).toFixed(3),
  nat: (0.16 - 0.15 * ramp(level, 0, 1)).toFixed(3),
  kegle: (0.18 - 0.1 * ramp(level, 0, 1)).toFixed(3),
});
