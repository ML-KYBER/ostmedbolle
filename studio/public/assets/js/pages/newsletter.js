import { h, icon } from '../core/dom.js';
import { get } from '../core/api-client.js';
import { clock, date, number } from '../core/format.js';

const INTRO = 'Dem, der har skrevet sig op på ostmedbolle.dk.';

function item(person) {
  const when = new Date(person.tid * 1000);
  return h(
    'li',
    h(
      'div.rad',
      h(
        'span.tekst',
        person.navn ? h('span.navn', person.navn) : h('span.navn.uden', 'Uden navn'),
        h('span.sub', person.email),
      ),
      h(
        'time.tid',
        { datetime: when.toISOString() },
        h('b', date(when)),
        h('small', clock(person.tid)),
      ),
    ),
  );
}

export function mount(root) {
  let alive = true;
  const list = h('ul.raekker');
  const card = h('div.kort', { hidden: true }, list);
  const emptyText = h('p', { role: 'status' });
  const empty = h(
    'div.kort.tom-kort',
    { hidden: true },
    h('img', { src: '/assets/art/bun-4.svg', alt: '', width: 200, height: 142 }),
    emptyText,
  );
  const count = h('p.sub', 'Henter listen.');
  const retry = h(
    'button.btn.lille.papir',
    { type: 'button', hidden: true, onclick: load },
    'Prøv igen',
  );

  function paintEmpty(text) {
    list.replaceChildren();
    emptyText.textContent = text;
    card.hidden = true;
    empty.hidden = false;
  }

  async function load() {
    retry.hidden = true;
    try {
      const { tilmeldte } = await get('nyhedsbrev');
      if (!alive) return;
      count.textContent =
        tilmeldte.length === 0
          ? INTRO
          : tilmeldte.length === 1
            ? '1 på listen.'
            : `${number(tilmeldte.length)} på listen, nyeste først.`;
      if (tilmeldte.length === 0) paintEmpty('Ingen har skrevet sig op endnu.');
      else {
        list.replaceChildren(...tilmeldte.map(item));
        card.hidden = false;
        empty.hidden = true;
      }
    } catch (error) {
      if (!alive) return;
      count.textContent = INTRO;
      paintEmpty('Listen kunne ikke hentes.');
      retry.hidden = false;
    }
  }

  root.append(
    h('header.top.kun', h('a.rund', { href: '#mere', 'aria-label': 'Tilbage' }, icon('tilbage'))),
    h('h1', 'Nyhedsbrev'),
    count,
    h(
      'div.stak.papir-liste.nyhed-liste',
      card,
      empty,
      retry,
      h(
        'p.note',
        icon('laas', 's'),
        'Listen er kun til nyhedsbrevet. Man afmelder sig med linket i sin mail.',
      ),
    ),
  );
  load();

  return () => {
    alive = false;
  };
}
