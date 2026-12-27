import { readFileSync } from 'node:fs';
import { DISTRICTS } from '../../site/assets/js/places/geography.js';
import { openingStatus, openingStatusText } from '../../site/assets/js/places/opening-hours.js';
import { buildMarket } from '../../site/boersen/market.js';
import { collectDistricts } from '../../site/bydel/districts.js';
import { buildGalaxy } from '../../site/galaksen/planets.js';
import { pricedVisits } from '../../site/indeks/visits.js';
import { flere } from '../../site/kort/flere.js';
import { horisonter, nybyg } from '../../site/kort/horisonter.js';
import { kandidater } from '../../site/kort/kandidater.js';
import { stationer } from '../../site/kort/stationer.js';
import { steder } from '../../site/kort/steder.js';
import { towerFrom } from '../../site/taarnet/tower-data.js';
import { createSuite } from '../support/suite.mjs';

const SEVEN_FOR_BUTTER = 'jumbo-bakery';
const NO_DOOR_TO_THE_STREET = ['bisgaard', 'holm-s-bager-frederiksberg-centeret'];

const { check, finish } = createSuite();
const read = path => readFileSync(new URL(`../../site/${path}`, import.meta.url), 'utf8');
const serverSlugs = name => Object.keys(JSON.parse(read(`api/${name}.json`)));
const slugsOf = places => places.map(place => place.slug);

const apart = (a, b) => {
  const inB = new Set(b);
  const inA = new Set(a);
  return [...a.filter(slug => !inB.has(slug)), ...b.filter(slug => !inA.has(slug))];
};

const none = (name, faults) => check(name, !faults.length, faults.slice(0, 5));
const same = (name, a, b) => none(name, [...apart(a, b), ...(a.length === b.length ? [] : ['?'])]);

const metres = (a, b) =>
  Math.hypot(
    (a.lat - b.lat) * 111320,
    (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180),
  );

const visits = steder.flatMap(place => place.besog.map(visit => ({ ...visit, place })));
const reviewed = slugsOf(steder);
const unvisited = slugsOf(flere);
const candidates = kandidater.map(([slug]) => slug);

const listSuite = () => {
  const everySlug = [...reviewed, ...unvisited];
  check('there are places', steder.length > 100 && flere.length > 50 && candidates.length > 500);
  none(
    'a slug belongs to one place only',
    everySlug.filter((slug, i) => everySlug.indexOf(slug) !== i),
  );
  none(
    'a slug can stand in an address',
    [...everySlug, ...candidates].filter(slug => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)),
  );
  none(
    'every place has a name, an area and a spot on the map',
    [...steder, ...flere]
      .filter(
        ({ navn, by, lat, lon }) => !(navn && by && Math.abs(lat) <= 90 && Math.abs(lon) <= 180),
      )
      .map(({ slug }) => slug),
  );
  none(
    'the latest visit comes first',
    steder
      .filter(({ besog }) => besog.some((visit, i) => i && visit.dato > besog[i - 1].dato))
      .map(({ slug }) => slug),
  );
  none(
    'every visit has a real date that has been',
    visits
      .filter(({ dato }) => {
        const day = new Date(`${dato}T12:00:00Z`);
        return !(day < Date.now()) || day.toISOString().slice(0, 10) !== dato;
      })
      .map(({ place, dato }) => `${place.slug} ${dato}`),
  );
  none(
    'grades lie between 0 and 6',
    visits
      .filter(({ place, bolle, smor, ost, bmo }) =>
        [bolle, ost, bmo, place.slug === SEVEN_FOR_BUTTER ? 0 : smor].some(
          grade => !(grade >= 0 && grade <= 6),
        ),
      )
      .map(({ place }) => place.slug),
  );
  const posts = visits.map(({ link }) => link);
  none(
    'every review has its own post',
    posts.filter(
      (link, i) => !/^https:\/\/www\.instagram\.com\//.test(link) || posts.indexOf(link) !== i,
    ),
  );
};

const mapSuite = () => {
  const firstWord = ({ navn }) => navn.toLowerCase().split(/[^\p{L}\d]+/u)[0];
  none(
    'an unvisited place is not a reviewed one under another name',
    flere
      .filter(place =>
        steder.some(known => firstWord(place) === firstWord(known) && metres(place, known) < 150),
      )
      .map(({ slug }) => slug),
  );
  none(
    'every stop a place names is a station',
    steder.filter(({ st }) => st && !stationer[st[0]]).map(({ slug }) => slug),
  );
  none(
    'a horizon belongs to a place',
    Object.keys(horisonter).filter(slug => !reviewed.includes(slug) && !unvisited.includes(slug)),
  );
  none(
    'a horizon lies at the door of its place',
    [...steder, ...flere]
      .filter(place => {
        const [lon, lat] = horisonter[place.slug] ?? [place.lon, place.lat];
        return metres(place, { lat, lon }) > 60;
      })
      .map(({ slug }) => slug),
  );
  none(
    'a place in town without a horizon has a reason',
    [...steder.filter(({ by }) => DISTRICTS.includes(by)), ...flere]
      .filter(
        place =>
          !horisonter[place.slug] &&
          !NO_DOOR_TO_THE_STREET.includes(place.slug) &&
          !nybyg.some(quarter => metres(place, quarter) < quarter.radius),
      )
      .map(({ slug }) => slug),
  );
  none(
    'a place that can be voted for is on the ballot',
    flere
      .filter(({ kandidat }) => kandidat && !candidates.includes(kandidat))
      .map(({ slug }) => slug),
  );
  none(
    'nobody votes for a place that is reviewed',
    candidates.filter(slug => reviewed.includes(slug)),
  );
};

const serverSuite = () => {
  same('the server takes ratings for the same places as the map', serverSlugs('steder'), reviewed);
  same('the server knows the same unvisited places', serverSlugs('flere'), unvisited);
  same(
    'the server takes votes for the same places as the ballot',
    serverSlugs('kandidater'),
    candidates,
  );
};

const pageSuite = () => {
  const { niches } = towerFrom(steder);
  const { planets, rings } = buildGalaxy(steder);
  const { tickers } = buildMarket(steder, new Date());
  const districts = collectDistricts(steder);
  const priced = visits.filter(({ pris }) => pris != null);
  same('the tower has a niche for every place', slugsOf(niches), reviewed);
  same('the galaxy has a planet for every place', slugsOf(planets), reviewed);
  same(
    'the contest has every place once',
    districts.flatMap(({ places }) => slugsOf(places)),
    reviewed,
  );
  same('the exchange has every place with a price', slugsOf(tickers), [
    ...new Set(priced.map(({ place }) => place.slug)),
  ]);
  check(
    'the galaxy counts its places the same in rings and planets',
    rings.reduce((sum, { count }) => sum + count, 0) === planets.length,
  );
  const niche = new Map(niches.map(item => [item.slug, item]));
  const planet = new Map(planets.map(item => [item.slug, item]));
  const ticker = new Map(tickers.map(item => [item.slug, item]));
  none(
    'map, tower and galaxy show the same score, price, cheese and date',
    steder
      .filter(({ slug, besog: [visit] }) => {
        const shown = [
          [visit.bmo, visit.pris ?? null, visit.ostetype ?? null, visit.dato],
          [
            niche.get(slug).total,
            niche.get(slug).price,
            niche.get(slug).cheeseType,
            niche.get(slug).date,
          ],
          [
            planet.get(slug).score,
            planet.get(slug).price,
            planet.get(slug).cheese,
            planet.get(slug).date,
          ],
        ];
        return new Set(shown.map(String)).size > 1;
      })
      .map(({ slug }) => slug),
  );
  none(
    'the exchange shows the score of the latest visit with a price',
    steder
      .filter(({ slug, besog }) => {
        const visit = besog.find(({ pris }) => pris != null);
        return visit && ticker.get(slug).kurs !== visit.bmo;
      })
      .map(({ slug }) => slug),
  );
  none(
    'a closed place is closed on every page',
    steder
      .filter(
        ({ slug, lukket }) =>
          niche.get(slug).closed !== Boolean(lukket) || planet.get(slug).closed !== Boolean(lukket),
      )
      .map(({ slug }) => slug),
  );
};

const monthName = new Intl.DateTimeFormat('da-DK', { dateStyle: 'long', timeZone: 'UTC' });
const longDate = date => monthName.format(new Date(`${date}T12:00:00Z`));
const danish = number => String(number).replace('.', ',');

const writtenSuite = () => {
  const dates = visits.map(({ dato }) => dato).sort();
  const areas = new Set(steder.map(({ by }) => by)).size;
  const withPrice = visits.filter(({ pris }) => pris != null);
  const places = steder.length;
  const reviews = visits.length;
  const prices = withPrice.map(({ pris }) => pris);
  const yearTag = year => {
    const paid = withPrice.filter(({ dato }) => dato.startsWith(year)).map(({ pris }) => pris);
    const average = paid.reduce((sum, price) => sum + price, 0) / paid.length;
    return `${danish(average.toFixed(1))} kr.</b><span>snit, n = ${paid.length}`;
  };
  const written = {
    'pitch/index.html': [
      ['places in the solution', /Alle (\d+) steder/, places],
      ['places in the goal', /20 &times; (\d+) steder/, places],
      [
        'ratings in the goal',
        /&times; \d+ steder<\/b><em>([\d.]+)</,
        (20 * places).toLocaleString('da-DK'),
      ],
      ['posts on Instagram', /<span>(\d+) opslag, nyeste først/, reviews],
      ['reviews by the team', /(\d+) anmeldelser i \d+ byer/, reviews],
      ['areas by the team', /anmeldelser i (\d+) byer og bydele/, areas],
      ['reviews in the source', /(\d+) anmeldelser af \d+ steder/, reviews],
      ['places in the source', /anmeldelser af (\d+) steder/, places],
      [
        'first and last date',
        /af \d+ steder, ([^<]+?)\.<\/li>/,
        `${longDate(dates[0])} til ${longDate(dates.at(-1))}`,
      ],
      ['scores that were computed again', /Alle (\d+) BMO- og KIT-scorer/, reviews],
      ['reviews with a price', /r = [\d,]+, n = (\d+)\)/, withPrice.length],
      ['average price in 2022', /<small>2022<\/small><b>(.*?)<\/span>/, yearTag('2022')],
      ['average price in 2024', /<small>2024<\/small><b>(.*?)<\/span>/, yearTag('2024')],
      [
        'cheapest and dearest bun',
        /går fra (\d+ til \d+) kr\./,
        `${Math.min(...prices)} til ${Math.max(...prices)}`,
      ],
      [
        'reviews in August 2024',
        /Datasættet har (\d+) til og med 21\. august 2024/,
        dates.filter(date => date <= '2024-08-21').length,
      ],
    ],
    'regnskab/index.html': [
      ['reviews in the description', /name="description" content="Fem år, (\d+) boller/, reviews],
      ['reviews in the share text', /og:description" content="Fem år, (\d+) boller/, reviews],
    ],
    'llms.txt': [
      ['reviews in the overview', /turn the same (\d+) reviews/, reviews],
      ['places on the map', /(\d+) places from Bolle med Ost's \d+ reviews/, places],
      ['reviews on the map', /places from Bolle med Ost's (\d+) reviews/, reviews],
      ['unvisited places', /adds (\d+) other bakeries/, flere.length],
      ['places on the ballot', /among (\d+) cafés and bakeries/, kandidater.length],
      [
        'places on the exchange',
        /(\d+) tickers with a price/,
        buildMarket(steder, new Date()).tickers.length,
      ],
      ['prices in the index', /(\d+) prices with year/, pricedVisits(steder).length],
      ['scores that were computed again', /reproduces all (\d+) of their/, reviews],
      ['reviews in the checks', /scores against all (\d+) of/, reviews],
      ['reviews in the sources', /dataset of (\d+) reviews/, reviews],
    ],
  };
  for (const [path, claims] of Object.entries(written)) {
    const text = read(path);
    for (const [name, pattern, wanted] of claims) {
      const found = pattern.exec(text)?.[1] ?? 'not found';
      check(`${path}: ${name}`, found === String(wanted), `${found}, the data says ${wanted}`);
    }
  }
  const pitch = read('pitch/index.html');
  const row = ({ place, pris, bmo }) =>
    `${place.navn}|${place.by}|${danish(pris)}|${danish(bmo.toFixed(1))}`;
  const plain = text => text.replaceAll('&amp;', '&').replaceAll('&#39;', "'");
  const table = [
    ...pitch.matchAll(/<tr><td>(.*?)<\/td><td>(.*?)<\/td><td>(.*?)<\/td><td>(.*?)<\/td><\/tr>/g),
  ].map(cells => cells.slice(1).map(plain).join('|'));
  const rows = table.filter(cells => withPrice.some(visit => row(visit) === cells));
  same(
    'pitch: the table of prices holds every review with a price',
    rows.sort(),
    withPrice.map(row).sort(),
  );
};

for (const suite of [listSuite, mapSuite, serverSuite, pageSuite, writtenSuite]) suite();
const mondays = { t: [[[480, 900]], [], [], [], [], [], []] };
const afterMonday = openingStatus(mondays, { day: 0, minutes: 960 });
check(
  'open one day a week: the next opening is a week ahead',
  afterMonday.daysAhead === 7 && afterMonday.opens === 480,
  JSON.stringify(afterMonday),
);
check(
  'open one day a week: the text says which day',
  openingStatusText(afterMonday) === 'Lukket, åbner mandag kl. 8',
  openingStatusText(afterMonday),
);

finish();
