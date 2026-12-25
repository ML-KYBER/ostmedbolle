import { clamp } from '../core/utils.js';

export const CLOSED = 'Havnen er lukket, så længe politiet er her.';

const make = (tag, className, text = '') => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  return el;
};

export function createHarbourHint(section, walker) {
  const tag = make('div', 'by-vink havn-vink');
  tag.setAttribute('aria-hidden', 'true');

  const write = closed => {
    const touch = matchMedia('(hover: none)').matches;
    const key = `${closed}|${touch}`;
    if (tag.dataset.key === key) return;
    tag.dataset.key = key;
    tag.classList.toggle('lukket', closed);
    tag.replaceChildren(
      ...(closed || touch ? [] : [make('kbd', 'tast bred', 'Enter')]),
      make('span', '', closed ? CLOSED : 'Havnen'),
    );
  };

  const place = () => {
    const view = section.getBoundingClientRect();
    const man = walker.getBoundingClientRect();
    const middle = man.left + man.width / 2 - view.left;
    const x = clamp(middle - tag.offsetWidth / 2, 8, view.width - tag.offsetWidth - 8);
    tag.style.setProperty('--x', `${x.toFixed(0)}px`);
    tag.style.setProperty('--y', `${(man.top - view.top - tag.offsetHeight - 10).toFixed(0)}px`);
    tag.style.setProperty('--hale', `${(middle - x).toFixed(0)}px`);
    tag.dataset.side = 'is-down';
  };

  return (visible, closed) => {
    if (visible && !tag.isConnected) {
      section.append(tag);
      void tag.offsetWidth;
    }
    tag.classList.toggle('vist', visible);
    if (!visible) return;
    write(closed);
    place();
  };
}
