import { h, icon } from '../core/dom.js';
import { ApiError } from '../core/api-client.js';
import { clock, date, number } from '../core/format.js';
import { lockMessage } from '../keys/e2e-keys.js';
import { stepUp } from '../keys/sign-in.js';
import { state, subscribe } from '../core/state.js';
import { bars, change, columns, heatmap, percent, tableView } from './stats-charts.js';
import {
  daysBetween,
  loadStats,
  localOf,
  replaceKey,
  shiftDay,
  sumDays,
  total,
  weekdayOf,
} from './stats-data.js';

const PERIODS = [7, 30, 90];
const WEEKDAYS = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];
const SHORT_DAYS = ['man', 'tir', 'ons', 'tor', 'fre', 'lør', 'søn'];
const SOURCES = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  google: 'Google',
  soeg: 'Andre søgemaskiner',
  ai: 'AI-søgning',
  ek: 'ek.dk',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  reddit: 'Reddit',
  direkte: 'Direkte',
  andet: 'Andre sider',
};
const PAGES = {
  forside: 'Forsiden',
  kort: 'Bollekortet',
  indeks: 'Indekset',
  wrapped: 'Wrapped',
};
const USES = {
  kort: 'Kortet åbnet fra forsiden',
  'spil-fang': 'Fang bollen startet',
  'spil-slange': 'Bolleslangen startet',
  'spil-ost': 'Ost på ost startet',
  'spil-vende': 'Vendespil startet',
  'spil-brud': 'Bollebrud startet',
  'spil-flugt': 'Bolleflugten startet',
  sang: 'Sange spillet',
  quiz: 'Find din bolle gennemført',
  disco: 'Diskoen fundet',
  sol: 'Solen tændt på kortet',
  flere: 'Flere bagerier slået til',
  kiosk: 'Kiosken åbnet',
};
const ACTIONS = {
  bedom: 'Bedømmelser',
  stemmer: 'Stemmer',
  spil: 'Spil gemt på toplisten',
  tilmeldinger: 'Tilmeldinger til nyhedsbrevet',
  samtykker: 'Ja til statistik',
};
const ABOUT = [
  'Vi tæller kun dem, der har sagt ja til statistik. Dem, der siger nej eller ikke svarer, og browsere med Global Privacy Control eller Do Not Track, tæller ikke med, så de rigtige tal er højere. Ja til statistik under Det folk gør viser, hvor mange der sagde ja.',
  'Et besøg er, når nogen kommer ind på siden udefra: fra et link, en søgning, en app eller ved at skrive adressen. Kommer den samme person to gange, tæller det som to besøg. Klik rundt inde på siden og en genindlæsning tæller kun som sidevisninger.',
  'Brug er det, folk gør på siden: kortet åbnet fra forsiden, spil startet, sange spillet, quizzen gennemført, diskoen fundet, solen og Flere bagerier slået til på kortet og Kiosken åbnet. Bollekortet under Sider er kortet åbnet som side for sig.',
  'Direkte er besøg uden oplysning om, hvor de kom fra: en skrevet adresse, et bogmærke, en QR-kode eller en app, der ikke fortæller det.',
  'iPads tæller som computere, fordi de præsenterer sig som en Mac.',
  'Spil gemt på toplisten tælles ud fra toplisterne, som gemmer de 200 bedste per spil. Når listerne er fulde, kan gamle dage vise for lidt.',
  'Der er med vilje ingen unikke besøgende og ingen tid på siden. Det ville kræve en kode, der kender den samme browser igen.',
  'Hver time krypteres til holdets nøgle, når den er slut. Derefter kan serveren ikke læse den, kun jeres telefoner og computere. Den igangværende time ligger læsbart på serveren.',
];

const sum = list => list.reduce((acc, value) => acc + value, 0);
const visits = value => total(value?.taeller, 'besoeg');
const views = value => total(value?.taeller, 'side');

function failureText(error) {
  if (error instanceof ApiError && error.code === 'net')
    return 'Der er ingen forbindelse. Prøv igen.';
  if (error instanceof ApiError && error.status === 429) return 'Prøv igen om lidt.';
  return 'Tallene kunne ikke hentes. Prøv igen.';
}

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

function rowsOf(counts, labels, { keepEmpty = false } = {}) {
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

function windowVisits(model, start, hours) {
  let count = 0;
  for (let step = 0; step < hours; step += 1) count += hourVisits(model, start + step * 3600);
  return count;
}

function nowCard(model) {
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
      : [`Sidste ${weekday} til samme tid: ${number(sameTime)}`, change(todayVisits, sameTime)]
          .filter(Boolean)
          .join(', ');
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

function daysCard(model, period) {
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

function sourcesCard(counts) {
  const rows = rowsOf(counts.kilde, SOURCES);
  const whole = total(counts, 'kilde');
  return card(
    'Hvor folk kommer fra',
    whole === 0
      ? h('p.sub', 'Ingen besøg i perioden endnu.')
      : [h('p.sub', `${number(whole)} besøg i perioden.`), bars(rows, { whole })],
  );
}

function hoursCard(model, list) {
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

function moreCard(model, list, counts, period) {
  const actionTotals = {};
  for (const { dag } of list) {
    for (const [kind, n] of Object.entries(model.actions[dag] ?? {})) {
      actionTotals[kind] = (actionTotals[kind] ?? 0) + n;
    }
  }
  const devices = rowsOf(
    counts.enhed,
    { telefon: 'Telefon', computer: 'Computer' },
    { keepEmpty: true },
  );
  const deviceWhole = total(counts, 'enhed');
  const hosts = Object.entries(counts.andet ?? {})
    .filter(([host]) => host !== 'flere')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([host, value]) => ({ label: host, value }));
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
        numberList(
          deviceWhole === 0
            ? []
            : devices.map(row => ({
                ...row,
                note: deviceWhole >= 20 ? percent(row.value, deviceWhole) : '',
              })),
          'Ingen besøg endnu.',
        ),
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
      model.failed
        ? h(
            'p.besked',
            `${number(model.failed)} ${model.failed === 1 ? 'time' : 'timer'} kunne ikke åbnes med holdets nøgle.`,
          )
        : null,
      h('a.btn.papir.fuld', { href: '#eksport' }, icon('hent'), 'Hent tallene som CSV'),
      h(
        'section.om-tallene',
        h('h3', 'Om tallene'),
        ABOUT.map(text => h('p', text)),
      ),
    ),
  );
}

function periodPicker(period, choose) {
  return h(
    'div.vaelger',
    { role: 'group', 'aria-label': 'Periode' },
    PERIODS.map(days =>
      h(
        'button',
        { type: 'button', 'aria-pressed': String(days === period), onclick: () => choose(days) },
        `${days} dage`,
      ),
    ),
  );
}

function lockedCard() {
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Tallene er låst'), h('span.tag.jam', icon('laas', 's'), 'Låst')),
    h('p.sub', lockMessage() || 'Lås op med Face ID for at se tallene.'),
    h(
      'div.knapper',
      h(
        'button.btn.lille.ost',
        { type: 'button', onclick: () => stepUp() },
        icon('face'),
        'Lås op',
      ),
    ),
  );
}

function mismatchCard(reload) {
  const message = h('p.besked', { role: 'alert', hidden: true });
  return h(
    'div.kort.advarsel',
    h('div.kort-hoved', h('h2', 'Nøglen passer ikke')),
    h(
      'p',
      'Serveren krypterer tallene til en anden nøgle end holdets. Det bør ikke ske. Sig det til de andre, før du skifter den.',
    ),
    h(
      'div.knapper',
      h(
        'button.btn.lille.ost',
        {
          type: 'button',
          onclick: async () => {
            message.hidden = true;
            try {
              await replaceKey();
              reload();
            } catch (error) {
              message.textContent = 'Nøglen blev ikke skiftet. Prøv igen.';
              message.hidden = false;
            }
          },
        },
        icon('face'),
        'Brug holdets nøgle',
      ),
    ),
    message,
  );
}

export function mount(root) {
  let alive = true;
  let model = null;
  let period = 30;
  let stamp = 0;
  let nowNode = null;
  const body = h(
    'div.stak.statistik',
    { 'aria-busy': 'true' },
    h('p.sub', 'Henter og åbner tallene…'),
  );

  function paint() {
    if (!model) return;
    if (model.locked) return body.replaceChildren(lockedCard());
    if (model.mismatch) return body.replaceChildren(mismatchCard(load));
    const list = daysBetween(model, shiftDay(model.today, -(period - 1)), model.today);
    const counts = sumDays(list);
    nowNode = nowCard(model);
    body.replaceChildren(
      nowNode,
      periodPicker(period, days => {
        period = days;
        paint();
        body.querySelector(`.vaelger [aria-pressed="true"]`)?.focus();
      }),
      h('div.to', daysCard(model, period), sourcesCard(counts)),
      hoursCard(model, list),
      moreCard(model, list, counts, period),
    );
  }

  async function load() {
    const mine = ++stamp;
    body.setAttribute('aria-busy', 'true');
    try {
      const next = await loadStats({ days: 100 });
      if (!alive || mine !== stamp) return;
      model = next;
      paint();
    } catch (error) {
      if (!alive || mine !== stamp) return;
      body.replaceChildren(
        h('p.besked', { role: 'alert' }, failureText(error)),
        h('button.btn.lille.papir', { type: 'button', onclick: load }, 'Prøv igen'),
      );
    } finally {
      if (alive && mine === stamp) body.removeAttribute('aria-busy');
    }
  }

  const stop = subscribe((current, patch) => {
    if (patch && 'locked' in patch && alive && !state.locked && model?.locked) load();
  });
  async function tick() {
    if (document.visibilityState !== 'visible' || !model?.ready || !nowNode) return;
    try {
      const fresh = await loadStats({ days: 8, scope: 'i-dag' });
      if (!alive || !fresh.ready || !model?.ready) return;
      if (fresh.today !== model.today) return load();
      Object.assign(model, { now: fresh.now, hour: fresh.hour, minutes: fresh.minutes });
      model.days.set(fresh.today, fresh.days.get(fresh.today));
      const next = nowCard(model);
      nowNode.replaceWith(next);
      nowNode = next;
    } catch (error) {
      nowNode?.querySelector('.tag')?.replaceChildren('Ikke opdateret');
    }
  }
  const timer = setInterval(tick, 60000);

  root.append(
    h('h1', 'Statistik'),
    h('p.sub', 'Tal uden cookies og uden script. Kun holdet kan læse dem.'),
    body,
  );
  load();

  return () => {
    alive = false;
    stop();
    clearInterval(timer);
  };
}
