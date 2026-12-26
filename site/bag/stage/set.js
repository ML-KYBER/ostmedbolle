import { clamp } from '../../assets/js/core/numbers.js';
import { daylight, ramp } from './daylight.js';
import { CLOCK, DIAL, PAGES } from './set-plan.js';
import { createSetPicture } from './set-picture.js';
import { makeSvg } from '../../assets/js/core/elements.js';
import { use } from './svg.js';

const SUN_BEAM = 'M198,430L412,376L720,800L350,800Z';
const SUN_CORE = 'M236,426L366,392L560,800L420,800Z';
const MORNING_ENDS = 0.46;

const layer = name =>
  makeSvg('svg', { class: name, 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid slice' });

const sunGradient = () => {
  const defs = makeSvg('defs');
  const gradient = makeSvg('linearGradient', { id: 'bageri-sol', x1: 0, y1: 0, x2: 0, y2: 1 });
  gradient.append(
    makeSvg('stop', { offset: 0, 'stop-color': '#FFF6C8', 'stop-opacity': 0.95 }),
    makeSvg('stop', { offset: 1, 'stop-color': '#FFD27A', 'stop-opacity': 0.3 }),
  );
  defs.append(gradient);
  return defs;
};

const createHands = () => ({
  hour: use('ur-time'),
  minute: use('ur-minut'),
  dial: use('ovn-viser'),
});

const createSunlight = () => ({
  warm: makeSvg('rect', { ...PAGES.room, fill: '#FFB35C', opacity: 0 }),
  beam: makeSvg('path', { d: SUN_BEAM, fill: 'url(#bageri-sol)', opacity: 0 }),
  core: makeSvg('path', { d: SUN_CORE, fill: '#FFF6C8', opacity: 0 }),
});

const turnAt = (element, spot, degrees) =>
  element.setAttribute('transform', `translate(${spot.x} ${spot.y}) rotate(${degrees})`);

export const createSet = root => {
  const back = layer('bageri-bag');
  const front = layer('bageri-for');
  const hands = createHands();
  const sun = createSunlight();
  const values = new Map();

  back.append(
    use('rum-bag'),
    hands.hour,
    hands.minute,
    hands.dial,
    makeSvg('g', { class: 'bager figur' }),
    use('rum-midt'),
    makeSvg('g', { class: 'laerling figur' }),
    use('braet'),
  );
  front.append(use('rum-for'), sunGradient(), sun.warm, sun.beam, sun.core);
  root.append(back, front);

  const put = (name, value) => {
    values.set(name, String(value));
    root.style.setProperty(`--${name}`, value);
  };

  const dawn = amount => {
    const level = clamp(amount, 0, 1);
    const morning = ramp(level, 0, MORNING_ENDS);
    sun.beam.setAttribute('opacity', (0.6 * morning).toFixed(3));
    sun.core.setAttribute('opacity', (0.22 * morning).toFixed(3));
    sun.warm.setAttribute('opacity', (0.12 * ramp(level, 0.1, 0.6)).toFixed(3));
    for (const [name, value] of Object.entries(daylight(level))) put(name, value);
    turnAt(hands.hour, CLOCK, (5 + 2 * level) * 30);
    turnAt(hands.minute, CLOCK, (level * 720) % 360);
  };

  const heat = amount => {
    const share = clamp(amount, 0, 1);
    put('varme', share.toFixed(3));
    turnAt(hands.dial, DIAL, -120 + 240 * share);
  };

  dawn(0);
  heat(0);

  return {
    front,
    frame: ({ x, y, width, height }) => {
      const box = [x, y, width, height].map(value => value.toFixed(2)).join(' ');
      back.setAttribute('viewBox', box);
      front.setAttribute('viewBox', box);
    },
    dawn,
    heat,
    pan: amount => put('pande', clamp(amount, 0, 1).toFixed(3)),
    raster: createSetPicture([back, front], values),
    dispose: () => {
      back.remove();
      front.remove();
    },
  };
};
