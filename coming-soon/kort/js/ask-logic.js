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
  const sort = (kind, superlative) => q => setSort(q, kind, superlative);
  add(['billigste', 'billigst', 'laveste pris'], sort('pris-op', true));
  add(['billig', 'billige', 'billigt'], sort('pris-op', false));
  add(['dyreste', 'dyrest', 'hojeste pris'], sort('pris-ned', true));
  add(['dyr', 'dyre', 'dyrt'], sort('pris-ned', false));
  add(['ikke dyr', 'ikke dyre', 'ikke for dyr'], sort('pris-op', false));
  add(['bedste', 'bedst', 'hojest', 'hojeste', 'hojest bedomte', 'top'], sort('score', true));
  add(['nyeste', 'nyest', 'seneste', 'senest'], sort('nyeste', true));
  add(['ny', 'nye', 'nyt'], sort('nyeste', false));
  add(['naermeste'], q => {
    q.near = true;
    setSort(q, 'naer', true);
  });
  add(['taet pa mig', 'taet pa', 'i naerheden', 'naerheden', 'naer mig', 'naer'], q => {
    q.near = true;
    setSort(q, 'naer');
  });
  add(
    ['aben', 'abent', 'abne', 'abner', 'aben nu', 'abent nu', 'abne nu'],
    q => (q.openNow = true),
  );
  add(['genbesogt', 'genbesogte', 'genbesog', 'gensyn', 'flere besog', 'flere gange'], q => {
    q.minVisits = Math.max(q.minVisits, 2);
  });
  add(
    ['overrask mig', 'overrask', 'tilfaeldig', 'tilfaeldige', 'tilfaeldigt', 'random', 'vilkarlig'],
    q => {
      q.random = true;
      q.limit = 1;
    },
  );
  add(['kaffe', 'kaffen'], sort('kaffe', false));
  add(['sodt', 'sode', 'sod', 'kage', 'kager'], sort('sodt', false));
  add(['smor'], sort('smor', false));
  add(['kbh', 'kobenhavn', 'cph'], q => (q.copenhagen = true));
  for (const place of places) {
    const area = place.by;
    phrases.set(
      tokenise(area)
        .map(token => token.word)
        .join(' '),
      q => addUnique(q.areas, area),
    );
  }
  const areaNames = new Set(places.map(place => place.by));
  for (const [alias, area] of Object.entries(AREA_ALIASES))
    if (areaNames.has(area)) phrases.set(alias, q => addUnique(q.areas, area));
  for (const family of CHEESE_FAMILIES)
    for (const words of family.words)
      phrases.set(words.join(' '), q => addUnique(q.cheeses, family.label));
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
  let best = null,
    bestDistance = limit + 1,
    tied = false;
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

const SORTS = {
  'pris-op': (a, b) => a.pris - b.pris,
  'pris-ned': (a, b) => b.pris - a.pris,
  score: (a, b) => b.bmo - a.bmo,
  nyeste: (a, b) => (a.dato < b.dato ? 1 : a.dato > b.dato ? -1 : 0),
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

export const createAsker = places => {
  const phrases = buildPhrases(places),
    cheeseSets = buildCheeseSets(places),
    ignored = new Set([...STOPWORDS, ...SINGULAR_WORDS, ...PLURAL_WORDS]),
    vocabulary = [...new Set([...phrases.keys(), ...ignored])].filter(word => !word.includes(' '));
  const longest = Math.max(...[...phrases.keys()].map(key => key.split(' ').length));

  const parse = text => {
    const q = emptyQuery(),
      tokens = tokenise(text);
    q.empty = tokens.length === 0;
    for (let i = 0; i < tokens.length; i++) {
      const numeric = matchNumber(tokens, i);
      if (numeric) {
        numeric.apply(q);
        q.understood++;
        i += numeric.len - 1;
        continue;
      }
      let matched = false;
      for (let len = Math.min(longest, tokens.length - i); len >= 1 && !matched; len--) {
        const apply = phrases.get(
          tokens
            .slice(i, i + len)
            .map(token => token.word)
            .join(' '),
        );
        if (!apply) continue;
        apply(q);
        q.understood++;
        i += len - 1;
        matched = true;
      }
      if (matched) continue;
      const word = tokens[i].word;
      if (ignored.has(word)) {
        if (SINGULAR_WORDS.includes(word)) q.singular = true;
        if (PLURAL_WORDS.includes(word)) q.plural = true;
        continue;
      }
      const near = nearestWord(word, vocabulary);
      if (near && phrases.has(near)) {
        phrases.get(near)(q);
        q.understood++;
      } else if (near) {
        if (SINGULAR_WORDS.includes(near)) q.singular = true;
        if (PLURAL_WORDS.includes(near)) q.plural = true;
      } else q.unknown.push(tokens[i].raw);
    }
    if (q.near) setSort(q, 'naer');
    q.sort ??= 'score';
    if (q.random) q.limit = 1;
    else if (q.limit == null && q.superlative)
      q.limit = q.singular && !q.plural ? 1 : DEFAULT_LIMIT;
    else if (q.limit == null && q.near) q.limit = NEARBY_LIMIT;
    q.nonsense = q.understood === 0 && q.unknown.length > 0;
    return q;
  };

  const answer = (q, context) => {
    const hasPosition = Boolean(context.distance);
    const useDistance = q.near && hasPosition;
    let unknownHours = 0;
    const found = [];
    places.forEach((place, index) => {
      if (place.lukket) return;
      if (q.areas.length && !q.areas.includes(place.by)) return;
      if (q.copenhagen && !context.inCopenhagen(place)) return;
      if (q.cheeses.length && !q.cheeses.some(label => cheeseSets.get(label).has(index))) return;
      if (q.minVisits && place.besog.length < q.minVisits) return;
      for (const { field, op, value } of q.where) {
        const have = scoreOf(place, field);
        if (have == null || !COMPARE[op](have, value)) return;
      }
      if (q.openNow) {
        const open = context.openState(place);
        if (open === null) unknownHours++;
        if (open !== true) return;
      }
      const visit = place.besog[0];
      found.push({ index, ...visit, distance: useDistance ? context.distance(place) : 0 });
    });
    const kind = q.sort === 'naer' && !useDistance ? 'score' : q.sort,
      field = SORT_FIELDS[kind],
      byScore = (a, b) => (b.bmo ?? -1) - (a.bmo ?? -1) || a.index - b.index;
    found.sort((a, b) => {
      const aMissing = a[field] == null,
        bMissing = b[field] == null;
      if (aMissing !== bMissing) return aMissing ? 1 : -1;
      return aMissing ? byScore(a, b) : SORTS[kind](a, b) || byScore(a, b);
    });
    let picked = found;
    if (q.random && found.length) picked = [found[Math.floor(context.random() * found.length)]];
    else if (q.limit) picked = found.slice(0, q.limit);
    return {
      indices: picked.map(item => item.index),
      total: found.length,
      unknownHours,
      needsLocation: q.near && !hasPosition,
    };
  };

  return { parse, answer, readback: (q, hasPosition) => readback(q, hasPosition) };
};
