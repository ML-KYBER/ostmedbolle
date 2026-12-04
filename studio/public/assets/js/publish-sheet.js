import { h, icon, withTransition } from './dom.js';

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

function trapKeys(sheet, close) {
  return event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(false);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      const items = [...sheet.querySelectorAll('button:not([disabled])')];
      const index = items.indexOf(document.activeElement);
      const step = event.shiftKey ? -1 : 1;
      items[(index + step + items.length) % items.length]?.focus();
    }
  };
}

export function confirmPublish({ changes, count, first, problem }) {
  return new Promise(resolve => {
    const opener = document.activeElement;
    const behind = [document.getElementById('app')].filter(Boolean);
    const before = behind.map(node => node.inert);
    let settled = false;
    const close = result => {
      if (settled) return;
      settled = true;
      window.removeEventListener('keydown', onKey, true);
      behind.forEach((node, index) => {
        node.inert = before[index];
      });
      withTransition(() => {
        dim.remove();
        sheet.remove();
        if (opener instanceof HTMLElement && opener.isConnected) {
          opener.focus({ preventScroll: true });
        }
        resolve(result);
      });
    };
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
    const dim = h('div.daemper', { onclick: () => close(false) });
    const sheet = h(
      'div.ark.udgiv-ark',
      { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'udgiv-titel' },
      h('h2#udgiv-titel', 'Udgiv på kortet'),
      h('p.sub', summary(changes, count, first)),
      problem ? h('p.besked', { role: 'alert' }, PROBLEMS[problem] ?? PROBLEMS.fejl) : null,
      list,
      h(
        'div.knapper',
        h('button.btn.papir', { type: 'button', onclick: () => close(false) }, 'Annuller'),
        go,
      ),
    );
    const onKey = trapKeys(sheet, close);
    behind.forEach(node => {
      node.inert = true;
    });
    document.body.append(dim, sheet);
    window.addEventListener('keydown', onKey, true);
    go.focus();
  });
}
