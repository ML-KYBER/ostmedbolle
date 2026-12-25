import { h, icon } from '../core/dom.js';
import { number } from '../core/format.js';
import { CHANGED, known, loadPlaces } from './place-data.js';
import { publishButton } from '../publish/publish-button.js';

const CHIPS = [
  ['alle', 'Alle', () => true],
  ['tider', 'Mangler åbningstider', place => !place.tider],
  ['lukket', 'Lukket', place => Boolean(place.lukket)],
  ['skjult', 'Skjult', place => Boolean(place.skjult)],
  ['ingen', 'Uden anmeldelse', place => place.besog === 0],
];
const TOP_DISTRICTS = 8;
const filters = { q: '', chip: 'alle', by: '' };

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
  let cache = known();
  let centred = false;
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
  const districtChips = h('div.chips.bydele', { role: 'group', 'aria-label': 'Bydele' });
  const udgiv = publishButton();
  const top = h(
    'div.liste-top',
    h('header.titel', h('div.titel-venstre', h('h1', 'Steder'), udgiv.button), count),
    h('label.soeg', icon('soeg'), input),
  );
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
  const scroller = h('div.liste-rul', chips, districtChips, list, message, retry);

  function paintDistricts(places) {
    const counts = new Map();
    for (const place of places) counts.set(place.by, (counts.get(place.by) ?? 0) + 1);
    if (!counts.has(filters.by)) filters.by = '';
    const shown = [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'da'))
      .slice(0, TOP_DISTRICTS)
      .map(([by]) => by);
    if (filters.by !== '' && !shown.includes(filters.by)) shown.push(filters.by);
    districtChips.replaceChildren(
      ...(shown.length === 0 ? [] : [h('span.chips-etiket', { 'aria-hidden': 'true' }, 'Bydel')]),
      ...shown.map(by =>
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

  function fades() {
    for (const row of [chips, districtChips]) {
      const spare = row.scrollWidth - row.clientWidth;
      row.toggleAttribute('data-mer', spare > 1 && row.scrollLeft < spare - 1);
    }
  }

  function centreOpen() {
    const link = list.querySelector('a.rad.aaben');
    if (!link || scroller.scrollHeight <= scroller.clientHeight + 1) return;
    if (getComputedStyle(scroller).overflowY !== 'auto') return;
    const pane = scroller.getBoundingClientRect();
    const spot = link.getBoundingClientRect();
    if (spot.top >= pane.top && spot.bottom <= pane.bottom) return;
    const middle = pane.top + pane.height / 2;
    scroller.scrollTo({
      top: scroller.scrollTop + spot.top + spot.height / 2 - middle,
      behavior: 'instant',
    });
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
    chips.hidden = cache.length === 0;
    districtChips.hidden = cache.length === 0;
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
    fades();
    if (!centred && list.querySelector('a.rad.aaben')) {
      centred = true;
      requestAnimationFrame(() => alive && centreOpen());
    }
  }

  async function refresh() {
    retry.hidden = true;
    try {
      cache = await loadPlaces();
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
  const onHash = () => {
    markOpen();
    requestAnimationFrame(() => alive && centreOpen());
  };
  window.addEventListener('hashchange', onHash);
  for (const row of [chips, districtChips])
    row.addEventListener('scroll', fades, { passive: true });
  let tabbed = false;
  root.addEventListener('keydown', event => {
    if (event.key === 'Tab') tabbed = true;
  });
  root.addEventListener('pointerdown', () => {
    tabbed = false;
  });
  root.addEventListener('focusout', event => {
    if (!tabbed || root.contains(event.relatedTarget)) return;
    tabbed = false;
    requestAnimationFrame(() => alive && centreOpen());
  });
  for (const row of [chips, districtChips]) {
    row.addEventListener('focusout', event => {
      if (!tabbed || row.contains(event.relatedTarget)) return;
      const chip = row.querySelector('.chip[aria-pressed="true"]');
      const left = chip ? chip.getBoundingClientRect().left - row.getBoundingClientRect().left : 0;
      row.scrollTo({ left: Math.max(0, row.scrollLeft + left - 8), behavior: 'instant' });
    });
  }
  const watcher = new ResizeObserver(fades);
  for (const row of [chips, districtChips]) watcher.observe(row);

  root.append(
    h('div.liste-kol', top, scroller),
    h(
      'div.kort.vaelg-sted',
      h('img', { src: '/assets/art/bun-3.svg', alt: '', width: 200, height: 142 }),
      h('h2', 'Vælg et sted'),
      h('p.sub', 'Tryk på et sted i listen for at rette det.'),
    ),
  );
  if (cache) fill();
  else count.textContent = ' ';
  refresh();

  return () => {
    alive = false;
    window.removeEventListener(CHANGED, onChanged);
    window.removeEventListener('hashchange', onHash);
    watcher.disconnect();
    udgiv.stop();
  };
}
