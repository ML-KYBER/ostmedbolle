import { makeSvg } from '../../assets/js/core/elements.js';
import { el } from '../cards/dom.js';
import { PAGE, QUAY } from '../game/lines.js';
import { leaveStop } from './input.js';
import { BOUNDS } from './set.js';

const TAP = 200;

const arrow = (side, path) =>
  el(
    'button',
    { type: 'button', class: `gade-pil ${side}` },
    makeSvg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, makeSvg('path', { d: path })),
  );

const follow = (button, direction, { nav, quiet, blocked, walking }) => {
  let pointer = null;
  let downAt = 0;
  const up = event => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (event.type === 'pointerup' && performance.now() - downAt < TAP) walking.step(direction);
    else walking.release();
  };
  button.addEventListener('pointerdown', event => {
    if (quiet() || event.button !== 0 || blocked()) return;
    pointer = event.pointerId;
    downAt = performance.now();
    button.setPointerCapture(pointer);
    walking.hold(direction);
  });
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture'])
    button.addEventListener(kind, up);
  // A click leaves no focus behind, on the arrow or on a stop, so Enter goes in where he stands.
  button.addEventListener('mousedown', event => {
    event.preventDefault();
    leaveStop(nav);
  });
  button.addEventListener('contextmenu', event => event.preventDefault());
  button.addEventListener('click', event => {
    if ((quiet() || event.detail === 0) && !blocked()) walking.step(direction);
  });
};

/** The two round arrows of the street. */
export const createArrows = (root, hands) => {
  const back = arrow('venstre', 'M15 5l-7 7 7 7');
  const onwards = arrow('hoejre', 'M9 5l7 7-7 7');
  onwards.setAttribute('aria-label', QUAY.onwards);
  follow(back, -1, hands);
  follow(onwards, 1, hands);
  root.append(back, onwards);
  let atSign = null;
  let atEnd = null;

  return x => {
    const signNow = hands.walking.atSign();
    const endNow = x >= BOUNDS.walkTo - 1;
    if (signNow !== atSign) back.setAttribute('aria-label', signNow ? PAGE.back : QUAY.back);
    if (endNow !== atEnd) onwards.classList.toggle('skjult', endNow);
    atSign = signNow;
    atEnd = endNow;
  };
};
