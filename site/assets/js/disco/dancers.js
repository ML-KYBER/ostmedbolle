import { disco } from '../core/state.js';
import { DISCO_SECONDS } from '../core/config.js';
import { clamp } from '../core/utils.js';

const HALVES = DISCO_SECONDS * 4;

const onTheBeat = pose =>
  Array.from({ length: HALVES + 1 }, (_, half) => {
    const down = half % 2 === 0,
      side = (half >> 1) % 2 ? 1 : -1,
      force = clamp((half - 1) / 3, 0, 1) * clamp((HALVES - 2 - half) / 3, 0, 1);
    return {
      offset: half / HALVES,
      easing: down ? 'cubic-bezier(.2,.7,.4,1)' : 'cubic-bezier(.6,0,.8,.3)',
      transform: pose(down ? force : 0, down ? 0 : force, side),
    };
  });

const MOVES = {
  walker: onTheBeat((low, high) => `translateY(${(-9 * high).toFixed(2)}%)`),
  body: onTheBeat(
    (low, high, side) =>
      `rotate(${(side * 8 * low).toFixed(2)}deg) scale(${(1 + 0.05 * low).toFixed(3)},${(1 - 0.07 * low).toFixed(3)})`,
  ),
  leftLeg: onTheBeat((low, high, side) => `rotate(${(side < 0 ? 34 * high : 0).toFixed(1)}deg)`),
  rightLeg: onTheBeat((low, high, side) => `rotate(${(side > 0 ? -34 * high : 0).toFixed(1)}deg)`),
  figure: onTheBeat(
    (low, high, side) =>
      `translateY(${(-6 * high).toFixed(2)}%) rotate(${(side * 6 * low).toFixed(2)}deg) scale(${(1 + 0.04 * low).toFixed(3)},${(1 - 0.06 * low).toFixed(3)})`,
  ),
  guard: onTheBeat((low, high, side) => `rotate(${(side * 3 * low).toFixed(2)}deg)`),
  prop: onTheBeat(
    (low, high, side) =>
      `rotate(${(side * 4 * low).toFixed(2)}deg) scale(1,${(1 - 0.04 * low).toFixed(3)})`,
  ),
  hop: onTheBeat((low, high) => `translateY(${(-16 * high).toFixed(2)}%)`),
  tag: onTheBeat((low, high, side) => `rotate(${(side * 7 * low).toFixed(2)}deg)`),
  orb: onTheBeat(
    (low, high, side) =>
      `translateY(${(5 * low).toFixed(2)}%) rotate(${(side * 9 * low).toFixed(2)}deg)`,
  ),
  house: onTheBeat((low, high) => `scale(1,${(1 - 0.014 * low + 0.006 * high).toFixed(4)})`),
  offbeat: onTheBeat((low, high) => `scale(1,${(1 + 0.006 * low - 0.012 * high).toFixed(4)})`),
};

export function createDancers(section, view, orbs) {
  const all = selector => [...section.querySelectorAll(selector)],
    running = new Map(),
    cast = [
      ...all('.bollenaut').map(el => [el, 'walker', true]),
      ...all('.bollenaut .krop').map(el => [el, 'body', true]),
      ...all('.bollenaut .ben.v').map(el => [el, 'leftLeg', true]),
      ...all('.bollenaut .ben.h').map(el => [el, 'rightLeg', true]),
      ...orbs.map(el => [el, 'orb', true]),
      ...[...document.querySelectorAll('.logo .fan')].map(el => [el, 'tag', true]),
      ...all('.lulu > svg, .park-ven > svg, .by-figurer svg').map(el => [el, 'figure']),
      ...all('.vogter > svg').map(el => [el, 'guard']),
      ...all('.gade-pynt .pynt').map(el => [el, el.matches('.lygte, .gran') ? 'prop' : 'hop']),
      ...all('.due svg').map(el => [el, 'hop']),
      ...all('.univers-kort > li:not(.park, .skygge, .afgrund)').map((el, i) => [
        el,
        i % 2 ? 'offbeat' : 'house',
      ]),
    ].map(([el, move, always]) => ({ el, move, always, left: 0, right: 0 }));

  const dance = ({ el, move }) => {
    if (running.has(el)) return;
    const animation = el.animate(MOVES[move], {
      duration: DISCO_SECONDS * 1000,
      composite: 'add',
    });
    animation.startTime = disco.t0;
    running.set(el, animation);
  };
  const rest = el => {
    running.get(el)?.cancel();
    running.delete(el);
  };

  const follow = () => {
    for (const dancer of cast) {
      const seen =
        dancer.always ||
        (dancer.right > view.scroll - 80 && dancer.left < view.scroll + view.width + 80);
      if (seen) dance(dancer);
      else rest(dancer.el);
    }
  };

  return {
    fit(box) {
      for (const dancer of cast) {
        if (dancer.always) continue;
        const place = dancer.el.getBoundingClientRect();
        dancer.left = place.left - box.left + view.scroll;
        dancer.right = place.right - box.left + view.scroll;
      }
      follow();
    },
    follow,
    remove() {
      for (const el of [...running.keys()]) rest(el);
    },
  };
}
