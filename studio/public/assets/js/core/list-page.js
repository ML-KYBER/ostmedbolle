import { h, icon } from './dom.js';

export function backToMore() {
  return h(
    'header.top.kun',
    h('a.rund', { href: '#mere', 'aria-label': 'Tilbage' }, icon('tilbage')),
  );
}

export function listOrEmpty({ hidden = false } = {}) {
  const list = h('ul.raekker');
  const card = h('div.kort', { hidden }, list);
  const text = h('p', { role: 'status' });
  const empty = h(
    'div.kort.tom-kort',
    { hidden: true },
    h('img', { src: '/assets/art/bun-4.svg', alt: '', width: 200, height: 142 }),
    text,
  );
  return {
    card,
    empty,
    say(message) {
      list.replaceChildren();
      text.textContent = message;
      card.hidden = true;
      empty.hidden = false;
    },
    show(rows) {
      list.replaceChildren(...rows);
      card.hidden = false;
      empty.hidden = true;
    },
  };
}
