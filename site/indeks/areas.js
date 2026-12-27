import { byId, make, makeSvg } from '../assets/js/core/elements.js';
import { joinWithAnd } from '../assets/js/core/text.js';
import { fill } from './dom.js';
import { date, decimal, kr, kroner, percentChange, whole } from './format.js';
import { FEW_IN_AREA } from './facts.js';
import { holm } from './stats.js';
import { addHit } from './tooltip.js';
import { markPending, sideOf } from './wording.js';

const NEUTRAL_HEADING = 'Prisen område for område';
const CEILING = 60;
const LEVEL = 0.05;

const box = byId('omr');
const heading = byId('omr-h');
const modelLine = byId('omr-model');
const table = byId('omr-tabel');

const effectOf = (models, name) => models.index.areas.find(area => area.area === name);

const testedAreas = models => {
  const tested = models.index.areas.filter(area => area.bootstrap);
  const adjusted = holm(tested.map(area => area.p));
  return tested.map((area, i) => ({ ...area, holm: adjusted[i] }));
};

const headingFor = (named, dearer, cheaper, base) => {
  const names = areas => joinWithAnd(areas.map(area => area.area));
  if (!named.length) return 'Ingen områder skiller sig tydeligt ud';
  if (dearer.length && cheaper.length)
    return `${names(dearer)} er dyrere og ${names(cheaper)} billigere end ${base}`;
  return `${names(named)} er ${dearer.length ? 'dyrere' : 'billigere'} end ${base}`;
};

const describeArea = ({ area, ratio, bootstrap }) => {
  const change = percentChange(ratio);
  const { lower, upper } = bootstrap;
  const [low, high] = change > 0 ? [lower, upper] : [2 - upper, 2 - lower];
  return `${area} ${whole(Math.abs(change))}\u00a0% ${change > 0 ? 'dyrere' : 'billigere'} (95\u00a0%: ${whole(percentChange(low))} til ${whole(percentChange(high))}\u00a0%)`;
};

const writeHeading = (facts, models) => {
  const ready = Boolean(models.index.areas.some(area => area.bootstrap));
  const base = models.index.areas[0].area;
  if (!ready) {
    heading.textContent = NEUTRAL_HEADING;
    modelLine.textContent = `Når år og BMO-score holdes fast, ligger områderne tæt på ${base}, og de fleste forskelle kan være tilfældige.`;
    markPending(modelLine, true);
    return;
  }
  const tested = testedAreas(models);
  const named = tested.filter(area => area.holm <= LEVEL && sideOf(area.bootstrap));
  const dearer = named.filter(area => area.ratio > 1);
  const cheaper = named.filter(area => area.ratio < 1);
  heading.textContent = headingFor(named, dearer, cheaper, base);
  const details = named.map(describeArea);
  modelLine.textContent = `Når år og BMO-score holdes fast, er ${
    details.length
      ? `${joinWithAnd(details)} end ${base}. Forskellen holder, også når alle ${tested.length} områder prøves på én gang.`
      : `ingen af de ${tested.length} områder tydeligt dyrere eller billigere end ${base}.`
  }`;
  markPending(modelLine, false);
};

const scaleFor = (width, low) => p =>
  5 + ((Math.min(p, CEILING) - low) / (CEILING - low)) * (width - 10);

// Prices above the ceiling are drawn as arrows, side by side at the right edge.
const spotsFor = (area, x) => {
  let pinned = 0;
  return area.visits.map((visit, index) => [
    visit.pris > CEILING ? x(CEILING) - 9 * pinned++ : x(visit.pris),
    13 + ((index % 3) - 1) * 4,
    visit,
  ]);
};

const dot = (cx, cy, price) =>
  price > CEILING
    ? makeSvg('path', {
        d: `M${cx - 4} ${cy - 4.5}L${cx + 4} ${cy}L${cx - 4} ${cy + 4.5}Z`,
        class: 'prik',
      })
    : makeSvg('circle', { cx, cy, r: 4, class: 'prik' });

const hitsFor = spots => {
  const hits = makeSvg('g');
  for (const [cx, cy, visit] of spots)
    addHit(hits, cx, cy, {
      label: `${visit.navn}, ${visit.by}, ${kr(visit.pris)}`,
      title: visit.navn,
      lines: [
        `${visit.by}, ${date(visit.dato)}`,
        `${kr(visit.pris)}${visit.bmo != null ? `, BMO-score ${decimal(visit.bmo)}` : ''}`,
      ],
    });
  return hits;
};

const drawStrip = (strip, area, low) => {
  const width = Math.max(80, strip.clientWidth);
  const x = scaleFor(width, low);
  const range = area.interval
    ? `, 95\u00a0%: ${kroner(area.interval.lower)} til ${kr(area.interval.upper)}`
    : '';
  const svg = makeSvg('svg', {
    viewBox: `0 0 ${width} 26`,
    role: 'img',
    'aria-label': `${area.name}: typisk ${kr(area.median)}${range}`,
  });
  svg.append(makeSvg('line', { x1: 0, x2: width, y1: 13, y2: 13, class: 'gitter' }));
  if (area.interval)
    svg.append(
      makeSvg('rect', {
        x: x(area.interval.lower) - 3,
        y: 3,
        width: x(area.interval.upper) - x(area.interval.lower) + 6,
        height: 20,
        rx: 6,
        class: 'interval',
      }),
    );
  const spots = spotsFor(area, x);
  for (const [cx, cy, visit] of spots) svg.append(dot(cx, cy, visit.pris));
  svg.append(
    makeSvg('line', { x1: x(area.median), x2: x(area.median), y1: 2, y2: 24, class: 'median' }),
  );
  svg.append(hitsFor(spots));
  strip.replaceChildren(svg);
};

export const drawAreas = facts => {
  const rows = facts.areas.map(area => {
    const few = area.n < FEW_IN_AREA;
    const row = make('div', `omr-rad${few ? ' faa' : ''}`);
    const name = make('div');
    const strip = make('div');
    name.append(
      make('b', null, area.name),
      make('small', null, `${area.n} besøg${few ? ', få' : ''}`),
    );
    row.append(name, strip, make('b', null, kr(area.median)));
    return { row, strip, area };
  });
  const scale = make('div', 'omr-skala');
  const low = Math.min(20, Math.floor(Math.min(...facts.prices) / 10) * 10);
  const above = facts.prices.some(price => price > CEILING);
  box.replaceChildren(...rows.map(line => line.row), scale);
  for (const { strip, area } of rows) drawStrip(strip, area, low);
  fill(
    scale,
    ['span', `${low}\u00a0kr.`],
    ['span', `${(low + CEILING) / 2}\u00a0kr.`],
    ['span', `${CEILING}${above ? '+' : ''}\u00a0kr.`],
  );
};

const signOf = change => {
  if (change > 0) return '+';
  return change < 0 ? '−' : '';
};

const effectText = (effect, base) => {
  if (effect.area === base) return 'basis';
  const change = percentChange(effect.ratio);
  return `${signOf(change)}${whole(Math.abs(change))}\u00a0%`;
};

const writeTable = (facts, models) => {
  const head = make('tr');
  for (const text of [
    'Område',
    'Besøg',
    'Typisk pris',
    '95\u00a0%',
    `Mod ${models.index.areas[0].area}`,
    '95\u00a0%',
  ])
    head.append(make('th', null, text));
  const body = make('tbody');
  for (const area of facts.areas) {
    const effect = effectOf(models, area.name);
    const row = make('tr');
    for (const text of [
      area.name,
      String(area.n),
      kr(area.median),
      area.interval ? `${kroner(area.interval.lower)} til ${kr(area.interval.upper)}` : 'for få',
      effectText(effect, models.index.areas[0].area),
      effect.bootstrap
        ? `${whole(percentChange(effect.bootstrap.lower))} til ${whole(percentChange(effect.bootstrap.upper))}\u00a0%`
        : '',
    ])
      row.append(make('td', null, text));
    body.append(row);
  }
  const thead = make('thead');
  thead.append(head);
  table.replaceChildren(thead, body);
};

export const renderAreas = (facts, models) => {
  writeHeading(facts, models);
  writeTable(facts, models);
};
