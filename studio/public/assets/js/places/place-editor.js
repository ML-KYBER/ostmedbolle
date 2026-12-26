import { h, icon } from '../core/dom.js';
import { ApiError, get } from '../core/api-client.js';
import { clock } from '../core/format.js';
import { confirmSheet, navigate } from '../core/shell.js';
import { subscribe } from '../core/state.js';
import { hoursEditor } from './opening-hours.js';
import { placeCard } from './place-card.js';
import { pinPicker } from './studio-map.js';
import { commit, districts, loadPlaces } from './place-data.js';
import {
  enqueue,
  field,
  paintAll,
  readAddress,
  readNumber,
  readText,
  save,
} from './editor-fields.js';
import { publishButton } from '../publish/publish-button.js';
import { visitsCard } from './visit-editor.js';

function statusOf(place) {
  if (place.skjult) return { look: 'moerk', text: 'Skjult' };
  if (place.udgivet === null) return { look: '', text: 'Ikke udgivet' };
  return { look: 'groen', text: 'På kortet' };
}

function head(ctx) {
  const tag = h('span.tag');
  const title = h('h1');
  ctx.stamp = h('span.gemt');
  ctx.painters.push(() => {
    const { place } = ctx;
    title.textContent = place.navn;
    const { look, text } = statusOf(place);
    tag.className = `tag ${look}`.trim();
    tag.textContent = text;
    if (ctx.saved === null) ctx.stamp.replaceChildren();
    else ctx.stamp.replaceChildren(h('span.ok.mini', icon('tjek')), `Gemt ${clock(ctx.saved)}`);
  });
  const back = h(
    'a.rund',
    { href: '#steder', 'aria-label': 'Tilbage til steder' },
    icon('tilbage'),
  );
  return [h('header.top', back, tag, ctx.publish, h('span.fri'), ctx.stamp), title];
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
  const pin = h('div.sted-pin');
  let pinAt = null;
  let picker = null;
  const mountPin = () => {
    pinAt = `${ctx.place.lat},${ctx.place.lon}`;
    try {
      picker = pinPicker({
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
    } catch {
      picker = null;
      pin.replaceChildren();
    }
  };
  ctx.painters.push(() => {
    if (pinAt === `${ctx.place.lat},${ctx.place.lon}`) return;
    if (picker?.setPoint) {
      pinAt = `${ctx.place.lat},${ctx.place.lon}`;
      picker.setPoint({ lat: ctx.place.lat, lon: ctx.place.lon });
    } else mountPin();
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
    h('div.kort-hoved', h('h2', 'Placering')),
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
      const hidden = !ctx.place.skjult;
      const body = { type: 'sted', id: ctx.place.id, rev: ctx.place.rev, skjult: hidden };
      const text = hidden ? 'Stedet er skjult på kortet' : 'Stedet er på kortet igen';
      const reply = await commit('skjul', body, text, () => ctx.reload());
      Object.assign(ctx.place, { rev: reply.rev, skjult: hidden ? 1 : 0 });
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

function cardNote(place, shown) {
  if (place.skjult) return 'Stedet er skjult og vises ikke på kortet.';
  return shown.length === 0 ? 'Uden en anmeldelse vises stedet ikke på kortet.' : '';
}

function publicCard(ctx) {
  const holder = h('div.sted-kort');
  const note = h('p.sub');
  ctx.cardAt = ctx.painters.length;
  ctx.painters.push(() => {
    const { place } = ctx;
    const shown = place.besog.filter(visit => !visit.skjult);
    holder.replaceChildren(placeCard({ ...place, ...ctx.preview, besog: shown }));
    note.textContent = cardNote(place, shown);
  });
  return h('div.stak', h('p.sub', 'Sådan ser kortet ud'), holder, note);
}

function build(ctx) {
  Object.assign(ctx, { painters: [], fields: [], preview: {} });
  ctx.notes.clear();
  const [top, title] = head(ctx);
  const cardColumn = publicCard(ctx);
  const left = h('div.stak.sted-a', basics(ctx), position(ctx), buns(ctx));
  const right = h('div.stak.sted-b', hours(ctx), links(ctx), visitsCard(ctx), removal(ctx));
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
    saved: null,
    reload: () => reload(ctx),
  };
  const publish = publishButton();
  ctx.publish = publish.button;
  root.append(h('p.sub', { role: 'status' }, 'Henter stedet'));
  reload(ctx);
  const stop = subscribe(() => ctx.notes.forEach(paint => paint()));
  return () => {
    ctx.alive = false;
    stop();
    publish.stop();
  };
}
