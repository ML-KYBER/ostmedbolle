const ON_PLACES = new Set([
  'Nørrebro',
  'Østerbro',
  'Vesterbro',
  'Amager',
  'Frederiksberg',
  'Christianshavn',
]);

const SUPERLATIVES = {
  'pris-op': 'billigste',
  'pris-ned': 'dyreste',
  score: 'bedste',
  nyeste: 'senest besøgte',
  naer: 'nærmeste',
};

const DIMENSION_NAMES = { kaffe: 'kaffe', sodt: 'sødt', smor: 'smør' };

const TAILS = {
  'pris-op': 'billigste først',
  'pris-ned': 'dyreste først',
  score: 'højeste score først',
  nyeste: 'nyeste besøg først',
  naer: 'nærmeste først',
  kaffe: 'bedste kaffe først',
  sodt: 'bedste sødt først',
  smor: 'bedste smør først',
};

const FIELD_TEXT = {
  pris: {
    unit: ' kr.',
    between: 'mellem',
    '<': 'under',
    '>': 'over',
    '<=': 'højst',
    '>=': 'mindst',
  },
  bmo: {
    unit: '',
    between: 'med score mellem',
    '<': 'med score under',
    '>': 'med score over',
    '<=': 'med score højst',
    '>=': 'med score mindst',
  },
};

const joinWith = (items, word) =>
  items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;

const placePhrase = query => {
  const groups = [];
  const push = (preposition, name) => {
    const last = groups[groups.length - 1];
    if (last?.preposition === preposition) last.names.push(name);
    else groups.push({ preposition, names: [name] });
  };
  for (const area of query.areas) push(ON_PLACES.has(area) ? 'på' : 'i', area);
  if (query.copenhagen) push('i', 'København');
  return groups.map(group => `${group.preposition} ${joinWith(group.names, 'og')}`).join(' og ');
};

const numberText = value => String(value).replace('.', ',');

const wherePhrase = query => {
  const parts = [];
  for (const field of ['pris', 'bmo']) {
    const rules = query.where.filter(rule => rule.field === field),
      text = FIELD_TEXT[field],
      from = rules.find(rule => rule.op === '>=' || rule.op === '>'),
      to = rules.find(rule => rule.op === '<=' || rule.op === '<');
    if (from?.op === '>=' && to?.op === '<=') {
      parts.push(
        `${text.between} ${numberText(from.value)} og ${numberText(to.value)}${text.unit}`,
      );
      continue;
    }
    for (const rule of rules) parts.push(`${text[rule.op]} ${numberText(rule.value)}${text.unit}`);
  }
  return parts.join(', ');
};

const capitalise = text => text.charAt(0).toUpperCase() + text.slice(1);

const phrase = (...parts) => capitalise(parts.filter(Boolean).join(' ').replace(/\s+/g, ' '));

const adjectivesOf = (query, bare) =>
  [
    query.openNow && (bare ? 'åben' : 'åbne'),
    query.minVisits >= 2 && (bare ? 'genbesøgt' : 'genbesøgte'),
  ]
    .filter(Boolean)
    .join(' ');

const modifiersOf = query =>
  [
    placePhrase(query),
    query.cheeses.length ? `med ${joinWith(query.cheeses, 'eller')}` : '',
    wherePhrase(query),
    query.minVisits > 2 ? `besøgt mindst ${query.minVisits} gange` : '',
    query.near ? 'tæt på dig' : '',
  ]
    .filter(Boolean)
    .join(' ');

const superlativePhrase = (query, single, noun, modifiers) => {
  const adjectives = adjectivesOf(query, false),
    dimension = DIMENSION_NAMES[query.sort];
  if (dimension)
    return phrase(
      single ? 'stedet' : `de ${query.limit}`,
      adjectives,
      single ? '' : 'steder',
      `med bedst ${dimension}`,
      modifiers,
    );
  return phrase(
    single ? 'den' : `de ${query.limit}`,
    SUPERLATIVES[query.sort],
    adjectives,
    noun,
    modifiers,
  );
};

const listPhrase = (query, single, noun, modifiers) => {
  const adjectives = adjectivesOf(query, single);
  if (query.limit) return phrase(String(query.limit), adjectives, noun, modifiers);
  return adjectives || modifiers ? phrase(adjectives, noun, modifiers) : 'Alle boller';
};

export const readback = (query, hasPosition = false) => {
  const single = query.random || query.limit === 1,
    noun = single ? 'bolle' : 'boller',
    modifiers = modifiersOf(query);
  if (query.random) return phrase('en tilfældig', adjectivesOf(query, single), noun, modifiers);
  const sort = query.sort === 'naer' && !hasPosition ? 'score' : query.sort,
    isNamed = DIMENSION_NAMES[query.sort] || (SUPERLATIVES[query.sort] && query.sort === sort);
  if (query.superlative && isNamed) return superlativePhrase(query, single, noun, modifiers);
  return `${listPhrase(query, single, noun, modifiers)}, ${TAILS[sort]}`;
};
