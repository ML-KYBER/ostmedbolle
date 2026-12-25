import { helmet, jetFlame } from './gear.js';
import { leg, lowestFoot } from './legs.js';
import { FEET, GROUND, HIP, ORANGE, ORANGE_DARK, SCALE, num, seeded } from './paint.js';

const HIPS = [
  [HIP[0] - 8, HIP[1]],
  [HIP[0] + 6, HIP[1]],
];

export const bodyDrop = (legs, lift) =>
  GROUND - Math.max(...legs.map(([thigh, bend], i) => lowestFoot(HIPS[i], thigh, bend))) - lift;

export const figure = ({
  lean,
  legs,
  mood = 'look',
  lift = 0,
  flame = null,
  cracked = false,
  turn = 0,
  bun,
}) => {
  const r = seeded(73);
  const dy = bodyDrop(legs, lift);
  const legsSvg = legs
    .map(([thigh, bend], i) => leg(r, HIPS[i], thigh, bend, i === 0 ? ORANGE_DARK : ORANGE))
    .join('');
  const body = `<g transform="rotate(${lean} ${HIP[0]} ${HIP[1]})">${flame === null ? '' : jetFlame(flame)}${helmet(mood, { cracked, bun })}</g>`;
  const inner = `<g transform="translate(0 ${num(dy)})">${legsSvg}${body}</g>`;
  const placed = `<g transform="translate(${num(FEET[0] - HIP[0] * SCALE)} ${num(FEET[1] - GROUND * SCALE)}) scale(${SCALE})">${inner}</g>`;
  return turn ? `<g transform="rotate(${turn} 70 74)">${placed}</g>` : placed;
};
