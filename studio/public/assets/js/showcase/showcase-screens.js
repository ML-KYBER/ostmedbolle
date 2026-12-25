import { h, icon } from '../core/dom.js';
import { clock, date, longDate, number } from '../core/format.js';
import { lineParts } from '../security/log-lines.js';
import { hoursEditor } from '../places/opening-hours.js';
import { bars, change, columns } from '../stats/stats-charts.js';
import { cardFacts, captionText } from '../instagram/card-text.js';
import { drawCard, loadCardAssets } from '../instagram/card-draw.js';
import { appScreen, phone } from './showcase-frames.js';
import {
  EDITED_PLACE,
  HOURS,
  NEW_PLACE,
  NEW_VISIT,
  PLACES,
  PUBLISH_DAYS,
  SOURCES,
  TALLY,
  daySeries,
  logLines,
  minuteSeries,
} from './showcase-data.js';

const DAY = 86400;

function logCard(lines) {
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Logbog'), h('span.link', 'Se alle')),
    h(
      'ol.log',
      lines.map((line, index) =>
        h(index === 0 ? 'li.fv-ny' : 'li', h('time', clock(line.tid)), h('span', lineParts(line))),
      ),
    ),
  );
}

export function homeScene(wide) {
  const body = h(
    'section',
    { dataset: { skaerm: 'hjem' } },
    h(
      'header.hilsen',
      h('div', h('h1', 'Hej Freja'), h('p.sub', longDate())),
      h('span.rund', icon('laas'), h('span.prik')),
    ),
    h(
      'ul.tal',
      h('li.m.ost', h('b', number(TALLY.anmeldelser)), h('span', 'anmeldelser')),
      h('li.m', h('b', number(TALLY.steder)), h('span', 'steder')),
      h('li.m.jam', h('b', number(TALLY.snit, 1)), h('span', 'i snit ud af 6')),
      h(
        'li.m.koral',
        h('small', 'Seneste'),
        h('span.navn', TALLY.seneste.navn),
        h('span', TALLY.seneste.tekst),
      ),
    ),
    h(
      'div.to',
      h(
        'div.stak',
        h(
          'div.kort',
          h(
            'div.kort-hoved',
            h('h2', 'Kladder'),
            h('span.tag.jam', icon('laas', 's'), 'Krypteret'),
          ),
          h(
            'ul.raekker',
            h(
              'li',
              h(
                'span.rad',
                h('img.bolle', { src: '/assets/art/bun-1.svg', alt: '' }),
                h('span.tekst', h('span.navn', 'Kringlehuset'), h('span.sub', 'Karakterer, i dag')),
                h('span.btn.lille.ost', 'Fortsæt'),
              ),
            ),
          ),
        ),
        h(
          'div.kort',
          h('p.hel', h('span.ok.mini', icon('tjek')), 'Kortet er udgivet og opdateret.'),
        ),
      ),
      logCard(logLines().slice(0, 5)),
    ),
  );
  return appScreen(wide, { nav: 'hjem', tab: 'hjem', body });
}

function placeList(publish) {
  const chips = ['Alle', 'Mangler åbningstider', 'Lukket', 'Skjult', 'Uden anmeldelse'];
  const towns = ['Nørrebro', 'Østerbro', 'Vesterbro', 'Amager', 'Indre by'];
  return h(
    'section',
    { dataset: { skaerm: 'steder' } },
    h(
      'div.liste-kol',
      h(
        'div.liste-top',
        h(
          'header.titel',
          h(
            'div.titel-venstre',
            h('h1', 'Steder'),
            publish ? h('span.btn.lille.ost.udgiv-knap', 'Udgiv') : null,
          ),
          h('span.tag', '121 steder'),
        ),
        h(
          'label.soeg',
          icon('soeg'),
          h('input', {
            type: 'text',
            placeholder: 'Søg sted eller bydel',
            tabIndex: -1,
            readOnly: true,
          }),
        ),
      ),
      h(
        'div.liste-rul',
        h(
          'div.chips',
          chips.map((text, index) => h('span.chip', { 'aria-pressed': String(index === 0) }, text)),
        ),
        h(
          'div.chips.bydele',
          h('span.chips-etiket', 'Bydel'),
          towns.map(town => h('span.chip', { 'aria-pressed': 'false' }, town)),
        ),
        h(
          'ul.raekker',
          PLACES.map((place, index) =>
            h(
              'li',
              h(
                `span.rad${index === 0 ? '.aaben' : ''}`,
                h('img.bolle', { src: `/assets/art/bun-${place.bun}.svg`, alt: '' }),
                h(
                  'span.tekst',
                  h('span.navn', place.navn),
                  place.mangler
                    ? h('span.sub.mangler', `${place.by}, mangler åbningstider`)
                    : h(
                        'span.sub',
                        `${place.by}, ${place.antal === 1 ? '1 anmeldelse' : `${place.antal} anmeldelser`}`,
                      ),
                ),
                h('span.pille', number(place.score, 1)),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

function placeEditor() {
  return h(
    'section.fv-sted',
    { dataset: { skaerm: 'sted' } },
    h(
      'header.top',
      h('span.rund', icon('tilbage')),
      h('span.tag.groen', 'På kortet'),
      h('span.btn.lille.ost.udgiv-knap', 'Udgiv'),
      h('span.fri'),
      h('span.gemt', icon('tjek', 's'), 'Gemt'),
    ),
    h('h1', EDITED_PLACE.navn),
    h(
      'div.editor.fv-editor',
      h(
        'div.stak.sted-a',
        h(
          'div.kort',
          h('div.kort-hoved', h('h2', 'Placering')),
          h(
            'div.minikort',
            h(
              'svg',
              { 'aria-hidden': 'true' },
              h('use', { href: '#minikort', width: '100%', height: '100%' }),
            ),
            h('img.naal.fv-naal', { src: `/assets/art/bun-${EDITED_PLACE.bun}.svg`, alt: '' }),
            h('span.tag', 'Træk bollen på plads'),
          ),
        ),
        h(
          'div.kort.bun-kort',
          h('div.kort-hoved', h('h2', 'Bolle på kortet')),
          h(
            'div.bollevalg',
            [1, 2, 3, 4, 5, 6].map(art =>
              h(
                'button',
                { type: 'button', tabIndex: -1, 'aria-pressed': String(art === EDITED_PLACE.bun) },
                h('img', { src: `/assets/art/bun-${art}.svg`, alt: '' }),
              ),
            ),
          ),
        ),
      ),
      h(
        'div.stak.sted-b',
        h(
          'div.kort.fv-tider',
          h('div.kort-hoved', h('h2', 'Åbningstider')),
          hoursEditor({ value: HOURS, onChange() {} }),
        ),
      ),
    ),
  );
}

export function placesScene(wide) {
  if (wide)
    return appScreen(true, {
      nav: 'steder',
      body: h('div.fv-delt', placeList(false), placeEditor()),
    });
  return appScreen(false, {
    tab: 'steder',
    body: placeList(true),
    extra: h('div.fv-lag.fv-glid', h('div.indhold', placeEditor())),
  });
}

function percentText(now, before) {
  return change(now, before);
}

export function statsScene(wide) {
  const minutes = minuteSeries();
  const days = daySeries();
  const today = Math.floor(Date.now() / 1000);
  const first = today - 29 * DAY;
  const best = days.indexOf(Math.max(...days));
  const total = days.reduce((sum, value) => sum + value, 0);
  const whole = SOURCES.reduce((sum, row) => sum + row.value, 0);
  const body = h(
    'section',
    { dataset: { skaerm: 'statistik' } },
    h('h1', 'Statistik'),
    h('p.sub', 'Tal uden cookies og uden script. Kun holdet kan læse dem.'),
    h(
      'div.stak.statistik',
      h(
        'div.kort.lige-nu',
        h('div.kort-hoved', h('h2', 'Lige nu'), h('span.tag.groen', 'Live')),
        h(
          'div.stor-tal',
          h('p', h('b', '23'), h('span', 'sidevisninger de sidste 5 minutter')),
          h('p', h('b', number(412)), h('span', 'besøg i dag')),
        ),
        h(
          'p.sub',
          [
            `Sidste ${new Intl.DateTimeFormat('da-DK', { weekday: 'long' }).format(new Date())} til samme tid: ${number(368)}`,
            percentText(412, 368),
          ]
            .filter(Boolean)
            .join(', '),
        ),
        h('p.sub.lille', 'Sidevisninger minut for minut, den sidste time'),
        columns({ values: minutes, labels: ['For en time siden', 'Nu'], describe: () => '' }),
      ),
      h(
        'div.to',
        h(
          'div.kort',
          h('div.kort-hoved', h('h2', 'Besøg per dag'), h('span.link', 'Vis som tabel')),
          h(
            'p.sub',
            `${number(total)} besøg i alt. Flest ${date(new Date((first + best * DAY) * 1000))} med ${number(days[best])}.`,
          ),
          h(
            'div.graf-boks',
            columns({
              values: days,
              marks: days.map((_, index) => PUBLISH_DAYS.has(index)),
              tall: true,
              labels: [date(new Date(first * 1000)), date(new Date(today * 1000))],
              describe: () => '',
            }),
          ),
          h(
            'p.forklaring',
            h('span.tegn.soejle-tegn'),
            'Besøg',
            h('span.tegn.udgivet-tegn'),
            'Udgivelse af kortet',
          ),
        ),
        h(
          'div.kort',
          h('div.kort-hoved', h('h2', 'Hvor folk kommer fra')),
          h('p.sub', `${number(whole)} besøg i perioden.`),
          bars(SOURCES, { whole }),
        ),
      ),
    ),
  );
  body
    .querySelectorAll('.soejle')
    .forEach((bar, index) => bar.style.setProperty('--i', String(index % 30)));
  body
    .querySelectorAll('.barer li')
    .forEach((bar, index) => bar.style.setProperty('--i', String(index)));
  return appScreen(wide, { nav: 'statistik', tab: 'statistik', body });
}

function cardCanvas(format) {
  const size = format === 'story' ? [1080, 1920] : [1080, 1350];
  return h('canvas', { width: size[0], height: size[1], 'aria-hidden': 'true' });
}

export function instagramScene() {
  const facts = cardFacts(NEW_PLACE, NEW_VISIT);
  const feed = cardCanvas('opslag');
  const story = cardCanvas('story');
  const body = h(
    'section.flow',
    { dataset: { skaerm: 'instagram' } },
    h('header.top', h('span.rund', icon('tilbage')), h('h2', `${NEW_PLACE.navn}, i dag`)),
    h('h1', 'Instagram'),
    h(
      'div.ig-to',
      h(
        'div.stak',
        h(
          'div.seg',
          h('button', { type: 'button', tabIndex: -1, 'aria-current': 'true' }, 'Opslag 4:5'),
          h('button', { type: 'button', tabIndex: -1 }, 'Story 9:16'),
        ),
        h('div.ig-kort', feed, h('span.ig-plads', 'Dit foto her')),
      ),
      h(
        'div.stak',
        h(
          'div.knapper',
          h('span.btn.lille.papir', icon('foto', 's'), 'Vælg foto'),
          h('span.btn.lille', icon('hent', 's'), 'Hent billede'),
        ),
        h(
          'div.kort',
          h(
            'div.kort-hoved',
            h('h2', 'Tekst til opslaget'),
            h('span.btn.lille.ost', icon('kopi', 's'), 'Kopiér'),
          ),
          h('p.tekstboks', captionText(facts)),
        ),
      ),
    ),
  );
  const ready = loadCardAssets().then(
    assets => {
      const placement = { x: 0, y: 0, zoom: 1 };
      drawCard(feed, { format: 'opslag', photo: null, placement, facts, assets });
      drawCard(story, { format: 'story', photo: null, placement, facts, assets });
    },
    () => {},
  );
  const frames = h(
    'div.fv-med-story',
    phone([h('div.indhold', body)]),
    h('div.ig-kort.story.fv-story', story),
  );
  return { frames, ready };
}
