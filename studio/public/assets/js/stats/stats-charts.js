import { h } from '../core/dom.js';
import { number } from '../core/format.js';

const NBSP = ' ';

function niceMax(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * power >= value) return step * power;
  return 10 * power;
}

export function percent(part, whole) {
  if (!whole) return '';
  return `${number(Math.round((part / whole) * 100))}${NBSP}%`;
}

export function change(now, before) {
  if (before < 20) return '';
  const diff = Math.round(((now - before) / before) * 100);
  return `${diff > 0 ? '+' : ''}${number(diff)}${NBSP}%`;
}

export function sameTimeText(weekday, now, before) {
  return [`Sidste ${weekday} til samme tid: ${number(before)}`, change(now, before)]
    .filter(Boolean)
    .join(', ');
}

function bubble(plot, describe) {
  const tip = h('div.boble', { 'aria-hidden': 'true', hidden: true });
  const show = target => {
    const index = target?.dataset.i;
    if (index === undefined) {
      tip.hidden = true;
      return;
    }
    tip.textContent = describe(index);
    tip.hidden = false;
    const box = target.getBoundingClientRect();
    const frame = plot.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const centre = box.left - frame.left + box.width / 2;
    tip.style.left = `${Math.min(Math.max(centre, half), frame.width - half)}px`;
    tip.style.top = `${box.top - frame.top}px`;
  };
  plot.addEventListener('pointermove', event => show(event.target.closest?.('[data-i]')));
  plot.addEventListener('pointerdown', event => show(event.target.closest?.('[data-i]')));
  plot.addEventListener('pointerleave', () => show(null));
  return tip;
}

export function columns({ values, marks = [], labels, describe, tall = false }) {
  const max = niceMax(Math.max(0, ...values));
  const plot = h(
    `div.soejler${tall ? '.hoej' : ''}`,
    { style: { '--n': values.length } },
    [0.5, 1].map(share =>
      h('span.linje', { style: { '--y': share } }, h('small', number(max * share))),
    ),
    values.map((value, index) =>
      h(
        `div.soejle${marks[index] ? '.udgivet' : ''}`,
        { dataset: { i: index } },
        h('i', { style: { '--v': value / max } }),
      ),
    ),
  );
  const tip = bubble(plot, index => describe(Number(index)));
  return h(
    'div.graf',
    { 'aria-hidden': 'true' },
    h('div.flade', plot, tip),
    h(
      'div.akse',
      labels.map(text => h('span', text)),
    ),
  );
}

export function heatmap({ rows, columns: hours, values, describe, legend }) {
  const max = Math.max(0, ...values.flat());
  const step = value => (value === 0 || max === 0 ? 0 : Math.max(1, Math.ceil((value / max) * 5)));
  const grid = h(
    'div.varme',
    h('span'),
    hours.map((label, index) => h('small.time', index % 3 === 0 ? label : '')),
    rows.map((label, row) => [
      h('small.dag', label),
      values[row].map((value, col) => h('i', { dataset: { i: `${row}-${col}`, s: step(value) } })),
    ]),
  );
  const tip = bubble(grid, index => {
    const [row, col] = index.split('-').map(Number);
    return describe(row, col, values[row][col]);
  });
  return h(
    'div.graf',
    { 'aria-hidden': 'true' },
    h('div.flade', grid, tip),
    h(
      'div.skala',
      h('span', 'Færre'),
      [0, 1, 2, 3, 4, 5].map(level => h('i', { dataset: { s: level } })),
      h('span', 'Flere'),
      legend(max),
    ),
  );
}

export function bars(rows, { whole = null } = {}) {
  const max = Math.max(1, ...rows.map(row => row.value));
  return h(
    'ul.barer',
    rows.map(row =>
      h(
        'li',
        h('span.navn', row.label),
        h('span.bar', { 'aria-hidden': 'true' }, h('i', { style: { '--v': row.value / max } })),
        h('b', number(row.value)),
        whole !== null && whole >= 20 ? h('small', percent(row.value, whole)) : null,
      ),
    ),
  );
}

export function tableView(chart, { caption, head, rows }) {
  const table = h(
    'div.tabel-rul',
    { hidden: true },
    h(
      'table.tabel',
      h('caption', caption),
      h(
        'thead',
        h(
          'tr',
          head.map(text => h('th', { scope: 'col' }, text)),
        ),
      ),
      h(
        'tbody',
        rows.map(row =>
          h(
            'tr',
            row.map((cell, index) =>
              index === 0 ? h('th', { scope: 'row' }, cell) : h('td', cell),
            ),
          ),
        ),
      ),
    ),
  );
  const button = h(
    'button.link',
    {
      type: 'button',
      'aria-expanded': 'false',
      onclick: () => {
        const showTable = table.hidden;
        table.hidden = !showTable;
        chart.hidden = showTable;
        button.setAttribute('aria-expanded', String(showTable));
        button.textContent = showTable ? 'Vis som graf' : 'Vis som tabel';
      },
    },
    'Vis som tabel',
  );
  return { button, node: h('div.graf-boks', chart, table) };
}
