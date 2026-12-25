import { disco } from '../core/state.js';
import { DISCO_SECONDS, INK, reducedMotion } from '../core/config.js';

const SVG = 'http://www.w3.org/2000/svg';

const shape = (name, attributes) => {
  const el = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return el;
};

const lens = (x, y, width, height) =>
  `M${x},${y}h${width}q1,${height * 0.55} -${width * 0.28},${height}h-${width * 0.44}q-${width * 0.29},-${height * 0.45} -${width * 0.28},-${height}z`;

const glasses = (name, size, x, y, unit) => {
  const svg = shape('svg', {
      class: `${name} disko-briller`,
      viewBox: `0 0 ${size} ${size}`,
      'aria-hidden': 'true',
    }),
    pair = shape('g', {});
  pair.append(
    shape('path', {
      d: lens(x - unit * 1.12, y, unit, unit * 0.66) + lens(x + unit * 0.12, y, unit, unit * 0.66),
      fill: INK,
      stroke: INK,
      'stroke-width': 3,
      'stroke-linejoin': 'round',
    }),
    shape('path', {
      d: `M${x - unit * 1.2},${y}H${x + unit * 1.2}`,
      stroke: INK,
      'stroke-width': 4.6,
      'stroke-linecap': 'round',
    }),
    shape('path', {
      d: `M${x - unit * 0.86},${y + unit * 0.4}l${unit * 0.26},-${unit * 0.26}M${x + unit * 0.38},${y + unit * 0.4}l${unit * 0.26},-${unit * 0.26}`,
      stroke: '#FF9AC8',
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
    }),
  );
  svg.append(pair);
  const gone = { opacity: 0, transform: `translateY(${-unit * 1.6}px)` },
    worn = { opacity: 1, transform: 'none' };
  const move = pair.animate(
    reducedMotion
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }]
      : [
          gone,
          { ...gone, offset: 0.06, easing: 'cubic-bezier(.3,1.5,.5,1)' },
          { ...worn, offset: 0.11 },
          { ...worn, offset: 0.91, easing: 'ease-in' },
          { ...gone, offset: 0.95 },
          gone,
        ],
    { duration: DISCO_SECONDS * 1000, fill: 'both' },
  );
  move.startTime = disco.t0;
  return svg;
};

export function createShades(sky) {
  const sun = sky.querySelector('.sol'),
    moon = sky.querySelector('.maane'),
    sunglasses = glasses('sol', 120, 60, 47, 26),
    moonglasses = glasses('maane', 100, 25, 38, 17);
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
