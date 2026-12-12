export const MIN_PLACES = 3;
export const GOOD_SCORE = 4;
export const DISCIPLINES = ['score', 'price', 'count'];
export const TIERS = ['guld', 'sølv', 'bronze'];

const round1 = value => Math.round(value * 10) / 10;
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const median = values => {
  const sorted = [...values].sort((a, b) => a - b),
    n = sorted.length;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
};

const byScoreThenRecent = (a, b) =>
  b.score - a.score ||
  (a.dato < b.dato ? 1 : a.dato > b.dato ? -1 : 0) ||
  a.navn.localeCompare(b.navn, 'da');

export const rankedPlaces = places =>
  places.filter(place => place.score != null).sort(byScoreThenRecent);

export function summarise(group) {
  const places = group.places,
    scored = places.filter(place => place.score != null),
    priced = places.filter(place => place.pris != null),
    good = scored.filter(place => place.score >= GOOD_SCORE && place.pris != null),
    firsts = places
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
    const order =
      typeof left === 'string'
        ? left.localeCompare(right, 'da')
        : left === right
          ? 0
          : left < right
            ? -1
            : 1;
    return order === 0 ? tieBreak(a, b) : order * direction;
  });
}

const monthText = new Intl.DateTimeFormat('da-DK', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
export const monthOf = dato => monthText.format(new Date(`${dato}T12:00:00Z`));

const krText = value => `${Number.isInteger(value) ? value : String(value).replace('.', ',')} kr.`;
const scoreText = value => value.toFixed(1).replace('.', ',');

export function pickVerdicts(rows) {
  const eligible = rows.filter(row => row.eligible),
    scoreTop = Math.max(...eligible.map(row => row.score ?? -1)),
    cheapTop = Math.min(...eligible.map(row => row.price ?? Infinity)),
    dearTop = Math.max(...eligible.map(row => row.price ?? -1)),
    visitTop = Math.max(...rows.map(row => row.visits)),
    newest = rows
      .map(row => row.first)
      .filter(Boolean)
      .sort()
      .at(-1);
  const verdicts = new Map();
  for (const row of rows) {
    let verdict;
    if (row.eligible && row.score === scoreTop)
      verdict = ['highest', `Højest score: ${scoreText(row.score)} i snit.`];
    else if (row.eligible && row.price === cheapTop)
      verdict = ['cheapest', `Billigst: typisk ${krText(row.price)} for en bolle.`];
    else if (row.eligible && row.price === dearTop)
      verdict = ['dearest', `Dyrest: typisk ${krText(row.price)} for en bolle.`];
    else if (row.visits === visitTop)
      verdict = ['mostVisited', `Mest besøgt: ${row.visits} besøg af Bolle med Ost.`];
    else if (row.first && row.first === newest)
      verdict = ['newcomer', `Nytilkomling: først besøgt i ${monthOf(row.first)}.`];
    else if (!row.eligible)
      verdict = [
        'tooFew',
        `Kun ${row.count} ${row.count === 1 ? 'sted' : 'steder'} endnu, for få til at kæmpe om score og pris.`,
      ];
    else
      verdict = [
        'middle',
        `Midt i feltet: ${scoreText(row.score)} i snit og ${krText(row.price)} i typisk pris.`,
      ];
    verdicts.set(row.name, { id: verdict[0], text: verdict[1] });
  }
  return verdicts;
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
