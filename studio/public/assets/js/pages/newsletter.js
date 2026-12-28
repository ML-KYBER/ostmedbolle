import { h, icon } from '../core/dom.js';
import { backToMore, listOrEmpty } from '../core/list-page.js';
import { get } from '../core/api-client.js';
import { clock, date, number } from '../core/format.js';

const INTRO = 'Dem, der har skrevet sig op på ostmedbolle.dk og bekræftet det.';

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

function countText(count) {
  if (count === 0) return INTRO;
  return count === 1 ? '1 på listen.' : `${number(count)} på listen, nyeste først.`;
}

export function mount(root) {
  let alive = true;
  const listing = listOrEmpty({ hidden: true });
  const count = h('p.sub', 'Henter listen.');
  const retry = h(
    'button.btn.lille.papir',
    { type: 'button', hidden: true, onclick: load },
    'Prøv igen',
  );

  async function load() {
    retry.hidden = true;
    try {
      const { tilmeldte } = await get('nyhedsbrev');
      if (!alive) return;
      count.textContent = countText(tilmeldte.length);
      if (tilmeldte.length === 0) listing.say('Ingen har bekræftet endnu.');
      else listing.show(tilmeldte.map(item));
    } catch {
      if (!alive) return;
      count.textContent = INTRO;
      listing.say('Listen kunne ikke hentes.');
      retry.hidden = false;
    }
  }

  root.append(
    backToMore(),
    h('h1', 'Nyhedsbrev'),
    count,
    h(
      'div.stak.papir-liste.nyhed-liste',
      listing.card,
      listing.empty,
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
