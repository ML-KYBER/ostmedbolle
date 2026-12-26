import { easeOut } from '../assets/js/core/easing.js';
import { byId } from '../assets/js/core/elements.js';
import { fill, reducedMotion } from './dom.js';
import { kr, kroner } from './format.js';

const countUp = (target, value) => {
  if (reducedMotion.matches) {
    target.textContent = kr(value);
    return;
  }
  const start = performance.now();
  const frame = now => {
    const f = Math.min(1, (now - start) / 1100);
    target.textContent = f < 1 ? `${Math.round(value * easeOut(f))}\u00a0kr.` : kr(value);
    if (f < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};

export const renderHero = facts => {
  countUp(byId('typisk'), facts.typical);
  const { cheapest, dearest } = facts;
  fill(
    byId('spaend'),
    `Halvdelen af de ${facts.n} boller kostede mellem `,
    ['b', `${kroner(facts.q1)} og ${kr(facts.q3)}`],
    ' Den billigste kostede ',
    ['b', kr(cheapest.pris)],
    ` hos ${cheapest.navn}, ${cheapest.by}. Den dyreste kostede `,
    ['b', kr(dearest.pris)],
    ` hos ${dearest.navn}, ${dearest.by}.`,
  );
};
