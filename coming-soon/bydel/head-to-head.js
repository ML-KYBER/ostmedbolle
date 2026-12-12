import { sortRows } from './standings.js';
import { createElement } from './medals-view.js';
import { formatKr, formatKurs } from './format.js';

const NAMESPACE = 'http://www.w3.org/2000/svg';

const METRICS = [
  { key: 'count', label: 'Steder', value: row => row.count, text: String, better: 1 },
  { key: 'score', label: 'Snitscore', value: row => row.score, text: formatKurs, better: 1 },
  { key: 'price', label: 'Median pris', value: row => row.price, text: formatKr, better: -1 },
  { key: 'visits', label: 'Besøg', value: row => row.visits, text: String, better: 1 },
  { key: 'total', label: 'Medaljer i alt', value: row => row.total, text: String, better: 1 },
  { key: 'gold', label: 'Guldmedaljer', value: row => row.tally.guld, text: String, better: 1 },
];

const createBar = (percent, side) => {
  const bar = document.createElementNS(NAMESPACE, 'svg');
  bar.setAttribute('class', 'stang');
  bar.setAttribute('aria-hidden', 'true');
  bar.setAttribute('height', '16');
  const track = document.createElementNS(NAMESPACE, 'rect');
  for (const [name, value] of Object.entries({
    class: 'spor',
    width: '100%',
    height: '16',
    rx: '8',
  }))
    track.setAttribute(name, value);
  const fill = document.createElementNS(NAMESPACE, 'rect');
  for (const [name, value] of Object.entries({
    class: `fyld fyld-${side}`,
    x: '1',
    y: '1',
    width: `${Math.max(2, Math.round(percent * 0.97))}%`,
    height: '14',
    rx: '7',
  }))
    fill.setAttribute(name, value);
  bar.append(track, fill);
  return bar;
};

const shareText = (a, b) => {
  const pair = (metric, format) => `${format(metric.value(a))} mod ${format(metric.value(b))}`;
  const [count, score, price, , total] = METRICS;
  return (
    `${a.label} mod ${b.label} i Bydelskampen: ` +
    `snitscore ${pair(score, formatKurs)}, typisk pris ${pair(price, formatKr)}, ` +
    `${pair(count, String)} steder og ${pair(total, String)} medaljer. ` +
    `${location.origin}/bydel/`
  );
};

export function createHeadToHead(host, rows) {
  const ordered = sortRows(rows, 'total');
  const picked = [ordered[0].name, ordered[1].name];
  const picker = createElement('div', 'chips valg-raekke');
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', 'Vælg to bydele');
  const chips = new Map();
  for (const row of ordered) {
    const chip = createElement('button', 'chip');
    chip.type = 'button';
    chip.dataset.bydel = row.name;
    chip.append(createElement('i', 'prik'), createElement('span', null, row.label));
    chip.addEventListener('click', () => {
      if (picked.includes(row.name)) return;
      picked.shift();
      picked.push(row.name);
      render();
    });
    chips.set(row.name, chip);
  }
  picker.append(...chips.values());
  const output = createElement('div', 'mod-udfald');
  const shareRow = createElement('div', 'del-raekke');
  const shareButton = createElement('button', 'knap', 'Del sammenligningen');
  shareButton.type = 'button';
  shareButton.id = 'del';
  const shareNote = createElement('p', 'del-tekst');
  shareNote.id = 'del-tekst';
  shareNote.setAttribute('role', 'status');
  shareRow.append(shareButton, shareNote);
  host.replaceChildren(picker, output, shareRow);

  const byName = new Map(rows.map(row => [row.name, row]));
  let current = '';

  const render = () => {
    const a = byName.get(picked[0]),
      b = byName.get(picked[1]);
    for (const [name, chip] of chips) {
      const index = picked.indexOf(name);
      chip.setAttribute('aria-pressed', String(index >= 0));
      chip.className = index < 0 ? 'chip' : `chip ${index === 0 ? 'chip-a' : 'chip-b'}`;
      chip.firstChild.className = index < 0 ? 'prik' : `prik ${index === 0 ? 'prik-a' : 'prik-b'}`;
    }
    const legend = createElement('p', 'forklaring');
    for (const [side, row] of [
      ['a', a],
      ['b', b],
    ]) {
      const key = createElement('span', 'nogle');
      key.append(createElement('i', `prik prik-${side}`), row.label);
      legend.append(key);
    }
    const figures = METRICS.map(metric => {
      const left = metric.value(a),
        right = metric.value(b),
        top = Math.max(left ?? 0, right ?? 0) || 1;
      const figure = createElement('figure', 'maaling');
      figure.append(
        createElement(
          'figcaption',
          null,
          metric.better === -1 ? `${metric.label} (lavest er bedst)` : metric.label,
        ),
      );
      for (const [side, row, value] of [
        ['a', a, left],
        ['b', b, right],
      ]) {
        const line = createElement('div', 'linje');
        const winner =
          value != null &&
          left !== right &&
          (metric.better === 1
            ? value === top
            : value === Math.min(left ?? Infinity, right ?? Infinity));
        line.append(createElement('span', 'linje-navn', row.label));
        line.append(createBar(value == null ? 0 : (100 * value) / top, side));
        const number = createElement('span', 'linje-tal');
        number.append(createElement('strong', null, value == null ? 'Ingen' : metric.text(value)));
        if (winner) number.append(' ', createElement('em', 'foran', 'foran'));
        line.append(number);
        figure.append(line);
      }
      return figure;
    });
    const details = createElement('details', 'mod-tabel');
    details.append(createElement('summary', null, 'Se tallene som tabel'));
    const table = createElement('table');
    const headRow = createElement('tr');
    headRow.append(
      createElement('th', null, ''),
      createElement('th', null, a.label),
      createElement('th', null, b.label),
    );
    const thead = createElement('thead');
    thead.append(headRow);
    const tbody = createElement('tbody');
    for (const metric of METRICS) {
      const tr = createElement('tr');
      const fmt = value => (value == null ? 'Ingen' : metric.text(value));
      tr.append(
        createElement('th', null, metric.label),
        createElement('td', null, fmt(metric.value(a))),
        createElement('td', null, fmt(metric.value(b))),
      );
      tbody.append(tr);
    }
    table.append(thead, tbody);
    details.append(table);
    output.replaceChildren(legend, ...figures, details);
    current = shareText(a, b);
    shareNote.textContent = '';
  };

  shareButton.addEventListener('click', async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Bydelskampen', text: current });
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(current);
      shareNote.textContent = 'Kopieret. Nu kan du sætte den ind, hvor du vil.';
    } catch {
      shareNote.textContent = `Markér teksten og kopiér selv: ${current}`;
    }
  });

  render();
}
