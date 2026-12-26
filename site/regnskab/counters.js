import { clamp } from '../assets/js/core/numbers.js';
import { easeOut } from '../assets/js/core/easing.js';
import { animated } from './elements.js';

const COUNT_MS = 1500;
const counters = new WeakMap();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export const counter = (className, target, format, delay, tilt) => {
  const element = animated('p', className, format(target), delay, tilt);
  counters.set(element, { target, format, delay });
  return element;
};

const countUp = (element, stillShown) => {
  const { target, format, delay } = counters.get(element);
  if (reducedMotion.matches) {
    element.textContent = format(target);
    return;
  }
  const start = performance.now() + delay * 500 + 250;
  element.textContent = format(0);
  const frame = now => {
    if (!stillShown()) return;
    const progress = clamp((now - start) / COUNT_MS, 0, 1);
    element.textContent = progress === 1 ? format(target) : format(target * easeOut(progress));
    if (progress < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};

export const startCounters = (slide, stillShown) => {
  slide.querySelectorAll('.ind').forEach(element => {
    if (counters.has(element)) countUp(element, stillShown);
  });
};
