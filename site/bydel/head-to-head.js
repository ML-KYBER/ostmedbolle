import { createComparison, METRICS } from './comparison.js';
import { createElement } from './dom.js';
import { formatKr, formatKurs } from './format.js';
import { sortRows } from './standings.js';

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

const createChips = (rows, onPick) => {
  const chips = new Map();
  for (const row of rows) {
    const chip = createElement('button', 'chip');
    chip.type = 'button';
    chip.dataset.bydel = row.name;
    chip.append(createElement('i', 'prik'), createElement('span', null, row.label));
    chip.addEventListener('click', () => onPick(row.name));
    chips.set(row.name, chip);
  }
  const picker = createElement('div', 'chips valg-raekke');
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', 'Vælg to bydele');
  picker.append(...chips.values());
  return { picker, chips };
};

const markPicked = (chips, picked) => {
  for (const [name, chip] of chips) {
    const index = picked.indexOf(name);
    const side = index === 0 ? 'a' : 'b';
    chip.setAttribute('aria-pressed', String(index >= 0));
    chip.className = index < 0 ? 'chip' : `chip chip-${side}`;
    chip.firstChild.className = index < 0 ? 'prik' : `prik prik-${side}`;
  }
};

const share = async (text, note) => {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Bydelskampen', text });
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    note.textContent = 'Kopieret. Nu kan du sætte den ind, hvor du vil.';
  } catch {
    note.textContent = `Markér teksten og kopiér selv: ${text}`;
  }
};

export function createHeadToHead(host, rows) {
  const ordered = sortRows(rows, 'total');
  const picked = [ordered[0].name, ordered[1].name];
  const { picker, chips } = createChips(ordered, name => {
    if (picked.includes(name)) return;
    picked.shift();
    picked.push(name);
    render();
  });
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
    const [a, b] = picked.map(name => byName.get(name));
    markPicked(chips, picked);
    output.replaceChildren(...createComparison([a, b]));
    current = shareText(a, b);
    shareNote.textContent = '';
  };

  shareButton.addEventListener('click', () => share(current, shareNote));

  render();
}
