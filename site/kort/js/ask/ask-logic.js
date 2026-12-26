import {
  AREA_ALIASES,
  CHEESE_FAMILIES,
  PLURAL_WORDS,
  SINGULAR_WORDS,
  STOPWORDS,
  editDistance,
  fold,
  fuzzyLimit,
  tokenise,
} from './ask-words.js';
import { addUnique, emptyQuery, setSort } from './ask-query.js';
import { matchNumber } from './ask-numbers.js';
import { readback } from './ask-readback.js';

export { addToHistory, questionFromHash, questionToHash } from './ask-links.js';
export { readback };

export const EXAMPLES = [
  'Billigste åbne bolle på Nørrebro',
  'De 3 bedste boller på Østerbro',
  'Bolle med Comté under 40 kr',
  'Bedste kaffe på Vesterbro',
  'Nyeste besøg',
  'Overrask mig',
];

const DEFAULT_LIMIT = 5;
const NEARBY_LIMIT = 10;

const buildPhrases = places => {
  const phrases = new Map();
  const add = (words, apply) => {
    for (const phrase of words) phrases.set(phrase, apply);
  };
  const sort = (kind, superlative) => query => setSort(query, kind, superlative);
  add(['billigste', 'billigst', 'laveste pris'], sort('pris-op', true));
  add(['billig', 'billige', 'billigt'], sort('pris-op', false));
  add(['dyreste', 'dyrest', 'hojeste pris'], sort('pris-ned', true));
  add(['dyr', 'dyre', 'dyrt'], sort('pris-ned', false));
  add(['ikke dyr', 'ikke dyre', 'ikke for dyr'], sort('pris-op', false));
  add(['bedste', 'bedst', 'hojest', 'hojeste', 'hojest bedomte', 'top'], sort('score', true));
  add(['nyeste', 'nyest', 'seneste', 'senest'], sort('nyeste', true));
  add(['ny', 'nye', 'nyt'], sort('nyeste', false));
  add(['naermeste'], query => {
    query.near = true;
    setSort(query, 'naer', true);
  });
  add(['taet pa mig', 'taet pa', 'i naerheden', 'naerheden', 'naer mig', 'naer'], query => {
    query.near = true;
    setSort(query, 'naer');
  });
  add(
    ['aben', 'abent', 'abne', 'abner', 'aben nu', 'abent nu', 'abne nu'],
    query => (query.openNow = true),
  );
  add(['genbesogt', 'genbesogte', 'genbesog', 'gensyn', 'flere besog', 'flere gange'], query => {
    query.minVisits = Math.max(query.minVisits, 2);
  });
  add(
    ['overrask mig', 'overrask', 'tilfaeldig', 'tilfaeldige', 'tilfaeldigt', 'random', 'vilkarlig'],
    query => {
      query.random = true;
      query.limit = 1;
    },
  );
  add(['kaffe', 'kaffen'], sort('kaffe', false));
  add(['sodt', 'sode', 'sod', 'kage', 'kager'], sort('sodt', false));
  add(['smor'], sort('smor', false));
  add(['kbh', 'kobenhavn', 'cph'], query => (query.copenhagen = true));
  for (const place of places) {
    const area = place.by;
    phrases.set(
      tokenise(area)
        .map(token => token.word)
        .join(' '),
      query => addUnique(query.areas, area),
    );
  }
  const areaNames = new Set(places.map(place => place.by));
  for (const [alias, area] of Object.entries(AREA_ALIASES))
    if (areaNames.has(area)) phrases.set(alias, query => addUnique(query.areas, area));
  for (const family of CHEESE_FAMILIES)
    for (const words of family.words)
      phrases.set(words.join(' '), query => addUnique(query.cheeses, family.label));
  return phrases;
};

const buildCheeseSets = places => {
  const sets = new Map();
  for (const family of CHEESE_FAMILIES) {
    const members = new Set();
    places.forEach((place, index) => {
      if (place.besog.some(visit => fold(visit.ostetype ?? '').includes(family.match)))
        members.add(index);
    });
    sets.set(family.label, members);
  }
  return sets;
};

const nearestWord = (word, vocabulary) => {
  const limit = fuzzyLimit(word);
  if (!limit) return null;
  let best = null;
  let bestDistance = limit + 1;
  let tied = false;
  for (const candidate of vocabulary) {
    if (Math.abs(candidate.length - word.length) > limit) continue;
    const distance = editDistance(word, candidate);
    if (distance > Math.min(limit, fuzzyLimit(candidate))) continue;
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
      tied = false;
    } else if (distance === bestDistance && candidate !== best) tied = true;
  }
  return tied ? null : best;
};

const scoreOf = (place, field) => place.besog[0][field] ?? null;

const newestFirst = (a, b) => {
  if (a.dato === b.dato) return 0;
  return a.dato < b.dato ? 1 : -1;
};

const SORTS = {
  'pris-op': (a, b) => a.pris - b.pris,
  'pris-ned': (a, b) => b.pris - a.pris,
  score: (a, b) => b.bmo - a.bmo,
  nyeste: newestFirst,
  naer: (a, b) => a.distance - b.distance,
  kaffe: (a, b) => b.kaffe - a.kaffe,
  sodt: (a, b) => b.sodt - a.sodt,
  smor: (a, b) => b.smor - a.smor,
};

const SORT_FIELDS = {
  'pris-op': 'pris',
  'pris-ned': 'pris',
  score: 'bmo',
  nyeste: 'dato',
  naer: 'distance',
  kaffe: 'kaffe',
  sodt: 'sodt',
  smor: 'smor',
};

const COMPARE = {
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
  '>': (a, b) => a > b,
  '>=': (a, b) => a >= b,
};

const noteNumber = (query, word) => {
  if (SINGULAR_WORDS.includes(word)) query.singular = true;
  if (PLURAL_WORDS.includes(word)) query.plural = true;
};

const limitOf = query => {
  if (query.random) return 1;
  if (query.limit != null) return query.limit;
  if (query.superlative) return query.singular && !query.plural ? 1 : DEFAULT_LIMIT;
  return query.near ? NEARBY_LIMIT : query.limit;
};

const byScore = (a, b) => (b.bmo ?? -1) - (a.bmo ?? -1) || a.index - b.index;

const orderBy = kind => (a, b) => {
  const field = SORT_FIELDS[kind];
  const aMissing = a[field] == null;
  const bMissing = b[field] == null;
  if (aMissing !== bMissing) return aMissing ? 1 : -1;
  return aMissing ? byScore(a, b) : SORTS[kind](a, b) || byScore(a, b);
};

export const createAsker = places => {
  const phrases = buildPhrases(places);
  const cheeseSets = buildCheeseSets(places);
  const ignored = new Set([...STOPWORDS, ...SINGULAR_WORDS, ...PLURAL_WORDS]);
  const vocabulary = [...new Set([...phrases.keys(), ...ignored])].filter(
    word => !word.includes(' '),
  );
  const longest = Math.max(...[...phrases.keys()].map(key => key.split(' ').length));

  const matchPhrase = (tokens, i) => {
    for (let len = Math.min(longest, tokens.length - i); len >= 1; len--) {
      const words = tokens.slice(i, i + len).map(token => token.word);
      const apply = phrases.get(words.join(' '));
      if (apply) return { len, apply };
    }
    return null;
  };

  const readWord = (query, { word, raw }) => {
    if (ignored.has(word)) {
      noteNumber(query, word);
      return;
    }
    const near = nearestWord(word, vocabulary);
    if (!near) query.unknown.push(raw);
    else if (phrases.has(near)) {
      phrases.get(near)(query);
      query.understood++;
    } else noteNumber(query, near);
  };

  const parse = text => {
    const query = emptyQuery();
    const tokens = tokenise(text);
    query.empty = tokens.length === 0;
    for (let i = 0; i < tokens.length; i++) {
      const match = matchNumber(tokens, i) ?? matchPhrase(tokens, i);
      if (match) {
        match.apply(query);
        query.understood++;
        i += match.len - 1;
      } else readWord(query, tokens[i]);
    }
    if (query.near) setSort(query, 'naer');
    query.sort ??= 'score';
    query.limit = limitOf(query);
    query.nonsense = query.understood === 0 && query.unknown.length > 0;
    return query;
  };

  const isWanted = (query, place, index, context) =>
    !place.lukket &&
    (!query.areas.length || query.areas.includes(place.by)) &&
    (!query.copenhagen || context.inCopenhagen(place)) &&
    (!query.cheeses.length || query.cheeses.some(label => cheeseSets.get(label).has(index))) &&
    (!query.minVisits || place.besog.length >= query.minVisits) &&
    query.where.every(({ field, op, value }) => {
      const have = scoreOf(place, field);
      return have != null && COMPARE[op](have, value);
    });

  const answer = (query, context) => {
    const hasPosition = Boolean(context.distance);
    const useDistance = query.near && hasPosition;
    const found = [];
    let unknownHours = 0;
    places.forEach((place, index) => {
      if (!isWanted(query, place, index, context)) return;
      if (query.openNow) {
        const open = context.openState(place);
        if (open === null) unknownHours++;
        if (open !== true) return;
      }
      const distance = useDistance ? context.distance(place) : 0;
      found.push({ index, ...place.besog[0], distance });
    });
    found.sort(orderBy(query.sort === 'naer' && !useDistance ? 'score' : query.sort));
    let picked = found;
    if (query.random && found.length) picked = [found[Math.floor(context.random() * found.length)]];
    else if (query.limit) picked = found.slice(0, query.limit);
    return {
      indices: picked.map(item => item.index),
      total: found.length,
      unknownHours,
      needsLocation: query.near && !hasPosition,
    };
  };

  return { parse, answer, readback };
};
