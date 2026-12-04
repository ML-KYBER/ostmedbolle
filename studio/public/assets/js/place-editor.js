import { h, icon } from './dom.js';
import { ApiError, get } from './api-client.js';
import { clock, date, number, price } from './format.js';
import { confirmSheet, navigate, notify } from './shell.js';
import { state, subscribe } from './state.js';
import { hoursEditor } from './opening-hours.js';
import { placeCard } from './place-card.js';
import { pinPicker } from './studio-map.js';
import { bunRating } from './bun-rating.js';
import { bmoScore, kitScore } from './score-rule.js';
import { lockMessage, openNote, sealNote } from './e2e-keys.js';
import { stepUp } from './sign-in.js';
import { commit, districts, failureText, loadPlaces } from './places.js';

const GRADES = [
  ['bolle', 'Bollen'],
  ['ost', 'Osten'],
  ['smor', 'Smørret'],
  ['kaffe', 'Kaffen'],
  ['sodt', 'Det søde'],
];
const ADDRESS = /^https:\/\/[A-Za-z0-9][A-Za-z0-9._~:/?#[\]@!$&()*+,;=%-]*$/;
const INSTAGRAM =
  /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/(p|reel)\/([A-Za-z0-9_-]{5,30})(?:[/?#].*)?$/i;
const ZONE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Copenhagen' });
const comma = value =>
  value === null || value === undefined ? '' : String(value).replace('.', ',');
const one = value => number(value, 1);

function readText(message, max, optional = false) {
  return text => {
    const value = text.trim();
    if (optional && value === '') return null;
    const length = [...value].length;
    if (length < 1 || length > max) throw new Error(message);
    return value;
  };
}

function readNumber(message, min, max, places, optional = false) {
  return text => {
    const clean = text.trim().replace(',', '.');
    if (optional && clean === '') return null;
    const value = /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : Number.NaN;
    const scaled = value * 10 ** places;
    const fine = optional ? Math.abs(scaled - Math.round(scaled)) < 1e-6 : true;
    if (!Number.isFinite(value) || value < min || value > max || !fine) throw new Error(message);
    return optional ? Math.round(scaled) / 10 ** places : Number(value.toFixed(places));
  };
}

function readAddress(text) {
  let value = text.trim();
  if (value === '') return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`;
  if (value.length > 200 || !ADDRESS.test(value)) {
    throw new Error('Adressen skal være en https-adresse, fx https://eksempel.dk.');
  }
  return value;
}

function readLink(text) {
  const value = text.trim();
  if (value === '') return null;
  const found = INSTAGRAM.exec(value);
  if (!found) throw new Error('Det skal være et link til et opslag eller en reel på Instagram.');
  return `https://www.instagram.com/${found[1].toLowerCase()}/${found[2]}/`;
}

function readDate(text) {
  const tomorrow = ZONE.format(new Date(Date.now() + 86400000));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text < '2015-01-01' || text > tomorrow) {
    throw new Error('Vælg en dato fra 1. januar 2015 til i morgen.');
  }
  return text;
}

function enqueue(ctx, task) {
  const run = async () => {
    try {
      const done = await task();
      if (done && ctx.alive) {
        ctx.stamp.replaceChildren(
          h('span.ok.mini', icon('tjek')),
          `Gemt ${clock(Date.now() / 1000)}`,
        );
        paintAll(ctx);
      }
      return done;
    } catch (error) {
      if (ctx.alive) await failure(ctx, error);
      return false;
    }
  };
  ctx.queue = ctx.queue.then(run);
  return ctx.queue;
}

async function failure(ctx, error) {
  if (error instanceof ApiError && error.status === 409) {
    notify('Det er ændret af en anden, mens du skrev. Det nyeste er hentet.');
    await reload(ctx);
    return;
  }
  notify(failureText(error));
}

function paintAll(ctx) {
  for (const fn of ctx.painters) fn();
  for (const field of ctx.fields) field.sync();
}

function save(ctx, patch, text) {
  return enqueue(ctx, async () => {
    const body = { sted: { id: ctx.place.id, rev: ctx.place.rev, ...patch } };
    const reply = await commit('sted-gem', body, `${text} gemt`, () => reload(ctx));
    ctx.place = { ...reply.sted, besog: ctx.place.besog };
    return true;
  });
}

function saveVisit(ctx, visit, patch, text) {
  return enqueue(ctx, async () => {
    const body = { sted: ctx.place.id, besoeg: { id: visit.id, rev: visit.rev, ...patch } };
    const reply = await commit('besoeg-gem', body, `${text} gemt`, () => reload(ctx));
    Object.assign(visit, reply.besoeg);
    return true;
  });
}

function field(ctx, { label, value, read, store, show = comma, attrs = {}, live }) {
  const input = h('input', { type: 'text', autocomplete: 'off', 'aria-label': label, ...attrs });
  const message = h('small.fejl', { role: 'alert', hidden: true });
  const flag = text => {
    message.textContent = text;
    message.hidden = text === '';
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };
  const sync = () => {
    if (document.activeElement !== input) input.value = show(value());
  };
  input.value = show(value());
  input.addEventListener('input', () => live?.(input.value));
  input.addEventListener('change', async () => {
    let parsed;
    try {
      parsed = read(input.value);
    } catch (error) {
      flag(error.message);
      return;
    }
    flag('');
    live?.(null);
    if (parsed !== value()) {
      if (!(await store(parsed))) input.value = show(value());
    }
    input.value = show(value());
  });
  ctx.fields.push({ sync });
  return h('label.felt', h('span', label), input, message);
}

function head(ctx) {
  const tag = h('span.tag');
  const title = h('h1');
  ctx.stamp = h('span.gemt');
  ctx.painters.push(() => {
    const { place } = ctx;
    title.textContent = place.navn;
    tag.className = `tag ${place.skjult ? 'moerk' : place.udgivet === null ? '' : 'groen'}`.trim();
    tag.textContent = place.skjult
      ? 'Skjult'
      : place.udgivet === null
        ? 'Ikke udgivet'
        : 'På kortet';
  });
  const back = h(
    'a.rund',
    { href: '#steder', 'aria-label': 'Tilbage til steder' },
    icon('tilbage'),
  );
  return [h('header.top', back, tag, h('span.fri'), ctx.stamp), title];
}

function basics(ctx) {
  const list = h('datalist', { id: 'bydele-sted' });
  const fill = () => list.replaceChildren(...districts().map(by => h('option', { value: by })));
  fill();
  loadPlaces().then(
    () => ctx.alive && fill(),
    () => null,
  );
  const slug = h('span.slug');
  const hint = h('small');
  ctx.painters.push(() => {
    slug.textContent = ctx.place.slug;
    hint.textContent =
      ctx.place.udgivet === null
        ? 'Følger navnet, til stedet er udgivet. Så bliver adressen låst.'
        : 'Låst, så gamle links bliver ved med at virke.';
  });
  const preview = key => text => {
    if (text === null || text.trim() === '') delete ctx.preview[key];
    else ctx.preview[key] = text.trim();
    ctx.painters[ctx.cardAt]();
  };
  const name = field(ctx, {
    label: 'Navn',
    value: () => ctx.place.navn,
    read: readText('Skriv et navn på 1 til 60 tegn.', 60),
    store: value => save(ctx, { navn: value }, 'Navn'),
    attrs: { maxlength: 60, autocapitalize: 'words' },
    live: preview('navn'),
  });
  const district = field(ctx, {
    label: 'Bydel',
    value: () => ctx.place.by,
    read: readText('Skriv en bydel eller by på 1 til 40 tegn.', 40),
    store: value => save(ctx, { by: value }, 'Bydel'),
    attrs: { maxlength: 40, list: 'bydele-sted', autocapitalize: 'words' },
    live: preview('by'),
  });
  return h(
    'div.kort',
    h(
      'div.felter',
      name,
      district,
      list,
      h('div.felt', h('span', 'Adresse på kortet'), h('span.laast', icon('laas', 's'), slug), hint),
    ),
  );
}

function position(ctx) {
  const sub = h('span.sub');
  const pin = h('div.sted-pin');
  let pinAt = null;
  const mountPin = () => {
    pinAt = `${ctx.place.lat},${ctx.place.lon}`;
    try {
      const picker = pinPicker({
        lat: ctx.place.lat,
        lon: ctx.place.lon,
        onChange: (first, second) => {
          const point =
            first !== null && typeof first === 'object' ? first : { lat: first, lon: second };
          const lat = Number(point.lat.toFixed(6));
          const lon = Number(point.lon.toFixed(6));
          pinAt = `${lat},${lon}`;
          save(ctx, { lat, lon }, 'Placering');
        },
      });
      pin.replaceChildren(...(picker instanceof Node ? [picker] : []));
    } catch (error) {
      pin.replaceChildren();
    }
  };
  ctx.painters.push(() => {
    sub.textContent = `${number(ctx.place.lat, 4)} N, ${number(ctx.place.lon, 4)} Ø`;
    if (pinAt !== `${ctx.place.lat},${ctx.place.lon}`) mountPin();
  });
  const axis = (key, label, limit, message) =>
    field(ctx, {
      label,
      value: () => ctx.place[key],
      read: readNumber(message, -limit, limit, 6),
      store: value => save(ctx, { [key]: value }, 'Placering'),
      attrs: { inputmode: 'decimal' },
    });
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Placering'), sub),
    pin,
    h(
      'div.to-felter',
      axis('lat', 'Breddegrad', 90, 'Skriv bredden som et tal mellem -90 og 90, fx 55,69.'),
      axis('lon', 'Længdegrad', 180, 'Skriv længden som et tal mellem -180 og 180, fx 12,55.'),
    ),
  );
}

function buns(ctx) {
  const buttons = [1, 2, 3, 4, 5, 6].map(art =>
    h(
      'button',
      {
        type: 'button',
        'aria-label': `Bolle ${art}`,
        onclick: () => ctx.place.bun !== art && save(ctx, { bun: art }, 'Bolle'),
      },
      h('img', { src: `/assets/art/bun-${art}.svg`, alt: '' }),
    ),
  );
  ctx.painters.push(() =>
    buttons.forEach((button, index) =>
      button.setAttribute('aria-pressed', String(ctx.place.bun === index + 1)),
    ),
  );
  return h(
    'div.kort.bun-kort',
    h('div.kort-hoved', h('h2', 'Bolle på kortet')),
    h('div.bollevalg', { role: 'group', 'aria-label': 'Bolle på kortet' }, buttons),
  );
}

function hours(ctx) {
  const holder = h('div');
  const mountHours = () =>
    holder.replaceChildren(
      hoursEditor({
        value: ctx.place.t,
        onChange: async t => {
          if (!(await save(ctx, { t }, 'Åbningstider')) && ctx.alive) mountHours();
        },
      }),
    );
  mountHours();
  return h('div.kort', h('div.kort-hoved', h('h2', 'Åbningstider')), holder);
}

function links(ctx) {
  const address = (key, label) =>
    field(ctx, {
      label,
      value: () => ctx.place[key],
      read: readAddress,
      store: value => save(ctx, { [key]: value }, label),
      show: value => value ?? '',
      attrs: {
        inputmode: 'url',
        placeholder: 'https://',
        autocapitalize: 'off',
        spellcheck: 'false',
      },
    });
  return h('div.kort', h('div.felter', address('web', 'Hjemmeside'), address('menu', 'Menukort')));
}

function noteBlock(ctx, visit) {
  const box = h('div.felt.hemmelig');
  let shown = null;
  const paint = async () => {
    if (shown === state.locked) return;
    shown = state.locked;
    if (state.locked) {
      box.replaceChildren(
        h('span', icon('laas', 's'), 'Privat note'),
        h('div.laast', `Låst. ${lockMessage()}`),
        h('button.btn.lille.papir', { type: 'button', onclick: () => stepUp() }, 'Lås op'),
      );
      return;
    }
    const area = h('textarea', {
      rows: 3,
      maxlength: 1500,
      disabled: true,
      placeholder: 'Åbner noten',
      'aria-label': 'Privat note',
    });
    const message = h('small.fejl', { role: 'alert', hidden: true });
    let opened = '';
    box.replaceChildren(h('span', icon('laas', 's'), 'Privat note'), area, message);
    try {
      opened = (await openNote(visit.uid, visit.note)) ?? '';
      area.value = opened;
      area.disabled = false;
      area.placeholder = '';
    } catch (error) {
      message.textContent = 'Noten kan ikke åbnes på denne enhed.';
      message.hidden = false;
      return;
    }
    area.addEventListener('change', async () => {
      try {
        const sealed = await sealNote(visit.uid, area.value.trim());
        if (sealed !== visit.note && !(await saveVisit(ctx, visit, { note: sealed }, 'Noten'))) {
          area.value = opened;
          return;
        }
        opened = area.value.trim();
      } catch (error) {
        notify(error?.code === 'laast' ? error.message : failureText(error));
        area.value = opened;
      }
    });
  };
  ctx.notes.add(paint);
  paint();
  return box;
}

function visitForm(ctx, visit, rebuild) {
  const reset = ok => ok || rebuild();
  const grades = GRADES.map(([key, label]) =>
    bunRating({
      label,
      value: visit[key],
      onChange: value => saveVisit(ctx, visit, { [key]: value }, label).then(reset),
    }),
  );
  const line = h('p.sub.visit-score');
  ctx.painters.push(() => {
    const bmo = visit.bmo ?? bmoScore(visit);
    const kit = visit.kit ?? kitScore(visit);
    line.textContent = `BMO-score ${one(bmo)}, med kaffe og sødt ${one(kit)}.`;
  });
  const text = (key, label, read, attrs, show) =>
    field(ctx, {
      label,
      value: () => visit[key],
      read,
      store: value => saveVisit(ctx, visit, { [key]: value }, label),
      show: show ?? (value => value ?? ''),
      attrs,
    });
  const money = key => value => comma(value);
  const day = text('dato', 'Dato', readDate, {
    type: 'date',
    min: '2015-01-01',
    max: ZONE.format(new Date(Date.now() + 86400000)),
  });
  return [
    h('div.felter', day),
    ...grades,
    line,
    h(
      'div.felter',
      h(
        'div.to-felter',
        text(
          'pris',
          'Bolle med ost',
          readNumber('Skriv en pris i kroner, højst to decimaler.', 0, 2000, 2, true),
          { inputmode: 'decimal' },
          money('pris'),
        ),
        text(
          'prisKit',
          'Med kaffe og sødt',
          readNumber('Skriv en pris i kroner, højst to decimaler.', 0, 2000, 2, true),
          { inputmode: 'decimal' },
          money('prisKit'),
        ),
      ),
      text('ostetype', 'Ostetype', readText('Højst 60 tegn.', 60, true), { maxlength: 60 }),
      text('link', 'Link til Instagram', readLink, {
        inputmode: 'url',
        autocapitalize: 'off',
        spellcheck: 'false',
      }),
      noteBlock(ctx, visit),
    ),
  ];
}

function visitActions(ctx, visit) {
  const hide = h('button.btn.papir.lille', { type: 'button' });
  const flip = () =>
    enqueue(ctx, async () => {
      const skjult = !visit.skjult;
      const body = { type: 'besoeg', id: visit.id, rev: visit.rev, skjult };
      const text = skjult ? 'Anmeldelsen er skjult' : 'Anmeldelsen er vist igen';
      const reply = await commit('skjul', body, text, () => reload(ctx));
      Object.assign(visit, { rev: reply.rev, skjult: skjult ? 1 : 0 });
      return true;
    });
  hide.addEventListener('click', flip);
  ctx.painters.push(() =>
    hide.replaceChildren(icon('skjul', 's'), visit.skjult ? 'Vis igen' : 'Skjul'),
  );
  const remove = async () => {
    const sure = await confirmSheet({
      title: 'Slet anmeldelsen?',
      text: `Anmeldelsen fra ${date(visit.dato)} ligger i papirkurven i 30 dage. Det kræver Face ID.`,
      action: {
        label: 'Slet',
        run: async () => {
          await ctx.queue;
          const body = { type: 'besoeg', id: visit.id, rev: visit.rev };
          await commit('slet', body, 'Anmeldelsen ligger i papirkurven', () => reload(ctx));
        },
      },
    });
    if (sure && ctx.alive) await reload(ctx);
  };
  return h(
    'div.knapper',
    hide,
    h(
      'button.btn.fare.lille',
      { type: 'button', 'aria-haspopup': 'dialog', onclick: remove },
      icon('skrald', 's'),
      'Slet',
    ),
  );
}

function visitItem(ctx, visit) {
  const name = h('span.navn');
  const sub = h('span.sub');
  const tag = h('span.tag.moerk', 'Skjult');
  const pill = h('span.pille');
  const panel = h('div.besog-ret', { hidden: true });
  const toggle = h(
    'button.rad',
    { type: 'button', 'aria-expanded': 'false' },
    h('span.tekst', name, sub),
    tag,
    pill,
    icon('ned'),
  );
  const fill = () => {
    panel.replaceChildren(...visitForm(ctx, visit, fill), visitActions(ctx, visit));
    paintAll(ctx);
  };
  const set = open => {
    if (open && panel.childElementCount === 0) fill();
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    ctx.open = open ? visit.id : null;
  };
  toggle.addEventListener('click', () => set(panel.hidden));
  ctx.painters.push(() => {
    name.textContent = date(visit.dato);
    sub.textContent =
      [visit.ostetype, visit.pris === null ? null : price(visit.pris)].filter(Boolean).join(', ') ||
      'Ingen detaljer';
    tag.hidden = !visit.skjult;
    pill.textContent = visit.bmo === null || visit.bmo === undefined ? '' : one(visit.bmo);
  });
  if (ctx.open === visit.id) set(true);
  return h('li', toggle, panel);
}

function visits(ctx) {
  const list = h('ul.raekker.besog-liste');
  const { besog } = ctx.place;
  if (besog.length === 0) list.append(h('li.tom', h('p.sub', 'Ingen anmeldelser endnu.')));
  else list.append(...besog.map(visit => visitItem(ctx, visit)));
  return h(
    'div.kort',
    h(
      'div.kort-hoved',
      h('h2', 'Anmeldelser'),
      h('a.link', { href: `#ny?sted=${ctx.place.id}` }, 'Ny her'),
    ),
    list,
  );
}

function removal(ctx) {
  const knob = h('span.kontakt');
  const closed = h(
    'button.skift',
    { type: 'button', role: 'switch', 'aria-checked': 'false' },
    h(
      'span.tekst',
      h('span.navn', 'Lukket for altid'),
      h('span.sub', 'Sætter mærket Lukket på kortet. Stedet forlader ranglisten.'),
    ),
    knob,
  );
  closed.addEventListener('click', () => save(ctx, { lukket: ctx.place.lukket ? 0 : 1 }, 'Lukket'));
  const hide = h('button.btn.papir.lille', { type: 'button' });
  hide.addEventListener('click', () =>
    enqueue(ctx, async () => {
      const skjult = !ctx.place.skjult;
      const body = { type: 'sted', id: ctx.place.id, rev: ctx.place.rev, skjult };
      const text = skjult ? 'Stedet er skjult på kortet' : 'Stedet er på kortet igen';
      const reply = await commit('skjul', body, text, () => reload(ctx));
      Object.assign(ctx.place, { rev: reply.rev, skjult: skjult ? 1 : 0 });
      return true;
    }),
  );
  const remove = async () => {
    const count = ctx.place.besog.length;
    const sure = await confirmSheet({
      title: `Slet ${ctx.place.navn}?`,
      text: `Stedet og ${count === 1 ? 'dets anmeldelse' : `dets ${count} anmeldelser`} ligger i papirkurven i 30 dage. Det kræver Face ID.`,
      action: {
        label: 'Slet',
        run: async () => {
          await ctx.queue;
          const body = { type: 'sted', id: ctx.place.id, rev: ctx.place.rev };
          await commit('slet', body, 'Lagt i papirkurven');
        },
      },
    });
    if (sure && ctx.alive) navigate('#steder');
  };
  ctx.painters.push(() => {
    closed.setAttribute('aria-checked', String(Boolean(ctx.place.lukket)));
    knob.classList.toggle('til', Boolean(ctx.place.lukket));
    hide.replaceChildren(icon('skjul', 's'), ctx.place.skjult ? 'Vis igen' : 'Skjul');
  });
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Fjern fra kortet')),
    closed,
    h(
      'div.knapper',
      hide,
      h(
        'button.btn.fare.lille',
        { type: 'button', 'aria-haspopup': 'dialog', onclick: remove },
        icon('skrald', 's'),
        'Slet',
      ),
    ),
    h(
      'p.sub',
      'Skjul kan altid fortrydes. Slet kræver Face ID, og stedet ligger i papirkurven i 30 dage.',
    ),
  );
}

function publicCard(ctx) {
  const holder = h('div.sted-kort');
  const note = h('p.sub');
  ctx.cardAt = ctx.painters.length;
  ctx.painters.push(() => {
    const { place } = ctx;
    const shown = place.besog.filter(visit => !visit.skjult);
    holder.replaceChildren(placeCard({ ...place, ...ctx.preview, besog: shown }));
    note.textContent = place.skjult
      ? 'Stedet er skjult og vises ikke på kortet.'
      : shown.length === 0
        ? 'Uden en anmeldelse vises stedet ikke på kortet.'
        : '';
  });
  return h('div.stak', h('p.sub', 'Sådan ser kortet ud'), holder, note);
}

function build(ctx) {
  Object.assign(ctx, { painters: [], fields: [], preview: {} });
  ctx.notes.clear();
  const [top, title] = head(ctx);
  const cardColumn = publicCard(ctx);
  const left = h('div.stak.sted-a', basics(ctx), position(ctx), buns(ctx));
  const right = h('div.stak.sted-b', hours(ctx), links(ctx), visits(ctx), removal(ctx));
  cardColumn.classList.add('sted-c');
  ctx.root.replaceChildren(top, title, h('div.editor', left, right, cardColumn));
  paintAll(ctx);
}

function missing(error) {
  const gone = error instanceof ApiError && error.status === 404;
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', gone ? 'Stedet findes ikke' : 'Stedet kunne ikke hentes')),
    h(
      'p.sub',
      gone
        ? 'Det kan være slettet. Kig i Papirkurv, eller gå tilbage til Steder.'
        : 'Prøv igen om lidt.',
    ),
    h(
      'div.knapper',
      h('a.btn.lille.papir', { href: '#steder' }, 'Til Steder'),
      h('a.btn.lille.papir', { href: '#papirkurv' }, 'Papirkurv'),
    ),
  );
}

async function reload(ctx) {
  try {
    ctx.place = (await get('sted', { id: ctx.id })).sted;
  } catch (error) {
    if (ctx.alive) ctx.root.replaceChildren(missing(error));
    return;
  }
  if (ctx.alive) build(ctx);
}

export function mount(root, params) {
  const ctx = {
    root,
    id: params.id,
    place: null,
    alive: true,
    queue: Promise.resolve(),
    painters: [],
    fields: [],
    preview: {},
    notes: new Set(),
    open: null,
  };
  root.append(h('p.sub', { role: 'status' }, 'Henter stedet'));
  reload(ctx);
  const stop = subscribe(() => ctx.notes.forEach(paint => paint()));
  return () => {
    ctx.alive = false;
    stop();
  };
}
