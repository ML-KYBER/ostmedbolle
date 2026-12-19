import { byId, element, fill, svgElement } from './dom.js';
import { date, decimal, kr, kroner, listOf, percentChange, whole } from './format.js';
import { FEW_IN_AREA } from './facts.js';
import { holm } from './stats.js';
import { addHit } from './tooltip.js';
import { markPending, sideOf } from './wording.js';

const NEUTRAL_HEADING = 'Prisen område for område';
const CEILING = 60;
const LEVEL = 0.05;

const box = byId('omr'),
  heading = byId('omr-h'),
  modelLine = byId('omr-model'),
  table = byId('omr-tabel');

const effectOf = (models, name) => models.index.areas.find(a => a.area === name);

const testedAreas = models => {
  const tested = models.index.areas.filter(a => a.bootstrap),
    adjusted = holm(tested.map(a => a.p));
  return tested.map((a, i) => ({ ...a, holm: adjusted[i] }));
};

const writeHeading = (facts, models) => {
  const ready = Boolean(models.index.areas.some(a => a.bootstrap)),
    base = models.index.areas[0].area;
  if (!ready) {
    heading.textContent = NEUTRAL_HEADING;
    modelLine.textContent = `Når år og BMO-score holdes fast, ligger områderne tæt på ${base}, og de fleste forskelle kan være tilfældige.`;
    markPending(modelLine, true);
    return;
  }
  const named = testedAreas(models).filter(a => a.holm <= LEVEL && sideOf(a.bootstrap)),
    dearer = named.filter(a => a.ratio > 1),
    cheaper = named.filter(a => a.ratio < 1),
    names = list => listOf(list.map(a => a.area));
  heading.textContent = !named.length
    ? 'Ingen områder skiller sig tydeligt ud'
    : dearer.length && cheaper.length
      ? `${names(dearer)} er dyrere og ${names(cheaper)} billigere end ${base}`
      : `${names(named)} er ${dearer.length ? 'dyrere' : 'billigere'} end ${base}`;
  const details = named.map(a => {
    const change = percentChange(a.ratio),
      { lower, upper } = a.bootstrap,
      [low, high] = change > 0 ? [lower, upper] : [2 - upper, 2 - lower];
    return `${a.area} ${whole(Math.abs(change))}\u00a0% ${change > 0 ? 'dyrere' : 'billigere'} (95\u00a0%: ${whole(percentChange(low))} til ${whole(percentChange(high))}\u00a0%)`;
  });
  modelLine.textContent = `Når år og BMO-score holdes fast, er ${
    details.length
      ? `${listOf(details)} end ${base}. Forskellen holder, også når alle ${testedAreas(models).length} områder prøves på én gang.`
      : `ingen af de ${testedAreas(models).length} områder tydeligt dyrere eller billigere end ${base}.`
  }`;
  markPending(modelLine, false);
};

const scaleFor = (width, low) => p =>
  5 + ((Math.min(p, CEILING) - low) / (CEILING - low)) * (width - 10);

const drawStrip = (strip, area, low) => {
  const width = Math.max(80, strip.clientWidth),
    x = scaleFor(width, low),
    svg = svgElement('svg', {
      viewBox: `0 0 ${width} 26`,
      role: 'img',
      'aria-label': `${area.name}: typisk ${kr(area.median)}${area.interval ? `, 95\u00a0%: ${kroner(area.interval.lower)} til ${kr(area.interval.upper)}` : ''}`,
    });
  svg.append(svgElement('line', { x1: 0, x2: width, y1: 13, y2: 13, class: 'gitter' }));
  if (area.interval)
    svg.append(
      svgElement('rect', {
        x: x(area.interval.lower) - 3,
        y: 3,
        width: x(area.interval.upper) - x(area.interval.lower) + 6,
        height: 20,
        rx: 6,
        class: 'interval',
      }),
    );
  let pinned = 0;
  const spots = area.visits.map((v, j) => [
    v.pris > CEILING ? x(CEILING) - 9 * pinned++ : x(v.pris),
    13 + ((j % 3) - 1) * 4,
    v,
  ]);
  for (const [cx, cy, v] of spots)
    svg.append(
      v.pris > CEILING
        ? svgElement('path', {
            d: `M${cx - 4} ${cy - 4.5}L${cx + 4} ${cy}L${cx - 4} ${cy + 4.5}Z`,
            class: 'prik',
          })
        : svgElement('circle', { cx, cy, r: 4, class: 'prik' }),
    );
  svg.append(
    svgElement('line', { x1: x(area.median), x2: x(area.median), y1: 2, y2: 24, class: 'median' }),
  );
  const hits = svgElement('g');
  for (const [cx, cy, v] of spots)
    addHit(hits, cx, cy, {
      label: `${v.navn}, ${v.by}, ${kr(v.pris)}`,
      title: v.navn,
      lines: [
        `${v.by}, ${date(v.dato)}`,
        `${kr(v.pris)}${v.bmo != null ? `, BMO-score ${decimal(v.bmo)}` : ''}`,
      ],
    });
  svg.append(hits);
  strip.replaceChildren(svg);
};

export const drawAreas = facts => {
  const rows = facts.areas.map(area => {
      const few = area.n < FEW_IN_AREA,
        row = element('div', `omr-rad${few ? ' faa' : ''}`),
        name = element('div'),
        strip = element('div');
      name.append(
        element('b', null, area.name),
        element('small', null, `${area.n} besøg${few ? ', få' : ''}`),
      );
      row.append(name, strip, element('b', null, kr(area.median)));
      return { row, strip, area };
    }),
    scale = element('div', 'omr-skala'),
    low = Math.min(20, Math.floor(Math.min(...facts.prices) / 10) * 10),
    above = facts.prices.some(p => p > CEILING);
  box.replaceChildren(...rows.map(r => r.row), scale);
  for (const { strip, area } of rows) drawStrip(strip, area, low);
  fill(
    scale,
    ['span', `${low}\u00a0kr.`],
    ['span', `${(low + CEILING) / 2}\u00a0kr.`],
    ['span', `${CEILING}${above ? '+' : ''}\u00a0kr.`],
  );
};

const writeTable = (facts, models) => {
  const head = element('tr');
  for (const text of [
    'Område',
    'Besøg',
    'Typisk pris',
    '95\u00a0%',
    `Mod ${models.index.areas[0].area}`,
    '95\u00a0%',
  ])
    head.append(element('th', null, text));
  const body = element('tbody');
  for (const area of facts.areas) {
    const effect = effectOf(models, area.name),
      change = percentChange(effect.ratio),
      row = element('tr');
    for (const text of [
      area.name,
      String(area.n),
      kr(area.median),
      area.interval ? `${kroner(area.interval.lower)} til ${kr(area.interval.upper)}` : 'for få',
      !effect.hc3
        ? 'basis'
        : `${change > 0 ? '+' : change < 0 ? '−' : ''}${whole(Math.abs(change))}\u00a0%`,
      effect.bootstrap
        ? `${whole(percentChange(effect.bootstrap.lower))} til ${whole(percentChange(effect.bootstrap.upper))}\u00a0%`
        : '',
    ])
      row.append(element('td', null, text));
    body.append(row);
  }
  const thead = element('thead');
  thead.append(head);
  table.replaceChildren(thead, body);
};

export const renderAreas = (facts, models) => {
  writeHeading(facts, models);
  writeTable(facts, models);
};
