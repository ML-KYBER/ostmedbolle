import { h } from '../core/dom.js';
import { ApiError, get } from '../core/api-client.js';
import { clock, since } from '../core/format.js';
import { chainCode, lineParts } from './log-lines.js';

const PAGE = 20;
const FILTERS = [
  ['alle', 'Alle', ''],
  ['login', 'Login', 'opret,ind,ud,trin'],
  ['aendringer', 'Ændringer', 'ret,skjul,vis,slet,gendan,fortryd,ryd,import'],
  ['udgivelser', 'Udgivelser', 'udgiv'],
  ['noegler', 'Nøgler og adgang', 'noegle,backup,invit,fjern'],
  ['afvist', 'Afvist', 'afvist'],
];

function failureText(error) {
  if (error instanceof ApiError && error.code === 'net') return 'Der er ingen forbindelse.';
  if (error instanceof ApiError && error.status === 429) return 'Prøv igen om lidt.';
  return 'Logbogen kunne ikke hentes.';
}

function lineItem(line) {
  const stamp = new Date(line.tid * 1000);
  return h(
    'li',
    h(
      'time',
      { datetime: stamp.toISOString() },
      h('b', clock(line.tid)),
      h('small', since(line.tid)),
    ),
    h('span', lineParts(line), h('code', chainCode(line.kaede))),
  );
}

export function logCard() {
  let filter = FILTERS[0];
  let last = null;
  let token = 0;
  const list = h('ol.log');
  const empty = h('p.sub', { hidden: true }, 'Ingen linjer her endnu.');
  const message = h('p.besked', { role: 'alert', hidden: true });
  const more = h('button.btn.lille.papir', { type: 'button', hidden: true }, 'Hent flere');
  const tag = h('span.tag', { hidden: true });
  const chips = FILTERS.map(item =>
    h(
      'button.chip',
      { type: 'button', 'aria-pressed': item === filter, onclick: () => choose(item) },
      item[1],
    ),
  );

  function paintChips() {
    FILTERS.forEach((item, index) =>
      chips[index].setAttribute('aria-pressed', String(item === filter)),
    );
  }

  async function load(fresh) {
    const mine = ++token;
    message.hidden = true;
    more.disabled = true;
    if (fresh) {
      last = null;
      list.replaceChildren();
      empty.hidden = true;
      more.hidden = true;
    }
    try {
      const reply = await get('logbog', { antal: PAGE, foer: last, art: filter[2] || undefined });
      if (mine !== token) return;
      tag.hidden = false;
      tag.className = `tag ${reply.hel ? 'groen' : 'roed'}`;
      tag.textContent = reply.hel ? 'Kæden er hel' : 'Kæden er brudt';
      list.append(...reply.linjer.map(lineItem));
      if (reply.linjer.length > 0) last = reply.linjer[reply.linjer.length - 1].nr;
      empty.hidden = list.children.length > 0;
      more.hidden = reply.linjer.length < PAGE;
    } catch (error) {
      if (mine !== token) return;
      message.textContent = failureText(error);
      message.hidden = false;
      more.hidden = last === null;
    } finally {
      if (mine === token) more.disabled = false;
    }
  }

  function choose(item) {
    if (item === filter) return;
    filter = item;
    paintChips();
    load(true);
  }

  more.addEventListener('click', () => load(false));
  const card = h(
    'div.kort.logbog',
    h('div.kort-hoved', h('h2', 'Logbog'), tag),
    h('div.chips', { role: 'group', 'aria-label': 'Vis kun' }, chips),
    list,
    empty,
    message,
    more,
  );
  load(true);
  return { card, reload: () => load(true), stop: () => (token += 1) };
}
