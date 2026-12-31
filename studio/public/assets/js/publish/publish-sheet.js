import { byId, h, icon } from '../core/dom.js';
import { openSheet } from '../core/sheet.js';

const LABELS = {
  ny: ['Ny på kortet', 'tag.groen'],
  anmeldelse: ['Ny anmeldelse', 'tag'],
  aendret: ['Ændret', 'tag.moerk'],
  fjernet: ['Tages af kortet', 'tag.jam'],
};
const ORDER = ['ny', 'anmeldelse', 'aendret', 'fjernet'];
const PROBLEMS = {
  aeldre:
    'Filen på serveren er ældre end den seneste udgivelse. Listen viser alt, der kommer på kortet.',
  mangler: 'Den sidste udgivelse mangler på serveren. Listen viser alt, der kommer på kortet.',
  fejl: 'Den sidste udgivelse kunne ikke bekræftes. Listen viser alt, der kommer på kortet.',
  skiftet:
    'Holdet har skiftet nøgle siden den sidste udgivelse. Listen viser alt, der kommer på kortet.',
};

function summary(changes, count, first) {
  const places = count === 1 ? '1 sted' : `${count} steder`;
  if (first) return `Første udgivelse. Kortet får ${places}, og du signerer hvert af dem.`;
  if (changes.length === 0) return `Kortet er uændret med ${places}. Udgivelsen bekræfter det.`;
  const what = changes.length === 1 ? '1 sted ændrer sig' : `${changes.length} steder ændrer sig`;
  return `${what}. Du signerer hele kortet med ${places}.`;
}

function row(change) {
  const [label, tag] = LABELS[change.kind];
  return h('li', h(`span.${tag}`, label), ' ', h('b', change.name));
}

function sorted(changes) {
  return [...changes].sort(
    (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.name.localeCompare(b.name, 'da'),
  );
}

export function confirmPublish({ changes, count, first, problem }) {
  const cancel = h('button.btn.papir', { type: 'button', onclick: () => close(false) }, 'Annuller');
  const go = h(
    'button.btn',
    { type: 'button', onclick: () => close(true) },
    icon('face'),
    'Signer og udgiv',
  );
  const list =
    changes.length > 0
      ? h(
          'ul.raekker.udgiv-liste',
          { style: { 'max-height': '40vh', overflow: 'auto' } },
          sorted(changes).map(row),
        )
      : null;
  const { close, closed } = openSheet({
    look: '.udgiv-ark',
    titleId: 'udgiv-titel',
    title: 'Udgiv på kortet',
    content: [
      h('p.sub', summary(changes, count, first)),
      problem ? h('p.besked', { role: 'alert' }, PROBLEMS[problem] ?? PROBLEMS.fejl) : null,
      list,
      h('div.knapper', cancel, go),
    ],
    first: go,
    behind: [byId('app')],
    focusBack: true,
  });
  return closed;
}
