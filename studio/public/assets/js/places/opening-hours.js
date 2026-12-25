import { h, icon, clear } from '../core/dom.js';

const DAYS = ['Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag', 'Søndag'];
const SHORT = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'];
const MODES = [
  ['uge', 'Pr. ugedag'],
  ['samme', 'Samme hver dag'],
  ['ukendt', 'Ved ikke'],
];
const MAX_SPANS = 3;
const MIDNIGHT = 1440;
const LAST_CLOSE = 1800;

const pad = number => String(number).padStart(2, '0');

function parseTime(text) {
  const clean = text.trim();
  let hours;
  let minutes;
  let found;
  if ((found = /^(\d{1,2})[.:,](\d{2})$/.exec(clean))) {
    [hours, minutes] = [Number(found[1]), Number(found[2])];
  } else if (/^\d{3,4}$/.test(clean)) {
    [hours, minutes] = [Number(clean.slice(0, -2)), Number(clean.slice(-2))];
  } else if (/^\d{1,2}$/.test(clean)) {
    [hours, minutes] = [Number(clean), 0];
  } else {
    return null;
  }
  const valid = minutes < 60 && (hours < 24 || (hours === 24 && minutes === 0));
  return valid ? hours * 60 + minutes : null;
}

function formatTime(minutes) {
  if (minutes === MIDNIGHT) return '24.00';
  const day = minutes % MIDNIGHT;
  return `${pad(Math.floor(day / 60))}.${pad(day % 60)}`;
}

function toRows(value) {
  return (value ?? Array(7).fill([])).map(day => day.map(([open, close]) => ({ open, close })));
}

function rowProblem(rows, row, open, closeClock) {
  if (open >= MIDNIGHT) return 'Åbner senest 23.59.';
  if (closeClock === open) return 'Åbner og lukker på samme tid.';
  const close = closeClock <= open ? closeClock + MIDNIGHT : closeClock;
  if (close > LAST_CLOSE) return 'Lukker senest 06.00 næste dag.';
  const clash = rows.some(
    other => other !== row && other.open !== null && !(close <= other.open || other.close <= open),
  );
  return clash ? 'Tiderne overlapper.' : null;
}

export function hoursEditor({ value, onChange }) {
  let mode = value ? 'uge' : 'ukendt';
  let days = toRows(value);
  let sent = JSON.stringify(value ?? null);
  let focusKey = null;
  const root = h('div.tider-ret', { role: 'group', 'aria-label': 'Åbningstider' });

  function current() {
    if (mode === 'ukendt') return null;
    const source = mode === 'samme' ? Array(7).fill(days[0]) : days;
    return source.map(day =>
      day
        .filter(row => row.open !== null)
        .map(row => [row.open, row.close])
        .sort((a, b) => a[0] - b[0]),
    );
  }

  function emit() {
    const next = current();
    const text = JSON.stringify(next);
    if (text === sent) return;
    sent = text;
    onChange(next);
  }

  function setMode(next) {
    if (next === mode) return;
    const before = mode;
    const filled = days.find(day => day.length > 0);
    if (next === 'samme') {
      const rows = mode === 'ukendt' ? [] : filled;
      days[0] = rows?.length ? rows.map(row => ({ ...row })) : [{ open: null, close: null }];
    } else if (next === 'ukendt') {
      days = toRows(null);
    } else if (mode === 'samme') {
      days = Array.from({ length: 7 }, () => days[0].map(row => ({ ...row })));
    } else {
      days = toRows(null);
    }
    mode = next;
    render();
    if (before !== 'ukendt') emit();
  }

  function add(day) {
    days[day].push({ open: null, close: null });
    focusKey = `${day}-${days[day].length - 1}`;
    render();
  }

  function remove(day, row) {
    days[day].splice(row, 1);
    focusKey = `${day}-add`;
    render();
    emit();
  }

  function timeInput(label, minutes, key) {
    return h('input', {
      type: 'text',
      inputmode: 'numeric',
      autocomplete: 'off',
      enterkeyhint: 'done',
      placeholder: '07.30',
      'aria-label': label,
      'data-fokus': key,
      value: minutes === null ? '' : formatTime(minutes),
    });
  }

  function timeRow(day, index, name, message) {
    const rows = days[day];
    const row = rows[index];
    const from = timeInput(`${name} fra`, row.open, `${day}-${index}`);
    const to = timeInput(`${name} til`, row.close, null);
    const after = h(
      'p.sub.efter',
      { hidden: row.close === null || row.close <= MIDNIGHT },
      'Lukker efter midnat',
    );
    const fail = (text, ...inputs) => {
      message.textContent = text;
      message.hidden = false;
      for (const input of [from, to])
        input.setAttribute('aria-invalid', String(inputs.includes(input)));
    };
    const check = () => {
      const a = from.value.trim();
      const b = to.value.trim();
      message.hidden = true;
      for (const input of [from, to]) input.removeAttribute('aria-invalid');
      if (a === '' && b === '') {
        row.open = null;
        row.close = null;
        after.hidden = true;
        emit();
        return;
      }
      if (a === '' || b === '') return fail('Skriv både fra og til.', a === '' ? from : to);
      const open = parseTime(a);
      const closeClock = parseTime(b);
      if (open === null || closeClock === null) {
        return fail(
          'Skriv tiden som 07.30.',
          ...[open === null ? from : null, closeClock === null ? to : null],
        );
      }
      const problem = rowProblem(rows, row, open, closeClock);
      if (problem) return fail(problem, from, to);
      row.open = open;
      row.close = closeClock <= open ? closeClock + MIDNIGHT : closeClock;
      from.value = formatTime(open);
      to.value = formatTime(row.close);
      after.hidden = row.close <= MIDNIGHT;
      emit();
    };
    from.addEventListener('change', check);
    to.addEventListener('change', check);
    return h(
      'div.tid',
      h(
        'div.tid-raekke',
        from,
        h('span', 'til'),
        to,
        h(
          'button.rund.fjern',
          {
            type: 'button',
            'aria-label': `Fjern tiden for ${name.toLowerCase()}`,
            onclick: () => remove(day, index),
          },
          icon('plus'),
        ),
      ),
      after,
    );
  }

  function dayBlock(day) {
    const name = mode === 'samme' ? 'alle dage' : DAYS[day];
    const rows = days[day];
    const message = h('p.besked', { role: 'alert', hidden: true });
    const space = h('div.dag-rum');
    if (rows.length === 0) {
      space.append(
        h(
          'div.tid-lukket',
          h('span', 'Lukket'),
          h(
            'button.btn.lille.papir',
            {
              type: 'button',
              'aria-label': `Åbn ${name.toLowerCase()}`,
              'data-fokus': `${day}-add`,
              onclick: () => add(day),
            },
            'Åbn',
          ),
        ),
      );
    } else {
      rows.forEach((row, index) => space.append(timeRow(day, index, name, message)));
    }
    if (rows.length > 0 && rows.length < MAX_SPANS) {
      space.append(
        h(
          'button.link.tilfoej',
          {
            type: 'button',
            'aria-label': `Tilføj en tid for ${name.toLowerCase()}`,
            'data-fokus': `${day}-add`,
            onclick: () => add(day),
          },
          'Tilføj tid',
        ),
      );
    }
    space.append(message);
    return h('div.dag-blok', h('b', mode === 'samme' ? 'Alle' : SHORT[day]), space);
  }

  function render() {
    const chips = h(
      'div.chips.tider-valg',
      MODES.map(([key, label]) =>
        h(
          'button.chip',
          { type: 'button', 'aria-pressed': mode === key, onclick: () => setMode(key) },
          label,
        ),
      ),
    );
    const body =
      mode === 'ukendt'
        ? h('p.sub', 'Åbningstiderne er ikke sat.')
        : h('div.tider', (mode === 'samme' ? [0] : [0, 1, 2, 3, 4, 5, 6]).map(dayBlock));
    clear(root).append(chips, body);
    if (focusKey) {
      root.querySelector(`[data-fokus="${focusKey}"]`)?.focus();
      focusKey = null;
    }
  }

  render();
  return root;
}
