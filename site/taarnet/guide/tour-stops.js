import { longDate, priceText } from '../../assets/js/core/text.js';
import { gradeText } from './page-text.js';

const best = (niches, better) =>
  niches.reduce((top, niche) => (top && !better(niche, top) ? top : niche), null);

const withValue = (niches, key) => niches.filter(niche => Number.isFinite(niche[key]));

const STOPS = [
  {
    key: 'laveste',
    label: 'Den laveste score',
    pick: niches => niches[0],
    line: niche => `${niche.name} står ved døren med ${gradeText(niche.total)}.`,
  },
  {
    key: 'billigste',
    label: 'Den billigste bolle',
    pick: niches => best(withValue(niches, 'price'), (a, b) => a.price < b.price),
    line: niche => `${niche.name} tager ${priceText(niche.price)}.`,
  },
  {
    key: 'dyreste',
    label: 'Den dyreste bolle',
    pick: niches => best(withValue(niches, 'price'), (a, b) => a.price > b.price),
    line: niche => `${niche.name} tager ${priceText(niche.price)}.`,
  },
  {
    key: 'smor',
    label: 'Mest smør',
    pick: niches => best(withValue(niches, 'butter'), (a, b) => a.butter > b.butter),
    line: niche => `${niche.name} fik ${gradeText(niche.butter)} for smørret.`,
  },
  {
    key: 'ost',
    label: 'Bedste ost',
    pick: niches => best(withValue(niches, 'cheese'), (a, b) => a.cheese > b.cheese),
    line: niche => `${niche.name} fik ${gradeText(niche.cheese)} for osten.`,
  },
  {
    key: 'aeldste',
    label: 'Den ældste anmeldelse',
    pick: niches => best(niches, (a, b) => a.date < b.date),
    line: niche => `${niche.name} blev anmeldt ${longDate(niche.date)}.`,
  },
  {
    key: 'nyeste',
    label: 'Den nyeste anmeldelse',
    pick: niches => best(niches, (a, b) => a.date > b.date),
    line: niche => `${niche.name} blev anmeldt ${longDate(niche.date)}.`,
  },
  {
    key: 'nummer-et',
    label: 'Nummer et',
    pick: niches => niches[niches.length - 1],
    line: niche => `${niche.name} står øverst med ${gradeText(niche.total)}.`,
  },
];

export const tourStops = niches => {
  if (!niches.length) return [];
  return STOPS.map(stop => {
    const niche = stop.pick(niches);
    return { key: stop.key, label: stop.label, index: niche.index, line: stop.line(niche) };
  }).sort((a, b) => a.index - b.index);
};
