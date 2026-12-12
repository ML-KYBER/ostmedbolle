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
  pris: { under: 'under', over: 'over', unit: ' kr.' },
  bmo: { under: 'med score under', over: 'med score over', unit: '' },
};

const joinWith = (items, word) =>
  items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;

const placePhrase = q => {
  const groups = [];
  const push = (preposition, name) => {
    const last = groups[groups.length - 1];
    if (last?.preposition === preposition) last.names.push(name);
    else groups.push({ preposition, names: [name] });
  };
  for (const area of q.areas) push(ON_PLACES.has(area) ? 'på' : 'i', area);
  if (q.copenhagen) push('i', 'København');
  return groups.map(group => `${group.preposition} ${joinWith(group.names, 'og')}`).join(' og ');
};

const numberText = value => String(value).replace('.', ',');

const wherePhrase = q => {
  const parts = [];
  for (const field of ['pris', 'bmo']) {
    const rules = q.where.filter(rule => rule.field === field),
      text = FIELD_TEXT[field],
      from = rules.find(rule => rule.op === '>=' || rule.op === '>'),
      to = rules.find(rule => rule.op === '<=' || rule.op === '<');
    if (from?.op === '>=' && to?.op === '<=') {
      parts.push(
        `${field === 'bmo' ? 'med score ' : ''}mellem ${numberText(from.value)} og ${numberText(to.value)}${text.unit}`,
      );
      continue;
    }
    for (const rule of rules) {
      const word =
        rule.op === '<'
          ? text.under
          : rule.op === '>'
            ? text.over
            : rule.op === '<='
              ? field === 'pris'
                ? 'højst'
                : 'med score højst'
              : field === 'pris'
                ? 'mindst'
                : 'med score mindst';
      parts.push(`${word} ${numberText(rule.value)}${text.unit}`);
    }
  }
  return parts.join(', ');
};

const capitalise = text => text.charAt(0).toUpperCase() + text.slice(1);

export const readback = (q, hasPosition = false) => {
  const single = q.random || q.limit === 1,
    adjectivesFor = bare =>
      [
        q.openNow && (bare ? 'åben' : 'åbne'),
        q.minVisits >= 2 && (bare ? 'genbesøgt' : 'genbesøgte'),
      ].filter(Boolean),
    modifiers = [
      placePhrase(q),
      q.cheeses.length ? `med ${joinWith(q.cheeses, 'eller')}` : '',
      wherePhrase(q),
      q.minVisits > 2 ? `besøgt mindst ${q.minVisits} gange` : '',
      q.near ? 'tæt på dig' : '',
    ].filter(Boolean),
    noun = single ? 'bolle' : 'boller',
    tail = modifiers.join(' ');
  const join = (...parts) => capitalise(parts.filter(Boolean).join(' ').replace(/\s+/g, ' '));
  const plainAdjectives = adjectivesFor(single).join(' '),
    definiteAdjectives = adjectivesFor(false).join(' ');
  if (q.random) return join('en tilfældig', plainAdjectives, noun, tail);
  const dimension = DIMENSION_NAMES[q.sort];
  if (q.superlative && dimension)
    return join(
      single ? 'stedet' : `de ${q.limit}`,
      definiteAdjectives,
      single ? '' : 'steder',
      `med bedst ${dimension}`,
      tail,
    );
  const sorted = q.sort === 'naer' && !hasPosition ? 'score' : q.sort;
  if (q.superlative && SUPERLATIVES[q.sort] && q.sort === sorted)
    return join(
      single ? 'den' : `de ${q.limit}`,
      SUPERLATIVES[q.sort],
      definiteAdjectives,
      noun,
      tail,
    );
  const lead = q.limit
    ? join(String(q.limit), plainAdjectives, noun, tail)
    : plainAdjectives || modifiers.length
      ? join(plainAdjectives, noun, tail)
      : 'Alle boller';
  return `${lead}, ${TAILS[sorted]}`;
};
