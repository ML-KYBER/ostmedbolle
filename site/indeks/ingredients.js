import { byId, make } from '../assets/js/core/elements.js';
import { capitalise, joinWithAnd } from '../assets/js/core/text.js';
import { fill } from './dom.js';
import { decimal, direction, kr, percentChange } from './format.js';
import { priser } from './data.js';
import { SERIES } from './facts.js';
import { COMPARED, markPending, sideOf } from './wording.js';

const MADE_OF = { brod: 'brød', ost: 'ost', smor: 'smør' };
const NEUTRAL_HEADING = 'Bollen og det, den er lavet af';
const TRACK = 70;
// Dearer, about the same and cheaper, in that order.
const SIDES = ['1', '0', '-1'];

const heading = byId('ing-h');
const bars = byId('ing');
const verdict = byId('ing-dom');

const nameOf = key => (key === 'alt' ? 'priserne generelt' : priser[key].kort.toLowerCase());

const rateText = rate => {
  const value = Math.round(percentChange(rate) * 10) / 10;
  return `${direction(value)} ${decimal(Math.abs(value))}\u00a0%`.trim();
};

const rowsOf = models => {
  const bun = models.trend.perYear;
  return [
    {
      key: 'bolle',
      name: 'Bollen med ost',
      rate: bun.ratio,
      interval: bun.bootstrap,
      end: bun.hc3.upper,
    },
    ...SERIES.map(key => ({
      key,
      name: priser[key].kort,
      rate: bun.ratio / models.trendBy[key].perYear.ratio,
    })),
  ].sort((a, b) => b.rate - a.rate);
};

const drawBars = models => {
  const rows = rowsOf(models);
  const highest = Math.max(...rows.map(r => percentChange(r.end ?? r.rate)), 1);
  const position = rate => (Math.max(0, percentChange(rate)) / highest) * TRACK;
  bars.replaceChildren(
    ...rows.map(row => {
      const line = make('div', `bj${row.key === 'bolle' ? ' bolle' : ''}`);
      const track = make('div', 'spor');
      const fillBar = make('i', 'fyld');
      const label = make('b', null, rateText(row.rate));
      fillBar.style.setProperty('--bredde', `${position(row.rate)}%`);
      label.style.setProperty('--plads', `${position(row.end ?? row.rate)}%`);
      track.append(fillBar);
      if (row.interval) {
        const whisker = make('i', 'knurhaar');
        whisker.style.left = `${position(row.interval.lower)}%`;
        whisker.style.width = `${position(row.interval.upper) - position(row.interval.lower)}%`;
        track.append(whisker);
        line.title = `95\u00a0%: ${decimal(percentChange(row.interval.lower))} til ${decimal(percentChange(row.interval.upper))}\u00a0% om året`;
      }
      track.append(label);
      line.append(make('span', null, row.name), track);
      return line;
    }),
  );
};

const groupsOf = (models, keys) => {
  const groups = { 1: [], 0: [], '-1': [] };
  for (const key of keys) {
    const { bootstrap, hc3 } = models.trendBy[key].perYear;
    groups[sideOf(bootstrap ?? hc3)].push(key);
  }
  return groups;
};

const headingFrom = models => {
  const keys = Object.keys(MADE_OF);
  const groups = groupsOf(models, keys);
  const shared = SIDES.find(side => groups[side].length === keys.length);
  if (shared) return `Bollen steg ${COMPARED[shared]} det, den er lavet af`;
  return `Bollen steg ${SIDES.filter(side => groups[side].length)
    .map(side => `${COMPARED[side]} ${joinWithAnd(groups[side].map(key => MADE_OF[key]))}`)
    .join(', ')}`;
};

const writeVerdict = models => {
  const groups = groupsOf(models, SERIES);
  const ready = Boolean(models.trend.perYear.bootstrap);
  fill(
    verdict,
    ...SIDES.filter(side => groups[side].length).flatMap(side => [
      ['b', `${capitalise(COMPARED[side])}`],
      ` ${joinWithAnd(groups[side].map(nameOf))}. `,
    ]),
  );
  markPending(verdict, !ready);
  heading.textContent = ready ? headingFrom(models) : NEUTRAL_HEADING;
};

const writeKit = facts => {
  const [first, last] = [
    facts.years[0],
    facts.years.find(y => y.year === facts.latest.years.at(-1)),
  ];
  if (first?.kit == null || last?.kit == null) return;
  fill(
    byId('kit'),
    'Hele kittet, altså bolle, kaffe og noget sødt, kostede typisk ',
    ['b', kr(first.kit)],
    ` i ${first.year} (${first.kitN} besøg) og `,
    ['b', kr(last.kit)],
    ` i ${last.year} (${last.kitN} besøg).`,
  );
};

export const renderIngredients = (facts, models) => {
  drawBars(models);
  writeVerdict(models);
  writeKit(facts);
  byId('ing-forklar').textContent =
    `Stigningen om året fra ${facts.base.years[0]} til ${facts.years.at(-1).year}. Bollen er regnet over alle ${facts.n} besøg, og stregen viser, hvor den med 95\u00a0% sikkerhed ligger. Resten er Danmarks Statistiks prisindeks for hele landet, målt i de samme måneder som besøgene.`;
};
