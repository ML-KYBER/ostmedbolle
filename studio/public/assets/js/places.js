import { h, icon } from './dom.js';
import { ApiError, get, post } from './api-client.js';
import { number } from './format.js';
import { notify } from './shell.js';
import { publishNow } from './publish.js';

export const CHANGED = 'studio-places-changed';
const CHIPS = [
  ['alle', 'Alle', () => true],
  ['tider', 'Mangler åbningstider', place => !place.tider],
  ['lukket', 'Lukket', place => Boolean(place.lukket)],
  ['skjult', 'Skjult', place => Boolean(place.skjult)],
  ['ingen', 'Uden anmeldelse', place => place.besog === 0],
];
const TOP_DISTRICTS = 8;
const filters = { q: '', chip: 'alle', by: '' };

let cache = null;

export function announce() {
  window.dispatchEvent(new CustomEvent(CHANGED));
}

export async function loadPlaces() {
  cache = (await get('steder')).steder;
  return cache;
}

export function districts() {
  return [...new Set((cache ?? []).map(place => place.by))].sort((a, b) =>
    a.localeCompare(b, 'da'),
  );
}

export async function publishQuietly() {
  try {
    await publishNow();
  } catch (error) {
    return;
  }
}

export function failureText(error) {
  if (error instanceof ApiError && error.code === 'net') {
    return 'Der er ingen forbindelse. Prøv igen.';
  }
  if (error instanceof ApiError && error.status === 429) return 'Prøv igen om lidt.';
  if (error instanceof ApiError && error.code === 'trin') {
    return 'Face ID blev ikke bekræftet. Ændringen er ikke gemt.';
  }
  if (error instanceof ApiError && error.status === 422) {
    return 'Det kan ikke gemmes sådan. Tjek feltet og prøv igen.';
  }
  return 'Det lykkedes ikke. Prøv igen.';
}

export async function commit(action, body, text, onUndone) {
  const reply = await post(action, body);
  const undo = reply.aendring
    ? async () => {
        await post('fortryd', { aendring: reply.aendring });
        announce();
        await onUndone?.();
        publishQuietly();
      }
    : undefined;
  notify(text, { undo });
  announce();
  publishQuietly();
  return reply;
}

function detail(place) {
  const parts = [place.by];
  if (place.lukket) parts.push('lukket');
  if (place.skjult) parts.push('skjult');
  if (!place.tider) parts.push('mangler åbningstider');
  else if (!place.lukket && !place.skjult) {
    parts.push(
      place.besog === 0
        ? 'ingen anmeldelser'
        : `${number(place.besog)} ${place.besog === 1 ? 'anmeldelse' : 'anmeldelser'}`,
    );
  }
  return parts.join(', ');
}

function row(place) {
  const faded = place.lukket || place.skjult;
  return h(
    'li',
    h(
      'a.rad',
      { href: `#sted/${place.id}`, 'data-id': place.id },
      h(`img.bolle${faded ? '.graa' : ''}`, {
        src: `/assets/art/bun-${place.bun ?? 1}.svg`,
        alt: '',
        width: 200,
        height: 142,
      }),
      h(
        'span.tekst',
        h('span.navn', place.navn),
        h(`span.sub${place.tider ? '' : '.mangler'}`, detail(place)),
      ),
      place.skjult ? h('span.tag.moerk', 'Skjult') : null,
      place.bmo === null || place.bmo === undefined ? null : h('span.pille', number(place.bmo, 1)),
    ),
  );
}

function matches(place) {
  const chip = CHIPS.find(([key]) => key === filters.chip) ?? CHIPS[0];
  const text = `${place.navn} ${place.by}`.toLocaleLowerCase('da');
  return (
    chip[2](place) &&
    (filters.by === '' || place.by === filters.by) &&
    text.includes(filters.q.trim().toLocaleLowerCase('da'))
  );
}

export function mount(root) {
  let alive = true;
  let rows = new Map();
  const count = h('span.tag', { 'aria-live': 'polite' });
  const input = h('input', {
    type: 'text',
    inputmode: 'search',
    enterkeyhint: 'search',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder: 'Søg sted eller bydel',
    'aria-label': 'Søg sted eller bydel',
    value: filters.q,
  });
  const districtChips = h('div.chips', { role: 'group', 'aria-label': 'Bydele' });
  const chips = h(
    'div.chips',
    { role: 'group', 'aria-label': 'Filtre' },
    CHIPS.map(([key, label]) =>
      h(
        'button.chip',
        {
          type: 'button',
          'data-chip': key,
          'aria-pressed': key === filters.chip,
          onclick: () => {
            filters.chip = key;
            paint();
          },
        },
        label,
      ),
    ),
  );
  const list = h('ul.raekker');
  const message = h('p.sub.tom', { role: 'status' });
  const retry = h(
    'button.btn.lille.papir',
    { type: 'button', hidden: true, onclick: refresh },
    'Prøv igen',
  );

  function paintDistricts(places) {
    const counts = new Map();
    for (const place of places) counts.set(place.by, (counts.get(place.by) ?? 0) + 1);
    if (!counts.has(filters.by)) filters.by = '';
    const top = [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'da'))
      .slice(0, TOP_DISTRICTS)
      .map(([by]) => by);
    if (filters.by !== '' && !top.includes(filters.by)) top.push(filters.by);
    districtChips.replaceChildren(
      ...top.map(by =>
        h(
          'button.chip',
          {
            type: 'button',
            'data-by': by,
            'aria-pressed': by === filters.by,
            onclick: () => {
              filters.by = filters.by === by ? '' : by;
              paint();
            },
          },
          by,
        ),
      ),
    );
  }

  function markOpen() {
    const open = /^#sted\/([\w-]+)$/.exec(location.hash)?.[1];
    for (const link of list.querySelectorAll('a.rad')) {
      const current = link.dataset.id === open;
      link.classList.toggle('aaben', current);
      if (current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

  function paint() {
    for (const chip of chips.querySelectorAll('.chip[data-chip]')) {
      chip.setAttribute('aria-pressed', String(chip.dataset.chip === filters.chip));
    }
    for (const chip of districtChips.querySelectorAll('.chip[data-by]')) {
      chip.setAttribute('aria-pressed', String(chip.dataset.by === filters.by));
    }
    if (!cache) return;
    const shown = cache.filter(matches);
    list.replaceChildren(...shown.map(place => rows.get(place.id)));
    count.textContent =
      shown.length === cache.length
        ? `${number(cache.length)} ${cache.length === 1 ? 'sted' : 'steder'}`
        : `${number(shown.length)} af ${number(cache.length)}`;
    message.textContent = '';
    if (cache.length === 0)
      message.textContent =
        'Der er ingen steder endnu. Skriv den første anmeldelse, så dukker stedet op her.';
    else if (shown.length === 0) message.textContent = 'Ingen steder passer til søgningen.';
    markOpen();
  }

  function fill() {
    rows = new Map(cache.map(place => [place.id, row(place)]));
    paintDistricts(cache);
    paint();
  }

  async function refresh() {
    retry.hidden = true;
    try {
      await loadPlaces();
      if (alive) fill();
    } catch (error) {
      if (!alive) return;
      if (!cache) {
        message.textContent = 'Stederne kunne ikke hentes.';
        retry.hidden = false;
      }
    }
  }

  input.addEventListener('input', () => {
    filters.q = input.value;
    paint();
  });
  const onChanged = () => refresh();
  window.addEventListener(CHANGED, onChanged);
  window.addEventListener('hashchange', markOpen);

  root.append(
    h('header.titel', h('h1', 'Steder'), count),
    h('label.soeg', icon('soeg'), input),
    chips,
    districtChips,
    list,
    message,
    retry,
  );
  if (cache) fill();
  else count.textContent = ' ';
  refresh();

  return () => {
    alive = false;
    window.removeEventListener(CHANGED, onChanged);
    window.removeEventListener('hashchange', markOpen);
  };
}
