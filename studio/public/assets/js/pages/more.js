import { h, icon } from '../core/dom.js';
import { get } from '../core/api-client.js';
import { number } from '../core/format.js';
import { state, subscribe } from '../core/state.js';

const side = matchMedia('(min-width: 900px)');

const HELP = [
  ['Ny anmeldelse', 'Tryk på plusset. Kladden gemmer sig selv, krypteret, på din telefon.'],
  ['Udgiv', 'Kortet ændrer sig først, når du trykker Udgiv og bekræfter med Face ID.'],
  ['Fortryd', 'Lige efter en ændring kan du fortryde den nederst på skærmen.'],
  ['Papirkurv', 'Slettede ting ligger der i 30 dage og kan gendannes.'],
  ['Låst', 'Står der, at telefonen er låst, så tryk Lås op på Hjem og brug Face ID.'],
];

function row({ href, tone, glyph, name, sub }) {
  return h(
    'li',
    h(
      'a.rad',
      { href },
      h(`span.ikon${tone ? `.${tone}` : ''}`, icon(glyph)),
      h('span.tekst', h('span.navn', name), sub),
      icon('frem'),
    ),
  );
}

function checksText() {
  const checks = state.checks;
  return checks
    ? `${checks.ok} af ${checks.total} tjek er grønne`
    : 'Se, hvad der beskytter Studio';
}

function trashText(items) {
  if (items === null) return 'Slettede ting, i 30 dage';
  if (items === 0) return 'Tom';
  return `${number(items)} ting`;
}

export function mount(root) {
  let alive = true;
  const security = h('span.sub', checksText());
  const trash = h('span.sub', trashText(null));
  const paintSecurity = () => {
    security.textContent = checksText();
  };
  const stop = subscribe((current, patch) => {
    if (patch && 'checks' in patch && alive) paintSecurity();
  });
  const heading = h('h1');
  const paintName = () => {
    const name = side.matches ? 'Hjælp' : 'Mere';
    heading.textContent = name;
    document.title = `${name}, BMO Studio`;
  };
  side.addEventListener('change', paintName);
  paintName();

  get('papirkurv').then(
    ({ ting }) => {
      if (alive) trash.textContent = trashText(ting.length);
    },
    () => {},
  );

  root.append(
    heading,
    h(
      'div.stak.papir-liste',
      h(
        'div.kort.tlf-kun',
        h(
          'ul.raekker',
          row({
            href: '#nyhedsbrev',
            glyph: 'brev',
            name: 'Nyhedsbrev',
            sub: h('span.sub', 'Dem, der har skrevet sig op'),
          }),
          row({
            href: '#sikkerhed',
            tone: 'groen',
            glyph: 'skjold',
            name: 'Sikkerhed',
            sub: security,
          }),
          row({
            href: '#papirkurv',
            tone: 'koral',
            glyph: 'skrald',
            name: 'Papirkurv',
            sub: trash,
          }),
          row({
            href: '#eksport',
            tone: 'jam',
            glyph: 'eksport',
            name: 'Eksport',
            sub: h('span.sub', 'CSV og underskrevet JSON'),
          }),
        ),
      ),
      h(
        'div.kort.hjaelp',
        h('div.kort-hoved.tlf-kun', h('h2', 'Hjælp')),
        h(
          'dl',
          HELP.map(([title, text]) => h('div', h('dt', title), h('dd', text))),
        ),
      ),
      h(
        'button.btn.papir.fuld.tlf-kun',
        { type: 'button', 'data-tema': true },
        icon('maane'),
        'Skift mellem dag og nat',
      ),
      h('a.btn.papir.fuld.tlf-kun', { href: '#login' }, icon('ud'), 'Log ud'),
    ),
  );

  return () => {
    alive = false;
    side.removeEventListener('change', paintName);
    stop();
  };
}
