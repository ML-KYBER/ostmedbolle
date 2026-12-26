import { h, icon } from '../core/dom.js';
import { get } from '../core/api-client.js';
import { date } from '../core/format.js';
import { cardEditor } from './card-editor.js';

async function findVisit(id) {
  try {
    const { sted } = await get('besoeg', { id });
    return { place: sted, visit: sted.besog.find(visit => visit.id === id) };
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

export function mount(root, params) {
  root.classList.add('flow');
  let alive = true;
  let editor = null;
  const holder = h('div');
  const back = h('a.rund', { href: '#steder', 'aria-label': 'Tilbage' }, icon('tilbage'));
  const title = h('h2');
  root.append(h('header.top', back, title), h('h1', 'Instagram'), holder);

  function problem(text, retry) {
    holder.replaceChildren(
      h(
        'div.kort',
        h('div.kort-hoved', h('h2', text)),
        retry
          ? h('button.btn.lille.papir', { type: 'button', onclick: load }, 'Prøv igen')
          : h('a.btn.lille.papir', { href: '#steder' }, 'Til Steder'),
      ),
    );
  }

  async function load() {
    holder.replaceChildren(h('p.sub', { role: 'status' }, 'Henter anmeldelsen'));
    let found;
    try {
      found = await findVisit(params.id);
    } catch {
      if (alive) problem('Anmeldelsen kunne ikke hentes.', true);
      return;
    }
    if (!alive) return;
    if (!found) {
      problem('Den anmeldelse findes ikke.', false);
      return;
    }
    back.href = `#sted/${found.place.id}`;
    title.textContent = `${found.place.navn}, ${date(found.visit.dato)}`;
    editor = cardEditor(found.place, found.visit);
    holder.replaceChildren(editor.node);
  }

  load();

  return () => {
    alive = false;
    editor?.dispose();
  };
}
