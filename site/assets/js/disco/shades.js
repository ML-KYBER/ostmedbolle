import { disco } from '../front/state.js';
import { INK, reducedMotion } from '../front/config.js';
import { DISCO_SECONDS } from './settings.js';
import { makeSvg } from '../core/elements.js';

const lens = (x, y, width, height) =>
  `M${x},${y}h${width}q1,${height * 0.55} -${width * 0.28},${height}h-${width * 0.44}q-${width * 0.29},-${height * 0.45} -${width * 0.28},-${height}z`;

const drawPair = (x, y, unit) => {
  const top = y + unit * 0.4;
  const slant = `l${unit * 0.26},-${unit * 0.26}`;
  const pair = makeSvg('g');
  pair.append(
    makeSvg('path', {
      d: lens(x - unit * 1.12, y, unit, unit * 0.66) + lens(x + unit * 0.12, y, unit, unit * 0.66),
      fill: INK,
      stroke: INK,
      'stroke-width': 3,
      'stroke-linejoin': 'round',
    }),
    makeSvg('path', {
      d: `M${x - unit * 1.2},${y}H${x + unit * 1.2}`,
      stroke: INK,
      'stroke-width': 4.6,
      'stroke-linecap': 'round',
    }),
    makeSvg('path', {
      d: `M${x - unit * 0.86},${top}${slant}M${x + unit * 0.38},${top}${slant}`,
      stroke: '#FF9AC8',
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
    }),
  );
  return pair;
};

const wearing = unit => {
  if (reducedMotion)
    return [
      { opacity: 0 },
      { opacity: 1, offset: 0.12 },
      { opacity: 1, offset: 0.88 },
      { opacity: 0 },
    ];
  const gone = { opacity: 0, transform: `translateY(${-unit * 1.6}px)` };
  const worn = { opacity: 1, transform: 'none' };
  return [
    gone,
    { ...gone, offset: 0.06, easing: 'cubic-bezier(.3,1.5,.5,1)' },
    { ...worn, offset: 0.11 },
    { ...worn, offset: 0.91, easing: 'ease-in' },
    { ...gone, offset: 0.95 },
    gone,
  ];
};

const glasses = (name, size, x, y, unit) => {
  const svg = makeSvg('svg', {
    class: `${name} disko-briller`,
    viewBox: `0 0 ${size} ${size}`,
    'aria-hidden': 'true',
  });
  const pair = drawPair(x, y, unit);
  svg.append(pair);
  const move = pair.animate(wearing(unit), { duration: DISCO_SECONDS * 1000, fill: 'both' });
  move.startTime = disco.t0;
  return svg;
};

export function createShades(sky) {
  const sun = sky.querySelector('.sol');
  const moon = sky.querySelector('.maane');
  const sunglasses = glasses('sol', 120, 60, 47, 26);
  const moonglasses = glasses('maane', 100, 25, 38, 17);
  sun.after(sunglasses);
  moon.after(moonglasses);
  return {
    list: [sun, sunglasses, moon, moonglasses],
    remove() {
      sunglasses.remove();
      moonglasses.remove();
    },
  };
}
