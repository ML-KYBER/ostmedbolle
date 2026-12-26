import { h } from '../core/dom.js';
import { date, number } from '../core/format.js';
import { bars, columns, sameTimeText } from '../stats/stats-charts.js';
import { appScreen } from './showcase-frames.js';
import { PUBLISH_DAYS, SOURCES, daySeries, minuteSeries } from './showcase-data.js';

const DAY = 86400;

function nowCard(minutes) {
  return h(
    'div.kort.lige-nu',
    h('div.kort-hoved', h('h2', 'Lige nu'), h('span.tag.groen', 'Live')),
    h(
      'div.stor-tal',
      h('p', h('b', '23'), h('span', 'sidevisninger de sidste 5 minutter')),
      h('p', h('b', number(412)), h('span', 'besøg i dag')),
    ),
    h(
      'p.sub',
      sameTimeText(
        new Intl.DateTimeFormat('da-DK', { weekday: 'long' }).format(new Date()),
        412,
        368,
      ),
    ),
    h('p.sub.lille', 'Sidevisninger minut for minut, den sidste time'),
    columns({ values: minutes, labels: ['For en time siden', 'Nu'], describe: () => '' }),
  );
}

function daysCard({ days, today, first, best, total }) {
  return h(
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
  );
}

function sourcesCard(whole) {
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Hvor folk kommer fra')),
    h('p.sub', `${number(whole)} besøg i perioden.`),
    bars(SOURCES, { whole }),
  );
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
      nowCard(minutes),
      h('div.to', daysCard({ days, today, first, best, total }), sourcesCard(whole)),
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
