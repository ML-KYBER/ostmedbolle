import { make } from '../assets/js/core/elements.js';
import { byId, fill } from './dom.js';
import { decimal, percentChange, whole } from './format.js';
import { SENSITIVITY_LIMIT } from './facts.js';
import { chartData, drawIndexChart } from './index-chart.js';
import { COMPARED, capital, markPending, sideOf } from './wording.js';

const headline = byId('tid-tal'),
  comparison = byId('tid-sammen'),
  sensitivity = [byId('foelsom'), byId('metode-foelsom')],
  toggles = [...document.querySelectorAll('[data-visning]')],
  box = byId('tid-graf');
let real = false,
  current = null;

const latestOf = (facts, model) =>
  model.periods.find(p => p.years.join() === facts.latest.years.join());

const yearly = effect => {
  const { lower, upper } = effect.bootstrap ?? effect.hc3;
  return `${decimal(percentChange(effect.ratio))}\u00a0% om året (${decimal(percentChange(lower))} til ${decimal(percentChange(upper))}\u00a0%)`;
};

const writeHeadline = (facts, models) => {
  const latest = latestOf(facts, models.index),
    change = percentChange(latest.ratio),
    { lower, upper } = latest.bootstrap ?? latest.hc3,
    side = sideOf({ lower, upper }),
    until = facts.latest.years.at(-1),
    pending = make(
      'span',
      null,
      ` Med 95\u00a0% sikkerhed mellem ${whole(percentChange(lower))} og ${whole(percentChange(upper))}\u00a0%.`,
    );
  markPending(pending, !latest.bootstrap);
  if (side)
    fill(
      headline,
      `En bolle fra samme område og med samme score er ${side > 0 ? 'steget' : 'faldet'} `,
      ['b', `${whole(Math.abs(change))}\u00a0%`],
      ` fra ${facts.base.years[0]} til ${until}.`,
      pending,
    );
  else
    fill(
      headline,
      'Bolleindekset står på ',
      ['b', whole(100 * latest.ratio)],
      ` i ${until} for en bolle fra samme område og med samme score.`,
      pending,
    );
};

const RATE_WORDS = { 1: 'steg bollen', 0: 'ændrede bollen sig', '-1': 'faldt bollen' };

const writeComparison = (facts, models) => {
  const { trend, trendBy } = models,
    bySide = effect => sideOf(effect.bootstrap ?? effect.hc3),
    words = [
      [trendBy.alt.perYear, 'priserne generelt'],
      [trendBy.brod.perYear, 'brød og bagværk'],
    ].map(([effect, name]) => `${capital(COMPARED[bySide(effect)])} ${name}.`);
  fill(
    comparison,
    ['b', words.join(' ')],
    ` Regnet over alle ${facts.n} besøg ${RATE_WORDS[bySide(trend.perYear)]} ${yearly(trend.perYear)}. Fratrukket priserne generelt: ${yearly(trendBy.alt.perYear)}. Fratrukket brød og bagværk: ${yearly(trendBy.brod.perYear)}.`,
  );
  markPending(comparison, !trend.perYear.bootstrap);
};

const writeSensitivity = (facts, models) => {
  const latest = latestOf(facts, models.upTo);
  for (const node of sensitivity)
    node.textContent = `Uden de dyreste boller (over ${SENSITIVITY_LIMIT}\u00a0kr.) bliver indekset ${whole(100 * latest.ratio)}.`;
};

const draw = () => {
  if (current) drawIndexChart(box, chartData(current.facts, current.models, real), { real });
};

export const renderIndexSection = (facts, models) => {
  current = { facts, models };
  byId('tid-h').textContent = `Bolleindekset, ${facts.base.years[0]} = 100`;
  writeHeadline(facts, models);
  writeComparison(facts, models);
  writeSensitivity(facts, models);
};

export const redrawIndexChart = draw;

for (const button of toggles)
  button.addEventListener('click', () => {
    real = button.dataset.visning === 'realt';
    for (const other of toggles) other.setAttribute('aria-pressed', String(other === button));
    draw();
  });
