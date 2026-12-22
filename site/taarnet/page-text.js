const MONTHS = new Intl.DateTimeFormat('da-DK', { dateStyle: 'long' });
const MONTH_YEAR = new Intl.DateTimeFormat('da-DK', { month: 'long', year: 'numeric' });

const dateOf = date => new Date(`${date}T12:00:00`);

export const NOT_GIVEN = 'ikke oplyst';

export const gradeText = grade =>
  Number.isFinite(grade) ? grade.toFixed(1).replace('.', ',') : NOT_GIVEN;

export const priceText = price =>
  price == null ? NOT_GIVEN : `${String(price).replace('.', ',')} kr.`;

export const dateText = date => MONTHS.format(dateOf(date));

export const monthText = date => MONTH_YEAR.format(dateOf(date));

export const cheeseText = niche => niche.cheeseType ?? NOT_GIVEN;

export const summaryOf = niche => `${niche.name}, ${niche.area}, ${gradeText(niche.total)}`;

const FOLDS = [
  [/æ/g, 'ae'],
  [/ø/g, 'o'],
  [/å/g, 'a'],
];

export const fold = text =>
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
