import { make, makeSvg } from '../assets/js/core/elements.js';
import { byId, fill } from './dom.js';

const tip = byId('tip');
let pinned = null;

const hideTip = () => {
  tip.hidden = true;
};

const showTip = (at, title, lines) => {
  fill(
    tip,
    ['b', title],
    ...lines.flatMap(line => [make('br'), document.createTextNode(line)]).slice(1),
  );
  tip.hidden = false;
  const box = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(at.clientX + 14, innerWidth - box.width - 8))}px`;
  tip.style.top = `${at.clientY + 16 + box.height > innerHeight ? at.clientY - box.height - 12 : at.clientY + 16}px`;
};

export const addHit = (group, x, y, { label, title, lines, radius = 10 }) => {
  const target = makeSvg('circle', {
    cx: x,
    cy: y,
    r: radius,
    class: 'hit',
    tabindex: '0',
    role: 'img',
    'aria-label': label,
  });
  const show = event => {
    const box = target.getBoundingClientRect();
    showTip(event.clientX != null ? event : { clientX: box.right, clientY: box.top }, title, lines);
  };
  target.addEventListener('pointerenter', show);
  target.addEventListener('pointermove', show);
  target.addEventListener('pointerleave', hideTip);
  target.showAgain = () => show({});
  target.addEventListener('focus', () => {
    pinned = target;
    target.showAgain();
  });
  target.addEventListener('blur', () => {
    pinned = null;
    hideTip();
  });
  group.append(target);
  return target;
};

addEventListener('scroll', () => (pinned ? pinned.showAgain() : hideTip()), { passive: true });
document.addEventListener('pointerdown', event => {
  if (!event.target.closest?.('.hit')) hideTip();
});
