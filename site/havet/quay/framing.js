import { el } from '../cards/dom.js';
import { FIGURE } from './hero.js';
import { GROUND, HORIZON } from './set.js';

const FORMS = {
  wide: { below: 0.2, end: 1400 },
  tall: { below: 0.274, end: 1675 },
};

/** The buttons along the top of the window, in pixels. */
const BAR = 64;

/** How wide the figure is in the street, in a window of this size. */
const figureInStreet = () => {
  const rule = el('i', { class: 'maalestok' });
  document.body.append(rule);
  const { width } = rule.getBoundingClientRect();
  rule.remove();
  return width;
};

/**
 * What a window shows of the quay, in the quay's own measure and from the distance of the street.
 * `x` is the middle of the picture when the camera stands at the boat.
 */
export const frameOf = ({ width, height }, figure = figureInStreet()) => {
  const tall = width < height * 0.8;
  const { below, end } = tall ? FORMS.tall : FORMS.wide;
  const scale = figure / FIGURE.width;
  const high = height / scale;
  const top = GROUND - (1 - below) * high;
  const roof = top + BAR / scale;
  const middle = top + high / 2;
  return { tall, scale, width: width / scale, height: high, top, roof, middle, x: end };
};

/** What hangs in the sky spreads over all of it: `high` is 0 at the buttons and 1 at the horizon. */
export const topOf = ({ y, high, height }, { roof }) =>
  high === undefined ? y : Math.max(roof, roof + high * (HORIZON - roof) - height / 2);
