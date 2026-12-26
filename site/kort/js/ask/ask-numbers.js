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

const operatorAt = (tokens, i) => {
  const word = tokens[i]?.word;
  if (COMPARATORS[word]) return { ops: [COMPARATORS[word]], unit: null, len: 1 };
  if (word === 'mellem') return { ops: ['>=', '<='], unit: null, len: 1 };
  if (!['billigere', 'dyrere', 'bedre'].includes(word) || tokens[i + 1]?.word !== 'end')
    return null;
  return {
    ops: [word === 'billigere' ? '<' : '>'],
    unit: word === 'bedre' ? 'bmo' : 'pris',
    len: 2,
  };
};

const valuesAt = (tokens, i, count) => {
  const first = numberOf(tokens[i]?.word ?? '');
  if (first == null) return null;
  if (count === 1) return { values: [first], len: 1 };
  const second = tokens[i + 1]?.word === 'og' ? numberOf(tokens[i + 2]?.word ?? '') : null;
  if (second == null) return null;
  return { values: [first, second].sort((a, b) => a - b), len: 3 };
};

const parseComparison = (tokens, i, givenUnit = null) => {
  const operator = operatorAt(tokens, i);
  if (!operator) return null;
  const { ops } = operator;
  const valuesFrom = i + operator.len;
  const found = valuesAt(tokens, valuesFrom, ops.length);
  if (!found) return null;
  const { values } = found;
  const after = unitAfter(tokens, valuesFrom + found.len);
  const guessedUnit = Math.max(...values) >= MIN_PRICE_VALUE ? 'pris' : 'bmo';
  const field = givenUnit ?? operator.unit ?? after.unit ?? guessedUnit;
  return {
    len: operator.len + found.len + after.len,
    apply: query => ops.forEach((op, k) => query.where.push({ field, op, value: values[k] })),
  };
};

const isLimit = n => n >= 1 && n <= MAX_LIMIT;

const parseTop = (tokens, i) => {
  const n = numberOf(tokens[i + 1]?.word ?? '');
  if (!isLimit(n)) return null;
  return {
    len: 2,
    apply: query => {
      query.limit = n;
      setSort(query, 'score', true);
    },
  };
};

const parseCount = (tokens, i) => {
  const n = numberOf(tokens[i].word);
  if (n == null) return null;
  const next = tokens[i + 1]?.word;
  if (next === 'kr' || next === 'kroner')
    return { len: 2, apply: query => query.where.push({ field: 'pris', op: '<=', value: n }) };
  if (['besog', 'gange', 'gang'].includes(next))
    return { len: 2, apply: query => (query.minVisits = Math.max(query.minVisits, n)) };
  if (Number.isInteger(n) && isLimit(n)) return { len: 1, apply: query => (query.limit = n) };
  return null;
};

export const matchNumber = (tokens, i) => {
  const { word } = tokens[i];
  if (UNIT_WORDS[word]) {
    const comparison = parseComparison(tokens, i + 1, UNIT_WORDS[word]);
    if (comparison) return { ...comparison, len: comparison.len + 1 };
  }
  const comparison = parseComparison(tokens, i);
  if (comparison) return comparison;
  return word === 'top' ? parseTop(tokens, i) : parseCount(tokens, i);
};
