import { h } from '../core/dom.js';
import { number } from '../core/format.js';

const BUN_ART = '/assets/art/bun-1.svg';
const COUNT = 6;
const KEY_STEPS = {
  ArrowRight: 0.5,
  ArrowUp: 0.5,
  ArrowLeft: -0.5,
  ArrowDown: -0.5,
  PageUp: 1,
  PageDown: -1,
};

function tapValue(current, bun) {
  if (current === bun) return bun - 0.5;
  if (current === bun - 0.5) return bun === 1 ? 0 : bun;
  return bun;
}

function shown(value) {
  return number(value, Number.isInteger(value) ? 0 : 1);
}

export function bunRating({ label, value, onChange }) {
  let current = Number.isFinite(value) ? value : null;
  const output = h('output', { 'aria-hidden': 'true' });
  const buns = Array.from({ length: COUNT }, () =>
    h('span.b', h('img', { src: BUN_ART, alt: '' }), h('img', { src: BUN_ART, alt: '' })),
  );
  const slider = h(
    'div.boller',
    {
      role: 'slider',
      tabindex: 0,
      'aria-label': label,
      'aria-valuemin': 0,
      'aria-orientation': 'horizontal',
    },
    buns,
  );

  function paint() {
    const level = current ?? 0;
    buns.forEach((bun, index) =>
      bun.style.setProperty('--f', String(Math.max(0, Math.min(1, level - index)))),
    );
    slider.setAttribute('aria-valuenow', String(level));
    slider.setAttribute('aria-valuemax', String(Math.max(COUNT, level)));
    slider.setAttribute('aria-valuetext', current === null ? 'Ikke sat' : `${shown(level)} af 6`);
    output.textContent = current === null ? '–' : shown(level);
  }

  function set(next) {
    if (next === current) return;
    current = next;
    paint();
    onChange?.(current);
  }

  function nearestBun(x) {
    let best = 0;
    let distance = Infinity;
    buns.forEach((bun, index) => {
      const rect = bun.getBoundingClientRect();
      const gap = Math.abs(rect.left + rect.width / 2 - x);
      if (gap < distance) {
        distance = gap;
        best = index;
      }
    });
    return best + 1;
  }

  slider.addEventListener('click', event => {
    const own = event.target instanceof Element ? event.target.closest('.b') : null;
    const bun = own ? buns.indexOf(own) + 1 : nearestBun(event.clientX);
    set(tapValue(current, bun));
  });

  slider.addEventListener('keydown', event => {
    const level = current ?? 0;
    let next = null;
    if (event.key in KEY_STEPS) next = level + KEY_STEPS[event.key];
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = COUNT;
    if (next === null) return;
    event.preventDefault();
    set(Math.max(0, Math.min(level > COUNT ? level : COUNT, next)));
  });

  paint();
  return h('div.karakter', h('div.karakter-top', h('b', label), output), slider);
}
