import { symbolUse } from '../game/art.js';
import { PAGE, QUAY } from '../game/lines.js';
import { makeSvg } from '../../assets/js/core/elements.js';
import { el } from '../cards/dom.js';
import { BOUNDS, SIGN } from './set.js';

export const STOPS = [
  { id: 'by', at: BOUNDS.sign, x: SIGN.x, y: SIGN.y, width: SIGN.width, height: SIGN.height },
  { id: 'tavle', at: 940, x: 828, y: 484, width: 224, height: 240 },
  { id: 'baadhus', at: 1240, x: 1085, y: 300, width: 350, height: 424 },
  { id: 'kaptajn', at: 1392, x: 1436, y: 560, width: 128, height: 164 },
  { id: 'jolle', at: BOUNDS.walkTo, x: 1575, y: 520, width: 265, height: 270 },
];

const NEAR = 85;
const TAG_AT = 750;
const TAG_ABOVE = 496;

export const nearStop = x =>
  STOPS.map(stop => ({ stop, away: Math.abs(x - stop.at) }))
    .filter(entry => entry.away < NEAR)
    .sort((a, b) => a.away - b.away)[0]?.stop ?? null;

const signpost = () =>
  el(
    'div',
    { class: 'ting kaj-vejviser' },
    makeSvg(
      'svg',
      { viewBox: `0 0 ${SIGN.width} ${SIGN.height}` },
      makeSvg('path', { class: 'stolpe', d: 'M92,176V64H114V176' }),
      makeSvg('path', {
        class: 'skilt',
        d: 'M5,44L40,13Q112,9 182,14Q187,45 182,77Q112,82 40,78Z',
      }),
      makeSvg('path', { class: 'aare', d: 'M52,66h34M140,24h28M100,120v30' }),
      makeSvg('circle', { cx: 44, cy: 46, r: 3.4 }),
    ),
    el('span', {}, PAGE.town),
  );

export const createStops = (world, view, { layer, onChoose, onFocus }) => {
  const sign = signpost();
  layer.append(sign);
  view.put(sign, SIGN);
  const nav = el('nav', { class: 'kaj-stop', 'aria-label': PAGE.quay });
  const buttons = new Map();
  for (const stop of STOPS) {
    const button = el(
      'button',
      {
        type: 'button',
        class: `kaj-ting stop-${stop.id}`,
        'aria-label': QUAY.stops[stop.id],
        onclick: () => onChoose(stop),
        onfocus: () => button.matches(':focus-visible') && onFocus(stop),
        onblur: () => onFocus(null),
      },
      el('span', { class: 'kaj-maerke' }, QUAY.stops[stop.id]),
    );
    const tag = stop.id === 'by' ? TAG_ABOVE : TAG_AT;
    button.querySelector('.kaj-maerke').style.top = `calc(${tag - stop.y} * var(--s))`;
    buttons.set(stop.id, button);
    nav.append(button);
    view.put(button, stop);
  }
  world.append(nav);

  let lit = null;
  return {
    nav,
    buttons,
    light(stop) {
      if (stop === lit) return false;
      if (lit) buttons.get(lit.id).classList.remove('naer');
      if (stop) buttons.get(stop.id).classList.add('naer');
      sign.classList.toggle('naer', stop?.id === 'by');
      lit = stop;
      return true;
    },
  };
};

export const poseOf = (node, sheet, id) => {
  const use = node.querySelector('use');
  const href = symbolUse(sheet, id).querySelector('use').getAttribute('href');
  if (use.getAttribute('href') !== href) use.setAttribute('href', href);
};
