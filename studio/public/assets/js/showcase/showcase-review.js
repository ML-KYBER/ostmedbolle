import { h, icon } from '../core/dom.js';
import { clock, number } from '../core/format.js';
import { bunRating } from '../review/bun-rating.js';
import { placeCard } from '../places/place-card.js';
import { appScreen, phone } from './showcase-frames.js';
import { GRADES, NEW_PLACE, NEW_VISIT, PLACES } from './showcase-data.js';

const STEPS = ['Sted', 'Karakterer', 'Detaljer', 'Udgiv'];
const GRADE_ROWS = [
  ['bolle', 'Bollen'],
  ['ost', 'Osten'],
  ['smor', 'Smørret'],
  ['kaffe', 'Kaffen'],
  ['sodt', 'Det søde'],
];

function stepTag(done, now) {
  if (done) return 'li.klar';
  return now ? 'li.nu' : 'li';
}

function flowHead(step, saved) {
  return [
    h(
      'header.top',
      h('span.rund', icon('tilbage')),
      h('h2', 'Ny anmeldelse'),
      h('span.link', 'Gem og luk'),
    ),
    h(
      'ol.trin',
      STEPS.map((name, index) => {
        const done = index < step - 1;
        const now = index === step - 1;
        return h(stepTag(done, now), h('i', done ? icon('tjek') : null), name);
      }),
    ),
    h(
      'p.gemt',
      icon('laas', 's'),
      saved
        ? `Krypteret kladde, gemt ${clock(Math.floor(Date.now() / 1000) - 60)}`
        : 'Kladden gemmes automatisk.',
    ),
  ];
}

function flow(name, step, saved, ...body) {
  return h('section.flow', { dataset: { skaerm: name } }, flowHead(step, saved), body);
}

function actionBar(...parts) {
  return h('div.handling', parts);
}

function field(label, control, extra = []) {
  return h('div.felt', h('label', label), control, extra);
}

function input(value, placeholder = '') {
  return h('input', { type: 'text', value, placeholder, tabIndex: -1, readOnly: true });
}

function preview(place, visit) {
  return h(
    'aside.live',
    h('h2', 'Sådan ser det ud på kortet'),
    h('div', placeCard({ ...place, besog: [visit] })),
  );
}

function placeRow(place, chosen) {
  return h(
    'li.fv-ind',
    h(
      `span.rad${chosen ? '.valgt' : ''}`,
      h('img.bolle', { src: `/assets/art/bun-${place.bun}.svg`, alt: '' }),
      h(
        'span.tekst',
        h('span.navn', place.navn),
        h(
          'span.sub',
          `${place.by}, ${place.antal === 1 ? '1 anmeldelse' : `${place.antal} anmeldelser`}`,
        ),
      ),
    ),
  );
}

export function placeScene(wide) {
  const found = PLACES.filter(place => place.by === NEW_PLACE.by);
  const body = flow(
    'ny-sted',
    1,
    false,
    h(
      'div.ny-to',
      h(
        'div',
        h('h3.sp', 'Hvor har I været?'),
        h('label.soeg', icon('soeg'), input('Vesterbro', 'Søg sted eller bydel')),
        h(
          'ul.raekker.valg',
          found.map(place => placeRow(place, place.navn === NEW_PLACE.navn)),
        ),
        h(
          'div.nyt',
          h(
            'div.nyt-top',
            h('span.tekst', h('span.navn', 'Findes stedet ikke?'), h('span.sub', 'Tilføj det her')),
            h('span.btn.lille.papir', icon('plus', 's'), 'Nyt sted'),
          ),
        ),
      ),
    ),
  );
  return appScreen(wide, { body, extra: actionBar(h('span.btn.fuld', 'Videre')) });
}

export function gradesScene(wide) {
  const rows = GRADE_ROWS.map(([key, label]) => bunRating({ label, value: GRADES[key] }));
  rows[0].append(h('p.tip', 'Tryk på en bolle. Tryk igen for en halv.'));
  rows.forEach((row, rowIndex) => {
    row
      .querySelectorAll('.b')
      .forEach((bun, index) => bun.style.setProperty('--i', String(rowIndex * 3 + index)));
    row.querySelector('output').style.setProperty('--i', String(rowIndex * 3 + 6));
  });
  const body = flow(
    'ny-karakterer',
    2,
    true,
    h(
      'div.ny-to',
      h(
        'div',
        h(
          'p.hvor',
          h('img', { src: `/assets/art/bun-${NEW_PLACE.bun}.svg`, alt: '' }),
          h('span.tekst', h('span.navn', NEW_PLACE.navn), h('span.sub', NEW_PLACE.by)),
          h('span.link', 'Skift'),
        ),
        rows,
      ),
    ),
  );
  const score = actionBar(
    h(
      'div.score',
      h('b.skive.lille.fv-pop', number(NEW_VISIT.bmo, 1)),
      h('span.t', h('b', 'BMO-score'), 'ud af 6'),
      h('span.kit', h('b.fv-pop', number(NEW_VISIT.kit, 1)), 'med kaffe og sødt'),
    ),
    h('span.btn.fuld', 'Videre'),
  );
  return appScreen(wide, { body, extra: score });
}

export function detailsScene(wide) {
  const typed = (value, index) => {
    const control = input(value);
    control.classList.add('fv-skriv');
    control.style.setProperty('--i', String(index));
    return control;
  };
  const body = flow(
    'ny-detaljer',
    3,
    true,
    h(
      'div.ny-to',
      h(
        'div',
        h('h3.sp', 'Lidt mere om besøget'),
        h(
          'div.felter',
          field(
            'Dato',
            h(
              'div.med',
              h('input', { type: 'text', value: 'I dag', tabIndex: -1, readOnly: true }),
              h('span.chip', { 'aria-pressed': 'true' }, 'I dag'),
            ),
          ),
          field('Ostetype', typed(NEW_VISIT.ostetype, 0)),
          h(
            'div.to-felter',
            field('Bolle med ost', h('span.enhed', typed('38', 1), h('i', 'kr.'))),
            field('Med kaffe og sødt', h('span.enhed', typed('95', 2), h('i', 'kr.'))),
          ),
          field('Link til Instagram', typed('instagram.com/p/eksempel', 3), [
            h(
              'small.fint.fv-skriv',
              { style: { '--i': 4 } },
              h('span.ok.mini', icon('tjek')),
              'Ligner et opslag',
            ),
          ]),
          h(
            'div.felt.hemmelig',
            h('label', icon('laas', 's'), 'Privat note'),
            h(
              'textarea.fv-skriv',
              { rows: 2, tabIndex: -1, readOnly: true, style: { '--i': 5 } },
              'Spørg efter den med ekstra ost.',
            ),
            h('small', 'Kun holdet kan læse den. Den bliver aldrig udgivet.'),
          ),
        ),
      ),
    ),
  );
  return appScreen(wide, { body, extra: actionBar(h('span.btn.fuld', 'Videre')) });
}

function confetti() {
  const colours = ['--orange', '--cheese', '--jam', '--ok'];
  return h(
    'div.konfetti.fv-konfetti',
    Array.from({ length: 26 }, (_, index) => {
      const piece = h('i');
      piece.style.setProperty('--x', `${(index * 37) % 100}%`);
      piece.style.setProperty('--c', `var(${colours[index % colours.length]})`);
      piece.style.setProperty('--d', `${(index * 53) % 600}ms`);
      piece.style.setProperty('--r', `${((index * 97) % 540) - 270}deg`);
      piece.style.setProperty('--y', `${760 + ((index * 41) % 120)}px`);
      return piece;
    }),
  );
}

function publishSheet() {
  return [
    h('div.daemper.fv-daemper'),
    h(
      'div.ark.udgiv-ark.fv-ark',
      h('h2', 'Udgiv på kortet'),
      h('p.sub', '1 sted ændrer sig. Du signerer hele kortet med 121 steder.'),
      h(
        'ul.raekker.udgiv-liste',
        h('li', h('span.tag', 'Ny anmeldelse'), ' ', h('b', NEW_PLACE.navn)),
      ),
      h(
        'div.knapper',
        h('span.btn.papir', 'Annuller'),
        h('span.btn.fv-tryk', icon('face'), 'Signer og udgiv'),
      ),
      h('span.fv-faceid', icon('face')),
    ),
  ];
}

function doneScreen() {
  return h(
    'section',
    { dataset: { skaerm: 'ny-udgiv' } },
    h(
      'div.kort.faerdig',
      h('div.kort-hoved', h('h2', 'Udgivet. Nu er den på kortet.')),
      h('p.sub', 'Anmeldelsen er signeret og står i logbogen.'),
      h(
        'div.stak',
        h('span.btn.ost', 'Lav Instagram-kort'),
        h('span.btn.papir', 'Ny anmeldelse'),
        h('span.btn.papir', 'Til Hjem'),
      ),
    ),
  );
}

export function publishScene(pc, wide) {
  const ready = flow(
    'ny-udgiv',
    4,
    true,
    h(
      'div.ny-to',
      h(
        'div',
        h('h3.sp', 'Klar til at udgive?'),
        h(
          'p.sub',
          'Tjek kortet. Når du trykker, gemmer vi anmeldelsen, og du signerer udgivelsen med Face ID.',
        ),
      ),
      preview(NEW_PLACE, NEW_VISIT),
    ),
  );
  const sheet = publishSheet();
  const first = phone(
    [
      h('div.indhold', ready),
      actionBar(
        h('p.sub', 'Signeres to gange og skrives i logbogen.'),
        h('span.btn.fuld', icon('face'), 'Udgiv med Face ID'),
      ),
      sheet,
    ],
    { label: 'ark' },
  );
  const after = [
    h('div.indhold', doneScreen()),
    confetti(),
    h('div.toast.fv-toast', h('span', 'Udgivet. Nu er den på kortet.')),
  ];
  if (!wide) {
    first.querySelector('.fv-skaerm').append(h('div.fv-lag.fv-efter.fv-efter-lag', after));
    return first;
  }
  return h('div.fv-par', first, phone(after, { label: 'efter', theme: 'fv-efter' }));
}
