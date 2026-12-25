import { AXES, axisValues } from './taste-logic.js';
import { createElement, createSvgElement, formatScore, reducedMotion } from '../core/helpers.js';

const ESTIMATE_NOTE = 'Folkets form er et skøn ud fra folkets score.';
const RADIUS = 88;
const LABEL_GAP = 6;
const RINGS = [1 / 3, 2 / 3, 1];
const SHAPE_DELAY = 140;
const SHAPE_MS = 650;

const angleOf = i => ((-90 + i * 72) * Math.PI) / 180;

const pointAt = (i, fraction) => [
  Math.cos(angleOf(i)) * RADIUS * fraction,
  Math.sin(angleOf(i)) * RADIUS * fraction,
];

const pointsOf = fractions =>
  fractions
    .map((fraction, i) =>
      fraction == null
        ? null
        : pointAt(i, fraction)
            .map(n => n.toFixed(1))
            .join(','),
    )
    .filter(Boolean)
    .join(' ');

const axisText = (profile, key) => {
  if (key === 'pris') return profile.pris == null ? 'ukendt' : `${Math.round(profile.pris)} kr.`;
  if (key === 'eventyr') return `${formatScore(profile.km)} km`;
  return profile[key] == null ? 'ukendt' : formatScore(profile[key]);
};

const anchorFor = x => {
  if (x > 4) return 'start';
  return x < -4 ? 'end' : 'middle';
};

const labelDrop = y => {
  if (y < -4) return -LABEL_GAP;
  return y > 4 ? LABEL_GAP + 8 : 4;
};

const labelFor = (axis, i) => {
  const [x, y] = pointAt(i, 1),
    label = createSvgElement('text', {
      class: 'smag-etiket',
      x: (x + Math.sign(x) * LABEL_GAP).toFixed(1),
      y: (y + labelDrop(y)).toFixed(1),
      'text-anchor': anchorFor(x),
    });
  label.textContent = axis.label;
  return label;
};

const buildLegend = series => {
  const legend = createElement('ul', 'smag-forklaring');
  for (const { name, className } of series) {
    const item = createElement('li'),
      key = createSvgElement('svg', {
        viewBox: '0 0 28 12',
        class: 'smag-nogle',
        'aria-hidden': 'true',
      });
    key.append(createSvgElement('path', { d: 'M3 6h22', class: `smag-streg ${className}` }));
    item.append(key, name);
    legend.append(item);
  }
  return legend;
};

const buildTable = series => {
  const details = createElement('details', 'smag-tabel'),
    table = createElement('table'),
    head = createElement('tr');
  head.append(createElement('th', null, 'Akse'));
  for (const { name } of series) head.append(createElement('th', null, name));
  table.append(head);
  for (const axis of AXES) {
    const row = createElement('tr');
    row.append(createElement('th', null, axis.label));
    for (const { profile } of series)
      row.append(createElement('td', null, axisText(profile, axis.key)));
    table.append(row);
  }
  details.append(createElement('summary', null, 'Se tallene som tabel'), table);
  if (series.some(entry => entry.className === 'smag-folk'))
    details.append(createElement('p', 'fint', ESTIMATE_NOTE));
  return details;
};

const axisNames = () => {
  const names = AXES.map(axis => axis.label.toLowerCase());
  return `${names.slice(0, -1).join(', ')} og ${names.at(-1)}`;
};

export const buildRadar = series => {
  const svg = createSvgElement('svg', {
      viewBox: '-164 -106 290 198',
      class: 'smag-radar',
      role: 'group',
      'aria-label': `Radardiagram over smagsprofilen med akserne ${axisNames()}. Tallene står i tabellen under.`,
    }),
    tip = createElement('p', 'smag-tip', 'Tryk på en akse for tallene.'),
    shapes = [];
  tip.setAttribute('aria-live', 'polite');
  for (const fraction of RINGS)
    svg.append(
      createSvgElement('polygon', {
        class: 'smag-ring',
        points: pointsOf(AXES.map(() => fraction)),
      }),
    );
  const fractions = series.map(entry => axisValues(entry.profile));
  fractions.forEach((values, s) => {
    const shape = createSvgElement('polygon', {
      class: `smag-form ${series[s].className}`,
      points: pointsOf(values),
    });
    shapes.push(shape);
    svg.append(shape);
  });
  const dots = [];
  AXES.forEach((axis, i) => {
    const [x, y] = pointAt(i, 1),
      group = createSvgElement('g', { class: 'smag-akse', tabindex: '0', role: 'img' }),
      summary = `${axis.label}: ${series.map(e => `${e.name === 'BMO' ? e.name : e.name.toLowerCase()} ${axisText(e.profile, axis.key)}`).join(', ')}`;
    group.setAttribute('aria-label', summary);
    group.append(
      createSvgElement('line', {
        class: 'smag-eger',
        x1: 0,
        y1: 0,
        x2: x.toFixed(1),
        y2: y.toFixed(1),
      }),
      createSvgElement('line', {
        class: 'smag-hit',
        x1: 0,
        y1: 0,
        x2: x.toFixed(1),
        y2: y.toFixed(1),
      }),
      labelFor(axis, i),
    );
    series.forEach((entry, s) => {
      if (fractions[s][i] == null) return;
      const [dx, dy] = pointAt(i, fractions[s][i]),
        dot = createSvgElement('circle', {
          class: `smag-prik ${entry.className}`,
          cx: dx.toFixed(1),
          cy: dy.toFixed(1),
          r: 3.2,
        });
      dots.push(dot);
      group.append(dot);
    });
    const show = () => {
      tip.textContent = summary;
    };
    group.addEventListener('pointerenter', show);
    group.addEventListener('focus', show);
    group.addEventListener('click', show);
    svg.append(group);
  });
  const figure = createElement('figure', 'smag-figur');
  figure.append(svg, buildLegend(series));
  if (series.some(entry => entry.className === 'smag-folk'))
    figure.append(createElement('p', 'fint smag-skoen', ESTIMATE_NOTE));
  figure.append(tip, buildTable(series));
  const animate = () => {
    if (reducedMotion.matches) return;
    shapes.forEach((shape, i) =>
      shape.animate(
        { transform: ['scale(0)', 'scale(1)'], opacity: [0, 1] },
        {
          duration: SHAPE_MS,
          delay: 80 + i * SHAPE_DELAY,
          easing: 'cubic-bezier(.3,1.2,.5,1)',
          fill: 'backwards',
        },
      ),
    );
    dots.forEach(dot =>
      dot.animate({ opacity: [0, 1] }, { duration: 300, delay: 500, fill: 'backwards' }),
    );
  };
  return { figure, animate };
};
