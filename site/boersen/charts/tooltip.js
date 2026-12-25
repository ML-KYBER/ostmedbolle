import { addElement } from '../dom.js';

let count = 0;

// A finger has no hover: the first tap on a mark shows its text, the next one follows the link.
const armOnTouch = (mark, showing, show) => {
  mark.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse') return;
    mark.dataset.armed = showing() ? '' : '1';
    show();
  });
  mark.addEventListener('click', event => {
    if (mark.dataset.armed) {
      event.preventDefault();
      mark.dataset.armed = '';
    }
  });
};

export const createTooltip = section => {
  const tip = addElement(section, 'div', 'kurve-tip');
  tip.setAttribute('role', 'tooltip');
  tip.id = `kurve-tip-${count++}`;
  tip.hidden = true;
  let owner = null;
  const hide = () => {
    tip.hidden = true;
    owner?.removeAttribute('aria-describedby');
    owner = null;
  };
  const place = mark => {
    const base = section.getBoundingClientRect();
    const box = mark.getBoundingClientRect();
    const width = tip.offsetWidth;
    const left = box.left - base.left + box.width / 2 - width / 2;
    tip.style.left = `${Math.max(4, Math.min(left, base.width - width - 4))}px`;
    const above = box.top - base.top - tip.offsetHeight - 8;
    tip.style.top = `${above < 0 ? box.bottom - base.top + 8 : above}px`;
  };
  const show = (mark, lines) => {
    tip.replaceChildren();
    lines.forEach((line, index) => addElement(tip, index ? 'span' : 'strong', null, line));
    tip.hidden = false;
    owner?.removeAttribute('aria-describedby');
    owner = mark;
    mark.setAttribute('aria-describedby', tip.id);
    place(mark);
  };
  const bind = (mark, lines) => {
    mark.setAttribute('tabindex', '-1');
    mark.setAttribute('aria-label', lines.join(', '));
    if (mark.localName !== 'a') mark.setAttribute('role', 'img');
    mark.addEventListener('pointerenter', () => show(mark, lines));
    mark.addEventListener('pointerleave', hide);
    mark.addEventListener('focus', () => show(mark, lines));
    mark.addEventListener('blur', hide);
    armOnTouch(
      mark,
      () => owner === mark,
      () => show(mark, lines),
    );
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') hide();
  });
  document.addEventListener('pointerdown', event => {
    if (!section.contains(event.target) || !event.target.closest('.kurve-mark')) hide();
  });
  return { bind, hide };
};
