import { h, icon } from '../core/dom.js';
import { backToMore, listOrEmpty } from '../core/list-page.js';
import { ApiError, get } from '../core/api-client.js';
import { CHANGED, commit, failureText } from './place-data.js';
import { notify } from '../core/shell.js';
import { publishButton } from '../publish/publish-button.js';

const SOON_DAYS = 7;

export function mount(root) {
  let alive = true;
  const listing = listOrEmpty();
  const message = h('p.besked', { role: 'alert', hidden: true });
  const retry = h(
    'button.btn.lille.papir',
    { type: 'button', hidden: true, onclick: load },
    'Prøv igen',
  );

  function item(thing) {
    const button = h(
      'button.btn.lille.papir',
      {
        type: 'button',
        'aria-label': `Gendan ${thing.navn}`,
        onclick: () => restore(thing, button),
      },
      'Gendan',
    );
    return h(
      'li',
      h(
        'div.rad',
        h(
          `span.dage${thing.dage <= SOON_DAYS ? '.snart' : ''}`,
          h('b', String(thing.dage)),
          h('small', thing.dage === 1 ? 'dag' : 'dage'),
        ),
        h('span.tekst', h('span.navn', thing.navn), h('span.sub', thing.sub)),
        button,
      ),
    );
  }

  async function restore(thing, button) {
    button.disabled = true;
    message.hidden = true;
    try {
      await commit('gendan', { type: thing.type, id: thing.id }, `${thing.navn} er tilbage`);
    } catch (error) {
      button.disabled = false;
      if (error instanceof ApiError && error.status === 404) {
        await load();
        notify('Den ligger ikke længere i papirkurven.');
        return;
      }
      message.textContent = failureText(error);
      message.hidden = false;
    }
  }

  async function load() {
    retry.hidden = true;
    try {
      const { ting } = await get('papirkurv');
      if (!alive) return;
      if (ting.length === 0) listing.say('Papirkurven er tom.');
      else listing.show(ting.map(item));
    } catch {
      if (!alive) return;
      listing.say('Papirkurven kunne ikke hentes.');
      retry.hidden = false;
    }
  }

  const udgiv = publishButton();
  const onChanged = () => load();
  window.addEventListener(CHANGED, onChanged);

  root.append(
    backToMore(),
    h('header.titel', h('h1', 'Papirkurv'), udgiv.button),
    h('p.sub', 'Slettede ting ligger her i 30 dage. Tallet viser, hvor længe de er her endnu.'),
    h(
      'div.stak.papir-liste',
      listing.card,
      listing.empty,
      message,
      retry,
      h(
        'p.note',
        icon('skjul', 's'),
        'Skjul tager noget af kortet med det samme og kan altid fortrydes. Slet kræver Face ID og ender her.',
      ),
    ),
  );
  load();

  return () => {
    alive = false;
    window.removeEventListener(CHANGED, onChanged);
    udgiv.stop();
  };
}
