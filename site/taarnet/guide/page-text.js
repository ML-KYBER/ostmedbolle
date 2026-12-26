import { oneDecimal } from '../../assets/js/core/text.js';

const NOT_GIVEN = 'ikke oplyst';

export const gradeText = grade => (Number.isFinite(grade) ? oneDecimal(grade) : NOT_GIVEN);

export const cheeseText = niche => niche.cheeseType ?? NOT_GIVEN;

export const summaryOf = niche => `${niche.name}, ${niche.area}, ${gradeText(niche.total)}`;

const FOLDS = [
  [/æ/g, 'ae'],
  [/ø/g, 'o'],
  [/å/g, 'a'],
];

const fold = text =>
  FOLDS.reduce(
    (rest, [pattern, plain]) => rest.replace(pattern, plain),
    text.toLocaleLowerCase('da'),
  )
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export const searchNiches = (niches, query, limit = 6) => {
  const needle = fold(query.trim());
  if (!needle) return [];
  return niches
    .map(niche => ({
      niche,
      name: fold(niche.name).indexOf(needle),
      area: fold(niche.area).indexOf(needle),
    }))
    .filter(match => match.name >= 0 || match.area >= 0)
    .sort(
      (a, b) =>
        (a.name < 0) - (b.name < 0) ||
        (a.name > 0) - (b.name > 0) ||
        a.niche.name.length - b.niche.name.length ||
        a.niche.name.localeCompare(b.niche.name, 'da'),
    )
    .slice(0, limit)
    .map(match => match.niche);
};
