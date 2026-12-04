import { h, icon, clear } from './dom.js';
import { ApiError, get, post } from './api-client.js';
import { state, subscribe } from './state.js';
import { navigate, notify, setActionBar } from './shell.js';
import { clock, number } from './format.js';
import { sealNote } from './e2e-keys.js';
import { publishNow } from './publish.js';
import { pinPicker } from './studio-map.js';
import { bunRating } from './bun-rating.js';
import { placeCard } from './place-card.js';
import {
  bmoScore,
  kitScore,
  normaliseLink,
  parseDecimal,
  parsePosition,
  placeBody,
  today,
  tomorrow,
  validateStep,
  visitBody,
} from './score-rule.js';
import {
  draftStatus,
  emptyDraft,
  forgetDraft,
  loadDraft,
  newDraftId,
  saveDraft,
} from './drafts.js';

const STEPS = [
  ['ny-sted', 'Sted'],
  ['ny-karakterer', 'Karakterer'],
  ['ny-detaljer', 'Detaljer'],
  ['ny-udgiv', 'Udgiv'],
];
const GRADES = [
  ['bolle', 'Bollen'],
  ['ost', 'Osten'],
  ['smor', 'Smørret'],
  ['kaffe', 'Kaffen'],
  ['sodt', 'Det søde'],
];
const SHOWN_PLACES = 4;
const SAVE_DELAY = 800;
const CENTER = { lat: 55.676, lon: 12.568 };
const BUN_ART = '/assets/art/bun-1.svg';

let places = null;
let placesFailed = false;
let cheeses = null;
let recheck = null;

const fold = text =>
  String(text)
    .toLocaleLowerCase('da')
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '');
const randomBun = () => (crypto.getRandomValues(new Uint8Array(1))[0] % 6) + 1;

function changed(ctx) {
  clearTimeout(ctx.timer);
  ctx.timer = setTimeout(() => keep(ctx), SAVE_DELAY);
}

function keep(ctx, step = ctx.step) {
  clearTimeout(ctx.timer);
  ctx.timer = 0;
  if (ctx.done || ctx.draft.sted === null) return;
  ctx.draft.trin = step;
  saveDraft(ctx.draft).then(() => ctx.alive && ctx.paintStatus?.());
}

function go(ctx, step) {
  keep(ctx, step);
  navigate(`#ny/${ctx.draft.id}/${step}`);
}

function leave(ctx) {
  keep(ctx);
  navigate('#hjem');
}

function firstProblem(draft, upTo) {
  for (let step = 1; step <= upTo; step += 1) {
    const errors = validateStep(draft, step);
    if (errors.length) return { step, errors };
  }
  return null;
}

function showErrors(ctx, errors) {
  for (const { field, message } of errors) {
    const entry = ctx.fields.get(field);
    if (!entry) continue;
    entry.message.textContent = message;
    entry.message.hidden = false;
    entry.control.setAttribute('aria-invalid', 'true');
  }
  ctx.fields.get(errors[0]?.field)?.control.focus();
}

function clearError(ctx, key) {
  const entry = ctx.fields.get(key);
  if (!entry) return;
  entry.message.hidden = true;
  entry.control.removeAttribute('aria-invalid');
}

function fail(ctx, problem) {
  if (problem.step === ctx.step) {
    showErrors(ctx, problem.errors);
    return;
  }
  recheck = ctx.draft.id;
  go(ctx, problem.step);
}

function next(ctx) {
  ctx.normalise?.();
  const problem = firstProblem(ctx.draft, ctx.step);
  if (problem) fail(ctx, problem);
  else go(ctx, ctx.step + 1);
}

function nextButton(ctx) {
  return h('button.btn.fuld', { type: 'button', onclick: () => next(ctx) }, 'Videre');
}

function labelled(ctx, key, label, control, { wrap = control, after = [] } = {}) {
  control.id = `f-${key}`;
  const message = h('p.besked', { id: `f-${key}-fejl`, role: 'alert', hidden: true });
  control.setAttribute('aria-describedby', message.id);
  ctx.fields.set(key, { control, message });
  return h('div.felt', h('label', { for: control.id }, label), wrap, ...after, message);
}

function textInput(ctx, key, store, attributes = {}) {
  const control = h('input', {
    type: 'text',
    autocomplete: 'off',
    value: store[key] ?? '',
    ...attributes,
  });
  control.addEventListener('input', () => {
    store[key] = control.value;
    clearError(ctx, key);
    changed(ctx);
  });
  return control;
}

function header(ctx) {
  const back = ctx.step === 1 ? '#hjem' : `#ny/${ctx.draft.id}/${ctx.step - 1}`;
  return h(
    'header.top',
    h('a.rund', { href: back, 'aria-label': 'Tilbage' }, icon('tilbage')),
    h('h2', 'Ny anmeldelse'),
    h('button.link', { type: 'button', onclick: () => leave(ctx) }, 'Gem og luk'),
  );
}

function trail(ctx) {
  return h(
    'ol.trin',
    { 'aria-label': 'Trin' },
    STEPS.map(([, name], index) => {
      const position = index + 1;
      const kind = position === ctx.step ? '.nu' : position < ctx.step ? '.klar' : '';
      return h(
        `li${kind}`,
        position === ctx.step ? { 'aria-current': 'step' } : {},
        h('i', position < ctx.step ? icon('tjek') : null),
        name,
      );
    }),
  );
}

function statusLine(ctx) {
  const line = h('p.gemt', { role: 'status' });
  ctx.paintStatus = () => {
    const saved = draftStatus(ctx.draft.id);
    const text = saved
      ? `Krypteret kladde, gemt ${clock(saved)}`
      : state.locked
        ? 'Kladden gemmes først, når telefonen er låst op.'
        : 'Kladden gemmes automatisk.';
    clear(line).append(icon('laas', 's'), text);
  };
  ctx.paintStatus();
  ctx.stops.push(subscribe(() => ctx.paintStatus()));
  return line;
}

async function loadPlaces() {
  try {
    places = (await get('steder')).steder.filter(place => !place.skjult);
    placesFailed = false;
  } catch (error) {
    placesFailed = true;
  }
}

function countText(count) {
  if (count === 0) return 'ingen anmeldelser endnu';
  return count === 1 ? '1 anmeldelse' : `${number(count)} anmeldelser`;
}

function newPlaceBlock(ctx, collapse) {
  const { draft } = ctx;
  const ny = draft.sted?.ny ?? { navn: '', by: '', lat: '', lon: '', bun: randomBun() };
  let pin = true;
  const pinHost = h('div.pin');
  const lat = textInput(ctx, 'lat', ny, { inputmode: 'decimal', placeholder: '55.69' });
  const lon = textInput(ctx, 'lon', ny, { inputmode: 'decimal', placeholder: '12.55' });

  function mountPin() {
    const a = parseDecimal(ny.lat);
    const b = parseDecimal(ny.lon);
    const valid = Number.isFinite(a) && Number.isFinite(b);
    try {
      const picker = pinPicker({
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
    } catch (error) {
      pinHost.replaceChildren();
    }
  }

  function fill(point) {
    ny.lat = String(Number(point.lat.toFixed(6)));
    ny.lon = String(Number(point.lon.toFixed(6)));
    lat.value = ny.lat;
    lon.value = ny.lon;
    clearError(ctx, 'lat');
    clearError(ctx, 'lon');
    changed(ctx);
    if (pin) mountPin();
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
        mountPin();
      }
    });
  }
  ctx.normalise = () => {
    if (!form.hidden) read(lat) || read(lon);
  };

  const form = h(
    'div.felter',
    { id: 'nyt-form', hidden: !draft.sted?.ny },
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
        if (open) {
          draft.sted = { ny };
          if (!pinHost.firstChild) mountPin();
          changed(ctx);
        } else {
          if (draft.sted?.ny) draft.sted = null;
          collapse();
        }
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

function placeStep(ctx) {
  const { draft } = ctx;
  const search = h('input', {
    type: 'text',
    inputmode: 'search',
    enterkeyhint: 'search',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder: 'Søg sted eller bydel',
    'aria-label': 'Søg sted eller bydel',
  });
  const list = h('ul.raekker.valg', { 'aria-label': 'Steder' });
  const rest = h('p.sub.rest', { role: 'status' });
  const message = h('p.besked', { id: 'sted-fejl', role: 'alert', hidden: true });
  search.setAttribute('aria-describedby', message.id);
  ctx.fields.set('sted', { control: search, message });
  let shown = [];

  function choose(place) {
    draft.sted = { id: place.id, navn: place.navn, by: place.by };
    clearError(ctx, 'sted');
    changed(ctx);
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
  paintList();
  loadPlaces().then(() => ctx.alive && paintList());
  setActionBar(nextButton(ctx));
  return [
    h('h3.sp', 'Hvor har I været?'),
    h('label.soeg', icon('soeg'), search),
    list,
    rest,
    message,
    block,
  ];
}

function basePlace(draft) {
  const ny = draft.sted?.ny;
  return {
    navn: draft.sted?.navn ?? ny?.navn ?? '',
    by: draft.sted?.by ?? ny?.by ?? '',
    bun: ny?.bun ?? 1,
    lukket: 0,
    besog: [],
  };
}

function previewPlace(ctx) {
  const { draft } = ctx;
  const place = ctx.place ?? basePlace(draft);
  const { karakterer, detaljer } = draft;
  const price = text => {
    const value = parseDecimal(text);
    return Number.isFinite(value) ? value : null;
  };
  const base = ['bolle', 'smor', 'ost'].every(key => typeof karakterer[key] === 'number');
  const all = base && ['kaffe', 'sodt'].every(key => typeof karakterer[key] === 'number');
  const visit = {
    dato: detaljer.dato,
    ...Object.fromEntries(
      Object.entries(karakterer).filter(([, value]) => typeof value === 'number'),
    ),
    bmo: base ? bmoScore(karakterer) : null,
    kit: all ? kitScore(karakterer) : null,
    ostetype: detaljer.ostetype.trim() || null,
    pris: price(detaljer.pris),
    prisKit: price(detaljer.prisKit),
    link: normaliseLink(detaljer.link)?.link ?? null,
  };
  const earlier = (place.besog ?? []).filter(item => !item.skjult);
  return {
    ...place,
    navn: place.navn || 'Nyt sted',
    besog: [visit, ...earlier].sort((a, b) => b.dato.localeCompare(a.dato)),
  };
}

async function loadPlace(ctx) {
  const id = ctx.draft.sted?.id;
  if (!id) return;
  try {
    ctx.place = (await get('sted', { id })).sted;
  } catch (error) {
    return;
  }
  if (ctx.alive) ctx.onPlace?.();
}

function gradesStep(ctx) {
  const { draft } = ctx;
  const preview = h('div');
  const bmo = h('b.skive.lille');
  const kit = h('b');
  const paintPreview = () => preview.replaceChildren(placeCard(previewPlace(ctx)));
  const paintScore = () => {
    const base = ['bolle', 'smor', 'ost'].every(key => typeof draft.karakterer[key] === 'number');
    const all =
      base &&
      typeof draft.karakterer.kaffe === 'number' &&
      typeof draft.karakterer.sodt === 'number';
    bmo.textContent = base ? number(bmoScore(draft.karakterer), 1) : '–';
    kit.textContent = all ? number(kitScore(draft.karakterer), 1) : '–';
  };
  const where = h('p.hvor');
  const paintWhere = () => {
    const place = ctx.place ?? basePlace(draft);
    clear(where).append(
      h('img', { src: `/assets/art/bun-${place.bun ?? 1}.svg`, alt: '' }),
      h(
        'span.tekst',
        h('span.navn', place.navn ? `${place.navn}, ${place.by}` : 'Intet sted valgt'),
      ),
      h('a.link', { href: `#ny/${draft.id}/1` }, place.navn ? 'Skift' : 'Vælg'),
    );
  };
  const rows = GRADES.map(([key, label]) => {
    const row = bunRating({
      label,
      value: draft.karakterer[key],
      onChange: value => {
        draft.karakterer[key] = value;
        clearError(ctx, key);
        paintScore();
        paintPreview();
        changed(ctx);
      },
    });
    const message = h('p.besked', { id: `f-${key}-fejl`, role: 'alert', hidden: true });
    const slider = row.querySelector('[role="slider"]');
    slider.setAttribute('aria-describedby', message.id);
    ctx.fields.set(key, { control: slider, message });
    row.append(message);
    return row;
  });
  rows[0].append(h('p.tip', 'Tryk på en bolle. Tryk igen for en halv.'));
  ctx.onPlace = () => {
    paintWhere();
    paintPreview();
  };
  paintWhere();
  paintScore();
  paintPreview();
  loadPlace(ctx);
  setActionBar([
    h(
      'div.score',
      bmo,
      h('span.t', h('b', 'BMO-score'), 'ud af 6'),
      h('span.kit', kit, 'med kaffe og sødt'),
    ),
    nextButton(ctx),
  ]);
  return [
    h(
      'div.ny-to',
      h('div', where, ...rows),
      h('aside.live', h('h2', 'Sådan ser det ud på kortet'), preview),
    ),
  ];
}

async function loadCheeses() {
  if (cheeses) return cheeses;
  const count = new Map();
  try {
    const { indhold } = await get('eksport', { format: 'json' });
    for (const place of JSON.parse(indhold).steder) {
      for (const visit of place.besog) {
        if (visit.ostetype) count.set(visit.ostetype, (count.get(visit.ostetype) ?? 0) + 1);
      }
    }
  } catch (error) {
    count.clear();
  }
  cheeses = [...count]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'da'))
    .map(([name]) => name);
  return cheeses;
}

function detailsStep(ctx) {
  const details = ctx.draft.detaljer;
  const date = textInput(ctx, 'dato', details, {
    type: 'date',
    min: '2015-01-01',
    max: tomorrow(),
  });
  const chip = h(
    'button.chip',
    {
      type: 'button',
      'aria-pressed': details.dato === today(),
      onclick: () => {
        date.value = today();
        date.dispatchEvent(new Event('input'));
      },
    },
    'I dag',
  );
  date.addEventListener('input', () =>
    chip.setAttribute('aria-pressed', String(date.value === today())),
  );
  const suggestions = h('datalist', { id: 'ostetyper' });
  loadCheeses().then(names => {
    if (ctx.alive)
      suggestions.append(...names.slice(0, 40).map(name => h('option', { value: name })));
  });
  const cheese = textInput(ctx, 'ostetype', details, { list: 'ostetyper', maxlength: 60 });
  const price = (key, label) => {
    const control = textInput(ctx, key, details, { inputmode: 'decimal' });
    return labelled(ctx, key, label, control, { wrap: h('span.enhed', control, h('i', 'kr.')) });
  };
  const hint = h('small.fint', { role: 'status' });
  const link = textInput(ctx, 'link', details, {
    inputmode: 'url',
    autocapitalize: 'off',
    spellcheck: 'false',
  });
  const paintHint = () => {
    const found = normaliseLink(details.link);
    clear(hint);
    if (found)
      hint.append(
        h('span.ok.mini', icon('tjek')),
        found.kind === 'reel' ? 'Ligner en reel' : 'Ligner et opslag',
      );
  };
  link.addEventListener('input', paintHint);
  link.addEventListener('change', () => {
    showErrors(
      ctx,
      validateStep(ctx.draft, 3).filter(item => item.field === 'link'),
    );
  });
  paintHint();
  let note;
  if (state.locked) {
    note = h(
      'div.felt.hemmelig',
      h('span', icon('laas', 's'), 'Privat note'),
      h('div.laast', 'Lås telefonen op for at skrive en privat note.'),
    );
  } else {
    const area = h('textarea', { rows: 2, maxlength: 1500, value: details.note });
    area.addEventListener('input', () => {
      details.note = area.value;
      clearError(ctx, 'note');
      changed(ctx);
    });
    note = labelled(ctx, 'note', [icon('laas', 's'), 'Privat note'], area, {
      after: [h('small', 'Kun holdet kan læse den. Den bliver aldrig udgivet.')],
    });
    note.classList.add('hemmelig');
  }
  setActionBar(nextButton(ctx));
  return [
    h('h3.sp', 'Lidt mere om besøget'),
    h(
      'div.felter',
      labelled(ctx, 'dato', 'Dato', date, { wrap: h('div.med', date, chip) }),
      labelled(ctx, 'ostetype', 'Ostetype', cheese, { after: [suggestions] }),
      h('div.to-felter', price('pris', 'Bolle med ost'), price('prisKit', 'Med kaffe og sødt')),
      labelled(ctx, 'link', 'Link til Instagram', link, { after: [hint] }),
      note,
    ),
  ];
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colours = ['--orange', '--cheese', '--jam', '--ok'];
  const layer = h('div.konfetti', { 'aria-hidden': 'true' });
  for (let index = 0; index < 28; index += 1) {
    const piece = h('i');
    piece.style.setProperty('--x', `${Math.random() * 100}%`);
    piece.style.setProperty('--c', `var(${colours[index % colours.length]})`);
    layer.append(piece);
    piece.animate(
      [
        { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
        {
          transform: `translate(${(Math.random() - 0.5) * 30}vw, 105vh) rotate(${Math.random() * 720}deg)`,
          opacity: 0.2,
        },
      ],
      { duration: 1200 + Math.random() * 900, easing: 'ease-in', fill: 'forwards' },
    );
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 2300);
}

function failureText(error) {
  if (error?.code === 'laast') return error.message;
  if (error instanceof ApiError && error.code === 'net')
    return 'Der er ingen forbindelse. Prøv igen.';
  if (error instanceof ApiError && error.status === 429) return 'Prøv igen om lidt.';
  if (error instanceof ApiError && error.code === 'trin') {
    return 'Face ID blev ikke bekræftet. Det du har skrevet er gemt. Prøv igen.';
  }
  return 'Det lykkedes ikke. Tjek felterne og prøv igen.';
}

function finished(ctx, { live, created, visit }) {
  setActionBar(null);
  const title = live ? 'Udgivet. Nu er den på kortet.' : 'Gemt. Venter på udgivelse.';
  if (ctx.alive) {
    ctx.root.replaceChildren(
      h(
        'div.kort.faerdig',
        h('div.kort-hoved', h('h2', title)),
        h(
          'p.sub',
          live
            ? 'Anmeldelsen er signeret og står i logbogen.'
            : 'Du kan udgive fra Hjem, når du er klar.',
        ),
        h(
          'div.stak',
          visit ? h('a.btn.ost', { href: `#instagram/${visit.id}` }, 'Lav Instagram-kort') : null,
          h('a.btn.papir', { href: '#ny' }, 'Ny anmeldelse'),
          h('a.btn.papir', { href: '#hjem' }, 'Til Hjem'),
        ),
      ),
    );
  }
  notify(title);
  if (live && created) confetti();
}

async function publish(ctx, button, message) {
  if (ctx.busy) return;
  const problem = firstProblem(ctx.draft, 3);
  if (problem) {
    fail(ctx, problem);
    return;
  }
  ctx.busy = true;
  button.disabled = true;
  message.hidden = true;
  const { draft } = ctx;
  try {
    if (!draft.sted.id) {
      const { sted } = await post('sted-gem', { sted: placeBody(draft.sted.ny) });
      draft.sted = { id: sted.id, navn: sted.navn, by: sted.by };
      draft.oprettet = true;
      saveDraft(draft);
    }
    const body = visitBody(draft, draft.id);
    const note = draft.detaljer.note.trim();
    if (note) body.note = await sealNote(draft.id, note);
    let visit = null;
    try {
      visit = (await post('besoeg-gem', { sted: draft.sted.id, besoeg: body })).besoeg;
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'optaget') throw error;
    }
    ctx.done = true;
    clearTimeout(ctx.timer);
    forgetDraft(draft.id);
    let live = true;
    try {
      await publishNow();
    } catch (error) {
      live = false;
    }
    finished(ctx, { live, created: draft.oprettet === true, visit });
  } catch (error) {
    message.textContent = failureText(error);
    message.hidden = false;
    button.disabled = false;
  } finally {
    ctx.busy = false;
  }
}

function publishStep(ctx) {
  const holder = h('div');
  const paint = () => holder.replaceChildren(placeCard(previewPlace(ctx)));
  ctx.onPlace = paint;
  paint();
  loadPlace(ctx);
  const message = h('p.besked', { role: 'alert', hidden: true });
  const button = h(
    'button.btn.fuld',
    { type: 'button', onclick: () => publish(ctx, button, message) },
    icon('face'),
    'Udgiv med Face ID',
  );
  ctx.enter = () => publish(ctx, button, message);
  setActionBar([message, button, h('p.sub', 'Signeres to gange og skrives i logbogen.')]);
  return [h('div.ny-to', h('div', h('h3.sp', 'Sådan ser det ud på kortet'), holder))];
}

async function placeFor(id) {
  try {
    return (await get('sted', { id })).sted;
  } catch (error) {
    return null;
  }
}

async function begin(params) {
  const known = params.id === undefined ? null : await loadDraft(params.id);
  const draft = known ?? emptyDraft(params.id ?? newDraftId());
  const place = !known && params.query?.sted ? await placeFor(params.query.sted) : null;
  if (place) draft.sted = { id: place.id, navn: place.navn, by: place.by };
  if (params.id !== undefined) return { draft, step: params.step, place };
  const step = place ? 2 : 1;
  history.replaceState(null, '', `#ny/${draft.id}/${step}`);
  return { draft, step, place };
}

export async function mount(root, params) {
  const { draft, step, place } = await begin(params);
  const ctx = {
    root,
    draft,
    step,
    place,
    alive: true,
    done: false,
    busy: false,
    timer: 0,
    fields: new Map(),
    stops: [],
    enter: null,
    normalise: null,
    paintStatus: null,
    onPlace: null,
  };
  ctx.enter = () => next(ctx);
  root.dataset.skaerm = STEPS[step - 1][0];
  root.classList.add('flow');
  const builders = [placeStep, gradesStep, detailsStep, publishStep];
  root.append(header(ctx), trail(ctx), statusLine(ctx), ...builders[step - 1](ctx));
  root.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || !(event.target instanceof HTMLInputElement))
      return;
    event.preventDefault();
    ctx.enter();
  });
  if (recheck === draft.id) {
    recheck = null;
    const errors = validateStep(draft, step);
    if (errors.length) showErrors(ctx, errors);
  }
  return () => {
    ctx.alive = false;
    if (ctx.timer) keep(ctx);
    for (const stop of ctx.stops) stop();
  };
}
