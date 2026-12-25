import { compareDates, median } from '../boersen/market.js';
import { formatKurs } from './format.js';

const MIN_PLACES = 3;
const GOOD_SCORE = 4;
const DISCIPLINES = ['score', 'price', 'count'];
export const TIERS = ['guld', 'sølv', 'bronze'];

const round1 = value => Math.round(value * 10) / 10;
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const byScoreThenRecent = (a, b) =>
  b.score - a.score || compareDates(b.dato, a.dato) || a.navn.localeCompare(b.navn, 'da');

export const rankedPlaces = places =>
  places.filter(place => place.score != null).sort(byScoreThenRecent);

export function summarise(group) {
  const { places } = group;
  const scored = places.filter(place => place.score != null);
  const priced = places.filter(place => place.pris != null);
  const good = scored.filter(place => place.score >= GOOD_SCORE && place.pris != null);
  const firsts = places
    .map(place => place.first)
    .filter(Boolean)
    .sort();
  const cheapestGood =
    [...good].sort(
      (a, b) => a.pris - b.pris || b.score - a.score || a.navn.localeCompare(b.navn, 'da'),
    )[0] ?? null;
  return {
    name: group.name,
    label: group.label,
    places,
    count: places.length,
    visits: places.reduce((sum, place) => sum + place.visits, 0),
    score: scored.length ? round1(mean(scored.map(place => place.score))) : null,
    price: priced.length ? median(priced.map(place => place.pris)) : null,
    best: rankedPlaces(places)[0] ?? null,
    cheapestGood,
    first: firsts[0] ?? null,
    eligible: places.length >= MIN_PLACES,
  };
}

const awardDiscipline = (rows, valueOf, direction) => {
  const contenders = rows.filter(row => valueOf(row) != null),
    distinct = [...new Set(contenders.map(valueOf))].sort((a, b) => direction * (b - a)),
    medals = new Map();
  for (const row of contenders) {
    const tier = distinct.indexOf(valueOf(row));
    if (tier < TIERS.length) medals.set(row.name, TIERS[tier]);
  }
  return medals;
};

export function awardMedals(summaries) {
  const eligible = summaries.filter(row => row.eligible),
    awards = {
      score: awardDiscipline(eligible, row => row.score, 1),
      price: awardDiscipline(eligible, row => row.price, -1),
      count: awardDiscipline(summaries, row => row.count, 1),
    };
  return summaries.map(row => {
    const medals = Object.fromEntries(
        DISCIPLINES.map(key => [key, awards[key].get(row.name) ?? null]),
      ),
      tally = { guld: 0, sølv: 0, bronze: 0 };
    for (const tier of Object.values(medals)) if (tier) tally[tier] += 1;
    return { ...row, medals, tally, total: tally.guld + tally.sølv + tally.bronze };
  });
}

const medalOrder = (a, b) =>
  b.tally.guld - a.tally.guld ||
  b.tally.sølv - a.tally.sølv ||
  b.tally.bronze - a.tally.bronze ||
  (b.score ?? 0) - (a.score ?? 0);

const tierWeight = tier => (tier ? TIERS.length - TIERS.indexOf(tier) : 0);

export const SORT_KEYS = {
  name: { value: row => row.label, direction: 1, text: 'Bydel' },
  count: { value: row => row.count, direction: -1, text: 'Steder' },
  score: { value: row => row.score, direction: -1, text: 'Snitscore' },
  price: { value: row => row.price, direction: 1, text: 'Median pris' },
  best: { value: row => row.best?.score ?? null, direction: -1, text: 'Bedste sted' },
  cheap: {
    value: row => row.cheapestGood?.pris ?? null,
    direction: 1,
    text: 'Billigste gode sted',
  },
  medalScore: { value: row => tierWeight(row.medals.score), direction: -1, text: 'Medalje: score' },
  medalPrice: { value: row => tierWeight(row.medals.price), direction: -1, text: 'Medalje: pris' },
  medalCount: { value: row => tierWeight(row.medals.count), direction: -1, text: 'Medalje: antal' },
  total: { value: null, direction: -1, text: 'Medaljer i alt' },
};

const compareValues = (left, right) => {
  if (typeof left === 'string') return left.localeCompare(right, 'da');
  if (left === right) return 0;
  return left < right ? -1 : 1;
};

export function sortRows(rows, key, direction = SORT_KEYS[key].direction) {
  const { value } = SORT_KEYS[key],
    flip = direction === SORT_KEYS[key].direction ? 1 : -1;
  const tieBreak = (a, b) => medalOrder(a, b) || a.label.localeCompare(b.label, 'da');
  return [...rows].sort((a, b) => {
    if (key === 'total') return flip * medalOrder(a, b) || a.label.localeCompare(b.label, 'da');
    const left = value(a),
      right = value(b);
    if (left == null && right == null) return tieBreak(a, b);
    if (left == null) return 1;
    if (right == null) return -1;
    const order = compareValues(left, right);
    return order === 0 ? tieBreak(a, b) : order * direction;
  });
}

const monthText = new Intl.DateTimeFormat('da-DK', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const monthOf = dato => monthText.format(new Date(`${dato}T12:00:00Z`));

const krText = value => `${Number.isInteger(value) ? value : String(value).replace('.', ',')} kr.`;

// What the whole field is measured against.
const recordsOf = rows => {
  const eligible = rows.filter(row => row.eligible);
  return {
    highestScore: Math.max(...eligible.map(row => row.score ?? -1)),
    lowestPrice: Math.min(...eligible.map(row => row.price ?? Infinity)),
    highestPrice: Math.max(...eligible.map(row => row.price ?? -1)),
    mostVisits: Math.max(...rows.map(row => row.visits)),
    newest: rows
      .map(row => row.first)
      .filter(Boolean)
      .sort()
      .at(-1),
  };
};

const eligibleVerdict = (row, records) => {
  if (row.score === records.highestScore)
    return { id: 'highest', text: `Højest score: ${formatKurs(row.score)} i snit.` };
  if (row.price === records.lowestPrice)
    return { id: 'cheapest', text: `Billigst: typisk ${krText(row.price)} for en bolle.` };
  if (row.price === records.highestPrice)
    return { id: 'dearest', text: `Dyrest: typisk ${krText(row.price)} for en bolle.` };
  return null;
};

const otherVerdict = (row, records) => {
  if (row.visits === records.mostVisits)
    return { id: 'mostVisited', text: `Mest besøgt: ${row.visits} besøg af Bolle med Ost.` };
  if (row.first && row.first === records.newest)
    return { id: 'newcomer', text: `Nytilkomling: først besøgt i ${monthOf(row.first)}.` };
  if (!row.eligible)
    return {
      id: 'tooFew',
      text: `Kun ${row.count} ${row.count === 1 ? 'sted' : 'steder'} endnu, for få til at kæmpe om score og pris.`,
    };
  return {
    id: 'middle',
    text: `Midt i feltet: ${formatKurs(row.score)} i snit og ${krText(row.price)} i typisk pris.`,
  };
};

export function pickVerdicts(rows) {
  const records = recordsOf(rows);
  return new Map(
    rows.map(row => [
      row.name,
      (row.eligible && eligibleVerdict(row, records)) || otherVerdict(row, records),
    ]),
  );
}

const DISCIPLINE_WORDS = { score: 'højeste score', price: 'laveste pris', count: 'flest steder' };

const joinWords = words =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} og ${words.at(-1)}` : words[0];

export function leaderText(rows) {
  const leader = sortRows(rows, 'total')[0];
  const tier = TIERS.find(name => leader.tally[name] > 0);
  if (!tier) return `${leader.label} fører bydelskampen lige nu.`;
  const won = DISCIPLINES.filter(key => leader.medals[key] === tier).map(
    key => DISCIPLINE_WORDS[key],
  );
  return `${leader.label} fører bydelskampen lige nu: ${tier} for ${joinWords(won)}.`;
}
