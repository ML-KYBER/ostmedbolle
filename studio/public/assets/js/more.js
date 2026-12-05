import { h, icon } from './dom.js';
import { get } from './api-client.js';
import { number } from './format.js';
import { state, subscribe } from './state.js';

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

  get('papirkurv').then(
    ({ ting }) => {
      if (alive) trash.textContent = trashText(ting.length);
    },
    () => {},
  );

  root.append(
    h('h1', 'Mere'),
    h(
      'div.stak.papir-liste',
      h(
        'div.kort',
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
        h('div.kort-hoved', h('h2', 'Hjælp')),
        h(
          'dl',
          HELP.map(([title, text]) => h('div', h('dt', title), h('dd', text))),
        ),
      ),
      h(
        'button.btn.papir.fuld',
        { type: 'button', 'data-tema': true },
        icon('maane'),
        'Skift mellem dag og nat',
      ),
      h('a.btn.papir.fuld', { href: '#login' }, icon('ud'), 'Log ud'),
    ),
  );

  return () => {
    alive = false;
    stop();
  };
}
