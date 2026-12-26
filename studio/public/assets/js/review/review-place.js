import { h, icon, clear } from '../core/dom.js';
import { get } from '../core/api-client.js';
import { number } from '../core/format.js';
import { setActionBar } from '../core/shell.js';
import { pinPicker } from '../places/studio-map.js';
import { parseDecimal, parsePosition } from './score-rule.js';
import { changed, clearError, next, nextButton } from './review-state.js';
import { labelled, textInput } from './review-fields.js';
import { loadPlace, previewAside } from './review-preview.js';

const SHOWN_PLACES = 4;
const CENTER = { lat: 55.676, lon: 12.568 };
const BUN_ART = '/assets/art/bun-1.svg';

let places = null;
let placesFailed = false;

const fold = text =>
  String(text)
    .toLocaleLowerCase('da')
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '');

const randomBun = () => (crypto.getRandomValues(new Uint8Array(1))[0] % 6) + 1;

async function loadPlaces() {
  try {
    places = (await get('steder')).steder.filter(place => !place.skjult);
    placesFailed = false;
  } catch {
    placesFailed = true;
  }
}

function countText(count) {
  if (count === 0) return 'ingen anmeldelser endnu';
  return count === 1 ? '1 anmeldelse' : `${number(count)} anmeldelser`;
}

function newPlaceForm(ctx, { ny, lat, lon, pinHost }) {
  return h(
    'div.felter',
    { id: 'nyt-form', hidden: !ctx.draft.sted?.ny },
    labelled(
      ctx,
      'navn',
      'Navn',
      textInput(ctx, 'navn', ny, { maxlength: 60, autocapitalize: 'words' }),
    ),
    labelled(
      ctx,
      'by',
      'Bydel',
      textInput(ctx, 'by', ny, { maxlength: 40, autocapitalize: 'words' }),
    ),
    h(
      'div.felt',
      h('span', 'Position'),
      h('div.to-felter', labelled(ctx, 'lat', 'Bredde', lat), labelled(ctx, 'lon', 'Længde', lon)),
      h(
        'small',
        'Du kan også indsætte et link fra Google Maps eller Apple Maps, eller skrive 55.69, 12.55.',
      ),
      pinHost,
    ),
  );
}

function newPlaceBlock(ctx, collapse) {
  const { draft } = ctx;
  const ny = draft.sted?.ny ?? { navn: '', by: '', lat: '', lon: '', bun: randomBun() };
  let pin = true;
  let picker = null;
  const pinHost = h('div.pin');
  const lat = textInput(ctx, 'lat', ny, { inputmode: 'decimal', placeholder: '55.69' });
  const lon = textInput(ctx, 'lon', ny, { inputmode: 'decimal', placeholder: '12.55' });

  function mountPin() {
    const a = parseDecimal(ny.lat);
    const b = parseDecimal(ny.lon);
    const valid = Number.isFinite(a) && Number.isFinite(b);
    try {
      picker = pinPicker({
        lat: valid ? a : CENTER.lat,
        lon: valid ? b : CENTER.lon,
        onChange: (first, second) => {
          const point =
            first !== null && typeof first === 'object' ? first : { lat: first, lon: second };
          pin = false;
          fill(point);
          pin = true;
        },
      });
      pinHost.replaceChildren(...(picker instanceof Node ? [picker] : []));
    } catch {
      picker = null;
      pinHost.replaceChildren();
    }
  }

  function movePin(point) {
    if (picker?.setPoint) picker.setPoint(point);
    else mountPin();
  }

  function fill(point) {
    ny.lat = String(Number(point.lat.toFixed(6)));
    ny.lon = String(Number(point.lon.toFixed(6)));
    lat.value = ny.lat;
    lon.value = ny.lon;
    clearError(ctx, 'lat');
    clearError(ctx, 'lon');
    changed(ctx);
    if (pin) movePin(point);
  }

  function read(source) {
    const point = parsePosition(source.value);
    if (point) fill(point);
    return point !== null;
  }

  for (const control of [lat, lon]) {
    control.addEventListener('paste', event => {
      const point = parsePosition(event.clipboardData?.getData('text') ?? '');
      if (!point) return;
      event.preventDefault();
      fill(point);
    });
    control.addEventListener('input', () => {
      if (/[a-z]/i.test(control.value)) read(control);
    });
    control.addEventListener('change', () => {
      if (
        !read(control) &&
        Number.isFinite(parseDecimal(ny.lat)) &&
        Number.isFinite(parseDecimal(ny.lon))
      ) {
        movePin({ lat: parseDecimal(ny.lat), lon: parseDecimal(ny.lon) });
      }
    });
  }
  ctx.normalise = () => {
    if (!form.hidden) read(lat) || read(lon);
  };

  const form = newPlaceForm(ctx, { ny, lat, lon, pinHost });

  const toggle = h(
    'button.btn.lille.papir',
    {
      type: 'button',
      'aria-expanded': !form.hidden,
      'aria-controls': 'nyt-form',
      onclick: () => {
        const open = form.hidden;
        form.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        ctx.place = null;
        if (open) {
          draft.sted = { ny };
          if (!pinHost.firstChild) mountPin();
        } else {
          if (draft.sted?.ny) draft.sted = null;
          collapse();
        }
        changed(ctx);
      },
    },
    icon('plus', 's'),
    'Nyt sted',
  );
  if (!form.hidden) mountPin();
  return h(
    'div.nyt',
    h(
      'div.nyt-top',
      h('span.tekst', h('span.navn', 'Findes stedet ikke?'), h('span.sub', 'Tilføj det her')),
      toggle,
    ),
    form,
  );
}

function searchInput() {
  return h('input', {
    type: 'text',
    inputmode: 'search',
    enterkeyhint: 'search',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder: 'Søg sted eller bydel',
    'aria-label': 'Søg sted eller bydel',
  });
}

function stepLayout({ search, list, rest, message, block, aside }) {
  return h(
    'div.ny-to',
    h(
      'div',
      h('h3.sp', 'Hvor har I været?'),
      h('label.soeg', icon('soeg'), search),
      list,
      rest,
      message,
      block,
    ),
    aside,
  );
}

export function placeStep(ctx) {
  const { draft } = ctx;
  const search = searchInput();
  const list = h('ul.raekker.valg', { 'aria-label': 'Steder' });
  const rest = h('p.sub.rest', { role: 'status' });
  const message = h('p.besked', { id: 'sted-fejl', role: 'alert', hidden: true });
  search.setAttribute('aria-describedby', message.id);
  ctx.fields.set('sted', { control: search, message });
  let shown = [];

  function choose(place) {
    draft.sted = { id: place.id, navn: place.navn, by: place.by };
    ctx.place = null;
    clearError(ctx, 'sted');
    changed(ctx);
    loadPlace(ctx);
    paintList();
    block.querySelector('#nyt-form').hidden = true;
    block.querySelector('[aria-controls]').setAttribute('aria-expanded', 'false');
  }

  function row(place) {
    const picked = draft.sted?.id === place.id;
    return h(
      'li',
      h(
        `button.rad${picked ? '.valgt' : ''}`,
        { type: 'button', 'aria-pressed': picked, onclick: () => choose(place) },
        h('img.bolle', { src: BUN_ART, alt: '' }),
        h(
          'span.tekst',
          h('span.navn', place.navn),
          h('span.sub', `${place.by}, ${countText(place.besog)}`),
        ),
        picked ? h('span.ok', icon('tjek', 's')) : null,
      ),
    );
  }

  function paintList() {
    const query = fold(search.value.trim());
    const all = places ?? [];
    const pinned = all.find(place => place.id === draft.sted?.id);
    const matches = all.filter(
      place =>
        place !== pinned && (query === '' || fold(`${place.navn} ${place.by}`).includes(query)),
    );
    shown = [...(pinned ? [pinned] : []), ...matches].slice(0, SHOWN_PLACES);
    clear(list);
    if (places === null && !placesFailed) {
      list.append(h('li.leer', 'Henter stederne'));
    } else if (placesFailed && places === null) {
      list.append(
        h(
          'li.leer',
          h('p', 'Stederne kunne ikke hentes.'),
          h(
            'button.btn.lille.papir',
            { type: 'button', onclick: () => loadPlaces().then(paintList) },
            'Prøv igen',
          ),
        ),
      );
    } else if (shown.length === 0) {
      list.append(
        h('li.leer', query === '' ? 'Der er ingen steder endnu.' : 'Ingen steder med det navn.'),
      );
    } else {
      list.append(...shown.map(row));
    }
    const total = matches.length + (pinned ? 1 : 0);
    rest.textContent =
      total > SHOWN_PLACES
        ? `Viser ${SHOWN_PLACES} af ${number(total)}. Skriv mere for at finde stedet.`
        : '';
  }

  search.addEventListener('input', paintList);
  ctx.enter = () => {
    if (draft.sted === null && shown.length > 0) choose(shown[0]);
    else next(ctx);
  };
  const block = newPlaceBlock(ctx, paintList);
  const aside = previewAside(ctx);
  paintList();
  loadPlaces().then(() => ctx.alive && paintList());
  setActionBar(nextButton(ctx));
  return [stepLayout({ search, list, rest, message, block, aside })];
}
