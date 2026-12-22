import { STEER, WHAT_NOW } from '../game/lines.js';
import { openCard } from './card.js';
import { button, el } from './dom.js';

const toggle = (on, [yes, no], onChange) => {
  let now = on;
  const node = button('', () => {
    now = !now;
    show();
    onChange?.(now);
  });
  const show = () => {
    node.textContent = now ? yes : no;
    node.setAttribute('aria-pressed', String(now));
  };
  show();
  return node;
};

export function openWhatNow({ goal, calm, night, onCourse, onCalm, onNight } = {}) {
  return openCard({
    title: WHAT_NOW.title,
    className: 'blad-smal blad-hvadnu',
    build: (body, close) => {
      body.append(el('p', { class: 'stor' }, goal?.short ?? ''), el('p', {}, goal?.how ?? ''));
      if (goal && goal.x !== null && goal.x !== undefined)
        body.append(
          button(
            WHAT_NOW.course,
            () => {
              close();
              onCourse?.(goal);
            },
            'kn-ost kn-bred',
          ),
        );
      const touch = matchMedia('(pointer: coarse)').matches;
      body.append(
        el('h3', {}, WHAT_NOW.steer),
        el(
          'ul',
          { class: 'punkter' },
          ...[touch ? STEER.touch : STEER.mouse, STEER.horn, STEER.look, STEER.chart].map(line =>
            el('li', {}, line),
          ),
        ),
        el(
          'div',
          { class: 'raekke' },
          toggle(calm, [WHAT_NOW.calmOn, WHAT_NOW.calmOff], onCalm),
          toggle(night, [WHAT_NOW.nightOn, WHAT_NOW.nightOff], onNight),
          button(WHAT_NOW.close, () => close()),
        ),
      );
    },
  });
}
