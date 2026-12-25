import { drawing, line, place } from './calendar-draw.js';
import { crosses, meets } from './calendar-measures.js';

const NUDGES = Array.from({ length: 9 }, (_, i) => Math.ceil(i / 2) * 6 * (i % 2 ? 1 : -1));

const along = ([x1, y1], [x2, y2]) => {
  const steps = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 6));
  return Array.from({ length: steps + 1 }, (_, i) => [
    x1 + ((x2 - x1) * i) / steps,
    y1 + ((y2 - y1) * i) / steps,
  ]);
};

const barrelSpot = (measures, from, to) => {
  const { house, gaps, signs, blocks } = measures;
  const size = house * 0.22;
  const top = Math.min(from.y, to.y) + house * 0.07;
  const middle = (from.x + to.x) / 2;
  const between = gaps
    .filter(gap => gap > from.x && gap < to.x)
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
  const fits = x => {
    const knot = [x, top + house * 0.065];
    const ropes = [...along([from.x, from.y], knot), ...along(knot, [to.x, to.y])];
    if (crosses(signs, ropes)) return false;
    const high = top + house * 0.02;
    return !meets(blocks, x - size / 2, high, x + size / 2, high + size * 1.25);
  };
  for (const gap of between)
    for (const nudge of NUDGES) if (fits(gap + nudge)) return { x: gap + nudge };
  return between.length ? { x: between[0], bare: true } : null;
};

export const pickBarrel = (measures, points) => {
  const first = Math.min(1, points.length - 2);
  const order = [first, ...points.slice(0, -1).keys()].filter(
    (index, i, all) => index >= 0 && all.indexOf(index) === i,
  );
  const hung = order
    .map(index => ({ index, spot: barrelSpot(measures, points[index], points[index + 1]) }))
    .filter(({ spot }) => spot);
  return hung.find(({ spot }) => !spot.bare) || hung[0] || {};
};

export const hangBarrel = ({ street, icon }, { house }, from, to, x) => {
  const size = house * 0.22;
  const top = Math.min(from.y, to.y) + house * 0.07;
  const width = to.x - from.x;
  const ropes = drawing(street, 'kal-snor', width, house * 0.1);
  line(
    ropes,
    `M0,${from.y - top + house * 0.01}L${x - from.x},${house * 0.075}L${width},${to.y - top + house * 0.01}`,
    { 'stroke-width': 2.4, 'stroke-linejoin': 'round' },
  );
  place(ropes, [from.x, top - house * 0.01, width, house * 0.1]);
  const barrel = icon(street, 'tonde', 'kal-ting kal-tonde');
  place(barrel, [x - size / 2, top + house * 0.02, size, size * 1.25]);
};
