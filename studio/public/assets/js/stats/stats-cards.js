import { h } from '../core/dom.js';
import { clock, date, number } from '../core/format.js';
import { bars, columns, sameTimeText, heatmap, tableView } from './stats-charts.js';
import { daysBetween, localOf, shiftDay, total, weekdayOf } from './stats-counts.js';
import { SHORT_DAYS, SOURCES, WEEKDAYS } from './stats-labels.js';

const sum = list => list.reduce((acc, value) => acc + value, 0);
const visits = value => total(value?.taeller, 'besoeg');
const views = value => total(value?.taeller, 'side');

function card(title, ...children) {
  return h('div.kort', h('div.kort-hoved', h('h2', title)), ...children);
}

function cardWithTable(title, text, view) {
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', title), view.button),
    text ? h('p.sub', text) : null,
    view.node,
  );
}

export function rowsOf(counts, labels, { keepEmpty = false } = {}) {
  return Object.entries(labels)
    .map(([key, label]) => ({ key, label, value: counts?.[key] ?? 0 }))
    .filter(row => keepEmpty || row.value > 0)
    .sort((a, b) => b.value - a.value);
}

function publishDays(model) {
  const map = new Map();
  for (const time of model.publishes) {
    const dag = localOf(time).dag;
    map.set(dag, [...(map.get(dag) ?? []), time]);
  }
  return map;
}

function hourVisits(model, unix) {
  const at = localOf(unix);
  return model.days.get(at.dag)?.timer.besoeg[at.time] ?? 0;
}

export function windowVisits(model, start, hours) {
  let count = 0;
  for (let step = 0; step < hours; step += 1) count += hourVisits(model, start + step * 3600);
  return count;
}

export function nowCard(model) {
  const minuteCut = model.now - 300;
  const recent = sum(model.minutes.filter(([time]) => time > minuteCut).map(([, n]) => n));
  const today = model.days.get(model.today);
  const lastWeekDay = shiftDay(model.today, -7);
  const lastWeek = model.days.get(lastWeekDay);
  const todayVisits = visits(today);
  const sameTime = lastWeek ? sum(lastWeek.timer.besoeg.slice(0, model.hour + 1)) : null;
  const weekday = WEEKDAYS[weekdayOf(model.today)];
  const compare =
    sameTime === null
      ? `Ingen tal fra sidste ${weekday} endnu`
      : sameTimeText(weekday, todayVisits, sameTime);
  const perMinute = Array(60).fill(0);
  const start = Math.floor(model.now / 60) * 60 - 59 * 60;
  for (const [time, n] of model.minutes) {
    const index = Math.round((time - start) / 60);
    if (index >= 0 && index < 60) perMinute[index] += n;
  }
  const chart = columns({
    values: perMinute,
    labels: ['For en time siden', 'Nu'],
    describe: index => {
      const n = perMinute[index];
      return `Kl. ${clock(start + index * 60)}: ${number(n)} ${n === 1 ? 'sidevisning' : 'sidevisninger'}`;
    },
  });
  return h(
    'div.kort.lige-nu',
    h('div.kort-hoved', h('h2', 'Lige nu'), h('span.tag.groen', 'Live')),
    h(
      'div.stor-tal',
      h('p', h('b', number(recent)), h('span', 'sidevisninger de sidste 5 minutter')),
      h('p', h('b', number(todayVisits)), h('span', 'besøg i dag')),
    ),
    h('p.sub', compare),
    h('p.sub.lille', 'Sidevisninger minut for minut, den sidste time'),
    chart,
  );
}

export function daysCard(model, period) {
  const list = daysBetween(model, shiftDay(model.today, -(period - 1)), model.today);
  const published = publishDays(model);
  const values = list.map(({ value }) => visits(value));
  const marks = list.map(({ dag }) => published.has(dag));
  const totalVisits = sum(values);
  const best = list[values.indexOf(Math.max(...values))];
  const chart = columns({
    values,
    marks,
    tall: true,
    labels: [date(list[0].dag), date(list[list.length - 1].dag)],
    describe: index => {
      const { dag, value } = list[index];
      const times = published.get(dag) ?? [];
      const extra = times.length ? `. Udgivet kl. ${times.map(clock).join(' og ')}` : '';
      return `${date(dag)}: ${number(visits(value))} besøg, ${number(views(value))} sidevisninger${extra}`;
    },
  });
  const view = tableView(chart, {
    caption: `Besøg per dag, de sidste ${period} dage`,
    head: ['Dag', 'Besøg', 'Sidevisninger', 'Udgivet'],
    rows: list.map(({ dag, value }) => [
      date(dag),
      number(visits(value)),
      number(views(value)),
      (published.get(dag) ?? []).map(clock).join(', '),
    ]),
  });
  const text =
    totalVisits === 0
      ? 'Ingen besøg i perioden endnu.'
      : `${number(totalVisits)} besøg i alt. Flest ${date(best.dag)} med ${number(Math.max(...values))}.`;
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Besøg per dag'), view.button),
    h('p.sub', text),
    view.node,
    h(
      'p.forklaring',
      { 'aria-hidden': 'true' },
      h('span.tegn.soejle-tegn'),
      'Besøg',
      h('span.tegn.udgivet-tegn'),
      'Udgivelse af kortet',
    ),
  );
}

export function sourcesCard(counts) {
  const rows = rowsOf(counts.kilde, SOURCES);
  const whole = total(counts, 'kilde');
  return card(
    'Hvor folk kommer fra',
    whole === 0
      ? h('p.sub', 'Ingen besøg i perioden endnu.')
      : [h('p.sub', `${number(whole)} besøg i perioden.`), bars(rows, { whole })],
  );
}

export function hoursCard(model, list) {
  const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const { dag, value } of list) {
    if (!value) continue;
    const row = weekdayOf(dag);
    value.timer.besoeg.forEach((n, hour) => {
      grid[row][hour] += n;
    });
  }
  const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'));
  const chart = heatmap({
    rows: SHORT_DAYS,
    columns: hours,
    values: grid,
    describe: (row, col, n) =>
      `${WEEKDAYS[row][0].toUpperCase()}${WEEKDAYS[row].slice(1)} kl. ${hours[col]} til ${hours[(col + 1) % 24]}: ${number(n)} besøg`,
    legend: max => h('span.mest', max ? `Mest: ${number(max)} besøg` : ''),
  });
  let best = [0, 0, 0];
  grid.forEach((row, day) =>
    row.forEach((n, hour) => {
      if (n > best[0]) best = [n, day, hour];
    }),
  );
  const view = tableView(chart, {
    caption: 'Besøg per ugedag og time',
    head: ['Time', ...SHORT_DAYS],
    rows: hours.map((label, hour) => [`kl. ${label}`, ...grid.map(row => number(row[hour]))]),
  });
  const text = best[0]
    ? `Travlest ${WEEKDAYS[best[1]]} omkring kl. ${hours[best[2]]}. Godt at vide, når I lægger noget op.`
    : 'Ingen besøg i perioden endnu.';
  return cardWithTable('Hvornår', text, view);
}
