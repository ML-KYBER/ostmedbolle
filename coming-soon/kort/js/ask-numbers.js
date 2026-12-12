import { COMPARATORS, UNIT_WORDS, numberOf } from './ask-words.js';
import { setSort } from './ask-query.js';

const MAX_LIMIT = 50;
const MIN_PRICE_VALUE = 11;
const UNIT_PREFIXES = ['i', 'pa'];

const unitAfter = (tokens, i) => {
  const first = tokens[i]?.word;
  if (UNIT_WORDS[first] && first !== 'pris') return { unit: UNIT_WORDS[first], len: 1 };
  if (UNIT_PREFIXES.includes(first) && tokens[i + 1]?.word === 'score')
    return { unit: 'bmo', len: 2 };
  return { unit: null, len: 0 };
};

const parseComparison = (tokens, i, givenUnit = null) => {
  const word = tokens[i]?.word;
  let ops = null,
    cursor = i + 1,
    unit = givenUnit;
  if (COMPARATORS[word]) ops = [COMPARATORS[word]];
  else if (['billigere', 'dyrere', 'bedre'].includes(word) && tokens[i + 1]?.word === 'end') {
    ops = [word === 'billigere' ? '<' : '>'];
    unit ??= word === 'bedre' ? 'bmo' : 'pris';
    cursor++;
  } else if (word === 'mellem') ops = ['>=', '<='];
  if (!ops) return null;
  const first = numberOf(tokens[cursor]?.word ?? '');
  if (first == null) return null;
  const values = [first];
  cursor++;
  if (ops.length === 2) {
    const second = tokens[cursor]?.word === 'og' ? numberOf(tokens[cursor + 1]?.word ?? '') : null;
    if (second == null) return null;
    values.push(second);
    values.sort((a, b) => a - b);
    cursor += 2;
  }
  const after = unitAfter(tokens, cursor);
  cursor += after.len;
  unit ??= after.unit ?? (Math.max(...values) >= MIN_PRICE_VALUE ? 'pris' : 'bmo');
  return {
    len: cursor - i,
    apply: q => ops.forEach((op, k) => q.where.push({ field: unit, op, value: values[k] })),
  };
};

export const matchNumber = (tokens, i) => {
  const word = tokens[i].word;
  if (UNIT_WORDS[word]) {
    const comparison = parseComparison(tokens, i + 1, UNIT_WORDS[word]);
    if (comparison) return { ...comparison, len: comparison.len + 1 };
  }
  const comparison = parseComparison(tokens, i);
  if (comparison) return comparison;
  if (word === 'top') {
    const n = numberOf(tokens[i + 1]?.word ?? '');
    if (n >= 1 && n <= MAX_LIMIT)
      return {
        len: 2,
        apply: q => {
          q.limit = n;
          setSort(q, 'score', true);
        },
      };
    return null;
  }
  const n = numberOf(word);
  if (n == null) return null;
  const next = tokens[i + 1]?.word;
  if (next === 'kr' || next === 'kroner')
    return { len: 2, apply: q => q.where.push({ field: 'pris', op: '<=', value: n }) };
  if (['besog', 'gange', 'gang'].includes(next))
    return { len: 2, apply: q => (q.minVisits = Math.max(q.minVisits, n)) };
  if (Number.isInteger(n) && n >= 1 && n <= MAX_LIMIT) return { len: 1, apply: q => (q.limit = n) };
  return null;
};
