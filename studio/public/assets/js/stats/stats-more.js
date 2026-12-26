import { h, icon } from '../core/dom.js';
import { clock, date, number } from '../core/format.js';
import { change, percent } from './stats-charts.js';
import { localOf, total } from './stats-counts.js';
import { ABOUT, ACTIONS, PAGES, USES } from './stats-labels.js';
import { rowsOf, windowVisits } from './stats-cards.js';

function numberList(rows, empty) {
  if (rows.length === 0) return h('p.sub', empty);
  return h(
    'dl.tal-liste',
    rows.map(row =>
      h(
        'div',
        h('dt', row.label),
        h('dd', number(row.value), row.note ? h('small', row.note) : null),
      ),
    ),
  );
}

function effectRows(model, period) {
  const start = model.now - period * 86400;
  return model.publishes
    .filter(time => time >= start)
    .reverse()
    .map(time => {
      const hours = Math.min(48, Math.floor((model.now - time) / 3600) + 1);
      const after = windowVisits(model, Math.floor(time / 3600) * 3600, hours);
      const before = windowVisits(model, Math.floor(time / 3600) * 3600 - 7 * 86400, hours);
      const span =
        hours >= 48 ? '48 timer' : `${hours} ${hours === 1 ? 'time' : 'timer'} indtil nu`;
      const note = [`ugen før ${number(before)}`, change(after, before)].filter(Boolean).join(', ');
      return {
        label: `${date(localOf(time).dag)} kl. ${clock(time)}, ${span}`,
        value: after,
        note,
      };
    });
}

function actionTotalsOf(model, list) {
  const actionTotals = {};
  for (const { dag } of list) {
    for (const [kind, n] of Object.entries(model.actions[dag] ?? {})) {
      actionTotals[kind] = (actionTotals[kind] ?? 0) + n;
    }
  }
  return actionTotals;
}

function deviceRows(counts) {
  const devices = rowsOf(
    counts.enhed,
    { telefon: 'Telefon', computer: 'Computer' },
    { keepEmpty: true },
  );
  const deviceWhole = total(counts, 'enhed');
  if (deviceWhole === 0) return [];
  return devices.map(row => ({
    ...row,
    note: deviceWhole >= 20 ? percent(row.value, deviceWhole) : '',
  }));
}

function topHosts(counts) {
  return Object.entries(counts.andet ?? {})
    .filter(([host]) => host !== 'flere')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([host, value]) => ({ label: host, value }));
}

function failedNote(failed) {
  if (!failed) return null;
  return h(
    'p.besked',
    `${number(failed)} ${failed === 1 ? 'time' : 'timer'} kunne ikke åbnes med holdets nøgle.`,
  );
}

function aboutSection() {
  return h(
    'section.om-tallene',
    h('h3', 'Om tallene'),
    ABOUT.map(text => h('p', text)),
  );
}

export function moreCard(model, list, counts, period) {
  const actionTotals = actionTotalsOf(model, list);
  const hosts = topHosts(counts);
  const moreHosts = counts.andet?.flere ?? 0;
  return h(
    'details.kort.flere-tal',
    h('summary', h('h2', 'Flere tal'), icon('ned')),
    h(
      'div.stak',
      h(
        'section',
        h('h3', 'Sider'),
        numberList(rowsOf(counts.side, PAGES), 'Ingen sidevisninger endnu.'),
      ),
      h(
        'section',
        h('h3', 'Hvor folk lander'),
        numberList(rowsOf(counts.indgang, PAGES), 'Ingen besøg endnu.'),
      ),
      h(
        'section',
        h('h3', 'Telefon eller computer'),
        numberList(deviceRows(counts), 'Ingen besøg endnu.'),
      ),
      h(
        'section',
        h('h3', 'Brug'),
        numberList(rowsOf(counts.brug, USES), 'Ingen brug i perioden.'),
      ),
      h(
        'section',
        h('h3', 'Det folk gør'),
        numberList(
          rowsOf(actionTotals, ACTIONS),
          'Ingen bedømmelser, stemmer, spil, tilmeldinger eller ja i perioden.',
        ),
      ),
      h(
        'section',
        h('h3', 'Efter en udgivelse'),
        h('p.sub', 'Besøg i timerne efter en udgivelse, mod de samme timer ugen før.'),
        numberList(effectRows(model, period), 'Ingen udgivelser i perioden.'),
      ),
      h(
        'section',
        h('h3', 'Andre sider'),
        numberList(hosts, 'Ingen andre sider i perioden.'),
        moreHosts ? h('p.sub', `Og ${number(moreHosts)} besøg fra endnu flere sider.`) : null,
      ),
      failedNote(model.failed),
      h('a.btn.papir.fuld', { href: '#eksport' }, icon('hent'), 'Hent tallene som CSV'),
      aboutSection(),
    ),
  );
}
