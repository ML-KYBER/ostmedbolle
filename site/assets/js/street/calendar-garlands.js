import { COLORS, drawing, line, make, place, tint } from './calendar-draw.js';
import { clearOfDoors, crosses, meets } from './calendar-measures.js';

const sagOf = (measures, from, wide) => {
  const { house, blocks, signs } = measures;
  const least = Math.min(Math.max(wide * 0.04, 8), house * 0.07);
  const steps = Math.ceil(wide / 6);
  const search = inTheWay => {
    for (let sag = least; sag <= house * 0.24; sag += 1) {
      const hanging = Array.from({ length: steps + 1 }, (_, i) => [
        from.x + (wide * i) / steps,
        from.y + 4 * sag * (i / steps) * (1 - i / steps),
      ]);
      if (!crosses(inTheWay, hanging)) return sag;
    }
    return 0;
  };
  return search(blocks) || search(signs) || least;
};

export const mast = (street, measures, lamp) => {
  const height = measures.house * 0.27;
  const svg = drawing(street, 'kal-stang', 12, 100);
  line(svg, 'M6,100L6,6', { 'stroke-width': 3, 'stroke-linecap': 'round' });
  make(
    'circle',
    { cx: 6, cy: 5, r: 4, fill: COLORS[1], stroke: 'var(--blaek)', 'stroke-width': 2 },
    svg,
  );
  place(svg, [lamp.x - 6, lamp.top - height + 4, 12, height + 4]);
  return { x: lamp.x, y: lamp.top - height + 5 };
};

export const curls = (street, measures, point) =>
  [-9, 0, 9].forEach((offset, i) => {
    const length = measures.house * (0.16 + i * 0.05);
    const left = point.x - 12 + offset;
    if (meets(measures.bubbles, left, point.y, point.x + 12 + offset, point.y + length)) return;
    const svg = drawing(street, 'kal-krusning', 24, length);
    const waves = Array.from(
      { length: Math.ceil(length / 14) },
      (_, k) => `q${k % 2 ? -7 : 7},7 0,14`,
    );
    const d = `M12,0${waves.join('')}`;
    line(svg, d, { 'stroke-width': 6.4, 'stroke-linecap': 'round' });
    line(svg, d, { stroke: COLORS[(i + 1) % 4], 'stroke-width': 3.2, 'stroke-linecap': 'round' });
    place(svg, [left, point.y, 24, length]);
  });

export const hangRope = (street, measures, from, to) => {
  const wide = to.x - from.x;
  const sag = sagOf(measures, from, wide);
  const high = sag + measures.house * 0.12;
  const svg = drawing(street, 'kal-snor', wide, high);
  line(svg, `M0,0Q${wide / 2},${sag * 2} ${wide},0`, { 'stroke-width': 2.4 });
  place(svg, [from.x, from.y, wide, high]);
  return { svg, from, wide, sag, at: t => [t * wide, 4 * sag * t * (1 - t)] };
};

export const flags = (art, measures, { svg, from, wide, sag, at }) => {
  const size = measures.house * 0.07;
  const count = Math.max(2, Math.floor(wide / (measures.house * 0.12)));
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const [x, y] = at(t);
    const left = from.x + x - size / 2;
    const top = from.y + y;
    const slope = (Math.atan2(8 * (0.5 - t) * sag, wide) * 180) / Math.PI;
    if (
      !clearOfDoors(measures, from.x + x, size / 2) ||
      meets(measures.blocks, left, top, from.x + x + size / 2, top + size * 1.33)
    )
      continue;
    const flag = make(
      'use',
      {
        href: `${art}#wimpel`,
        width: size,
        height: size * 1.33,
        transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(-slope).toFixed(1)}) translate(${(-size / 2).toFixed(1)} 0)`,
      },
      svg,
    );
    tint(flag, COLORS[i % 4]);
  }
};

export const buns = (art, measures, { svg, from, wide, at }) => {
  const size = measures.house * 0.13;
  const count = Math.max(1, Math.floor(wide / (measures.house * 0.2)));
  for (let i = 1; i <= count; i++) {
    const [x, y] = at(i / (count + 1));
    const middle = from.x + x;
    const top = from.y + y + 2;
    if (
      !clearOfDoors(measures, middle, size / 2 + 4) ||
      meets(measures.blocks, middle - size / 2, top, middle + size / 2, top + size * 0.85)
    )
      continue;
    make(
      'use',
      {
        href: `${art}#fastelavnsbolle`,
        width: size,
        height: size * 0.85,
        transform: `translate(${(x - size / 2).toFixed(1)} ${(y + 2).toFixed(1)})`,
      },
      svg,
    );
  }
};
