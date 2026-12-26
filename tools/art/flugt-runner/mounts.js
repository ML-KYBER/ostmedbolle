import * as art from '../street.js';
import { bodyDrop } from './figure.js';
import { FEET, GROUND, HIP, SCALE, rad } from './paint.js';
import { poses } from './poses.js';

export const crownMount = ({ lean, legs, lift = 0, turn = 0 }) => {
  const dy = bodyDrop(legs, lift);
  const turnLean = rad(lean);
  const [cx, cy] = [70 - HIP[0], 24 - HIP[1]];
  const kx = HIP[0] + cx * Math.cos(turnLean) - cy * Math.sin(turnLean);
  const ky = HIP[1] + cx * Math.sin(turnLean) + cy * Math.cos(turnLean) + dy;
  let x = FEET[0] - HIP[0] * SCALE + kx * SCALE;
  let y = FEET[1] - GROUND * SCALE + ky * SCALE;
  if (turn) {
    const a = rad(turn);
    const [ox, oy] = [x - 70, y - 74];
    [x, y] = [70 + ox * Math.cos(a) - oy * Math.sin(a), 74 + ox * Math.sin(a) + oy * Math.cos(a)];
  }
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r: lean + turn };
};

export const mounts = poses.map(frame => [frame.name, crownMount(frame.pose)]);

const HAT_CELL = { x: 5, y: -50, w: 0.91, h: 0.84 };
const HAT_CELLS = {
  sydvest: { x: -2, y: -30, w: 1.02, h: 1.2 },
  dykker: { x: 0, y: -14, w: 1.02, h: 1.1 },
  maage: { x: 0, y: -60, w: 0.94, h: 0.84 },
};
const TURNED = new Set(['nisse', 'sydvest']);

export const hats = [...art.HATS, ...art.SEA_HATS].map(hat => {
  const cell = HAT_CELLS[hat.id] || HAT_CELL;
  return {
    name: `hat-${hat.id}`,
    w: cell.w,
    h: cell.h,
    ax: Math.round((70 - cell.x) * SCALE * 10) / 10,
    ay: Math.round((24 - cell.y) * SCALE * 10) / 10,
    draw: () =>
      `<g transform="scale(${SCALE}) translate(${-cell.x} ${-cell.y})">${
        TURNED.has(hat.id) ? `<g transform="matrix(-1 0 0 1 140 0)">${hat.draw()}</g>` : hat.draw()
      }</g>`,
  };
});
