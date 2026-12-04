import { h, icon } from './dom.js';
import { get } from './api-client.js';
import { state, subscribe, update } from './state.js';
import { clock, date, longDate, number, since } from './format.js';
import { listDrafts } from './drafts.js';
import { LockedError, grant, lockMessage, pendingGrants } from './e2e-keys.js';
import { publishNow } from './publish.js';
import * as signIn from './sign-in.js';
import { navigate, notify } from './shell.js';

const LINES = {
  ind: who => [`${who} loggede ind med Face ID`],
  ud: who => [`${who} loggede ud`],
  trin: who => [`${who} bekræftede med Face ID`],
  opret: who => [`${who} oprettede adgang`],
  ret: (who, d) => [`${who} ${d.ny ? 'oprettede' : 'rettede'} `, h('b', d.navn ?? '')],
  skjul: (who, d) => [`${who} skjulte `, h('b', d.navn ?? '')],
  vis: (who, d) => [`${who} viste `, h('b', d.navn ?? '')],
  slet: (who, d) => [`${who} slettede `, h('b', d.navn ?? '')],
  gendan: (who, d) => [`${who} gendannede `, h('b', d.navn ?? '')],
  fortryd: (who, d) => [`${who} fortrød en ændring af `, h('b', d.navn ?? '')],
  ryd: (who, d) => [h('b', d.navn ?? ''), ' røg ud af Papirkurv'],
  udgiv: who => [`${who} udgav kortet`],
  import: (who, d) => [`${number(d.steder ?? 0)} steder blev hentet ind`],
  noegle: (who, d) => {
    if (d.foer !== undefined || d.version !== undefined) return ['Nøglerne blev skiftet'];
    if (d.navn || d.enhed) {
      const device = d.enhed ? ` (${d.enhed})` : '';
      return [`${who} gav `, h('b', d.navn ?? 'en enhed'), ` adgang${device}`];
    }
    return [`${who} lavede holdets nøgle`];
  },
  invit: (who, d) => ['Invitation lavet til ', h('b', d.navn ?? '')],
  fjern: (who, d) => [h('b', d.navn ?? ''), ' blev fjernet'],
  afvist: () => ['Et forsøg blev afvist'],
  klon: () => ['En passkey blev afvist som kopi'],
  backup: (who, d) => [d.noegle ? 'Backupnøglen blev gemt' : 'Backup forseglet'],
};

async function quiet(task) {
  try {
    return await task();
  } catch (error) {
    return null;
  }
}

function unixOf(value) {
  if (typeof value === 'number') return value;
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? null : parsed / 1000;
}

function lockLabel() {
  const checks = state.checks;
  if (!checks) return 'Sikkerhed';
  return `Sikkerhed: ${checks.ok} af ${checks.total} tjek er grønne`;
}

function lockLink() {
  const link = h('a.rund', { href: '#sikkerhed', 'aria-label': lockLabel() }, icon('laas'));
  const paint = () => {
    link.setAttribute('aria-label', lockLabel());
    link.querySelector('.prik')?.remove();
    if (!state.checks) return;
    const green = state.checks.ok === state.checks.total;
    link.append(h(`span.prik${green ? '' : '.advarsel'}`));
  };
  paint();
  return { link, paint };
}

function stickers(tal) {
  const latest = tal.seneste;
  const average = tal.snit === null || tal.snit === undefined ? '-' : number(tal.snit, 1);
  const lastLine = latest
    ? [date(latest.dato), latest.bmo === null ? '' : number(latest.bmo, 1)]
        .filter(Boolean)
        .join(', ')
    : 'Skriv den første';
  return h(
    'ul.tal',
    h(
      'li.m.ost',
      h('b', number(tal.anmeldelser)),
      h('span', tal.anmeldelser === 1 ? 'anmeldelse' : 'anmeldelser'),
    ),
    h('li.m', h('b', number(tal.steder)), h('span', tal.steder === 1 ? 'sted' : 'steder')),
    h('li.m.jam', h('b', average), h('span', 'i snit ud af 6')),
    h(
      'li.m.koral',
      h('small', 'Seneste'),
      h('span.navn', latest?.navn ?? 'Ingen endnu'),
      h('span', lastLine),
    ),
  );
}

function bunOf(id) {
  let sum = 0;
  for (const char of String(id)) sum += char.charCodeAt(0);
  return (sum % 6) + 1;
}

function draftRow(draft, names) {
  const step = Math.min(4, Math.max(1, Number(draft.trin) || 1));
  const stamp = typeof draft.aendret === 'number' ? draft.aendret : unixOf(draft.aendret);
  const name = draft.sted?.ny?.navn ?? names.get(draft.sted?.id) ?? 'Ny anmeldelse';
  const kind = draft.sted?.ny ? 'Nyt sted' : `Trin ${step} af 4`;
  return h(
    'li',
    h(
      'a.rad',
      { href: `#ny/${draft.id}/${step}` },
      h('img.bolle', {
        src: `/assets/art/bun-${bunOf(draft.id)}.svg`,
        alt: '',
        width: 200,
        height: 142,
      }),
      h(
        'span.tekst',
        h('span.navn', name),
        h('span.sub', stamp ? `${kind}, ${since(stamp)}` : kind),
      ),
      h('span.btn.lille.ost', 'Fortsæt'),
    ),
  );
}

function draftsCard(drafts, names) {
  const empty =
    drafts === null
      ? 'Kladder kan ikke vises lige nu.'
      : 'Ingen kladder endnu. Start en med Ny anmeldelse.';
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Kladder'), h('span.tag.jam', icon('laas', 's'), 'Krypteret')),
    drafts?.length
      ? h(
          'ul.raekker',
          drafts.map(draft => draftRow(draft, names)),
        )
      : h('p.sub', empty),
  );
}

function grantRow(item) {
  const button = h(
    'button.btn.lille.ost',
    {
      type: 'button',
      onclick: async () => {
        button.disabled = true;
        try {
          await grant(item.passkey ?? item.id);
          row.remove();
          notify(`${item.navn} har fået adgang`);
        } catch (error) {
          button.disabled = false;
          notify('Det lykkedes ikke. Prøv igen.');
        }
      },
    },
    'Giv adgang',
  );
  const row = h(
    'li',
    h(
      'div.rad',
      h('span.ikon.jam', icon('hold')),
      h(
        'span.tekst',
        h('span.navn', item.navn),
        h('span.sub', `${item.enhed ?? 'Ny enhed'} venter`),
      ),
      button,
    ),
  );
  return row;
}

function grantsCard(list) {
  if (!list?.length) return null;
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Giv adgang'), h('span.tag.jam', icon('laas', 's'), 'Ny enhed')),
    h('ul.raekker', list.map(grantRow)),
  );
}

function pendingCard(count, published) {
  if (count > 0) {
    const note = h('p.sub.mangler', {
      hidden: true,
      role: 'status',
      style: { 'margin-top': '0.5rem' },
    });
    const button = h(
      'button.btn.fuld.ost',
      {
        type: 'button',
        onclick: async () => {
          button.disabled = true;
          note.hidden = true;
          try {
            const done = await publishNow();
            if (!done?.uaendret) notify('Udgivet');
            navigate('#hjem');
          } catch (error) {
            button.disabled = false;
            if (error instanceof LockedError) {
              note.textContent = error.message;
              note.hidden = false;
            } else if (error?.name !== 'PublishStopped') {
              notify('Det lykkedes ikke at udgive. Prøv igen.');
            }
          }
        },
      },
      icon('face'),
      'Udgiv nu',
    );
    const card = h(
      'div.kort',
      h('div.kort-hoved', h('h2', 'Ændringer venter')),
      h(
        'p.sub',
        `${count === 1 ? '1 ændring er' : `${number(count)} ændringer er`} gemt, men ikke udgivet på kortet endnu.`,
      ),
      note,
      button,
    );
    const paint = locked => {
      button.classList.toggle('ost', !locked);
      button.classList.toggle('papir', locked);
    };
    return { card, paint };
  }
  const stamp = published ? unixOf(published.tid) : null;
  const text = stamp
    ? `Alt er udgivet. Senest ${date(new Date(stamp * 1000))} kl. ${clock(stamp)}.`
    : 'Intet er udgivet endnu.';
  return { card: h('div.kort', h('p.hel', h('span.ok.mini', icon('tjek')), text)), paint() {} };
}

function lockedCard() {
  const button = h(
    'button.btn.fuld.ost',
    {
      type: 'button',
      onclick: async () => {
        button.disabled = true;
        try {
          await signIn.stepUp();
        } finally {
          button.disabled = false;
        }
      },
    },
    icon('face'),
    'Lås op',
  );
  const message = h('p.sub');
  const card = h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Telefonen er låst'), h('span.tag.jam', icon('laas', 's'), 'Låst')),
    message,
    button,
  );
  const paint = () => {
    card.hidden = !state.locked;
    message.textContent = lockMessage();
    const reason = state.passkey?.prf === false ? 'uden-prf' : (state.lockReason ?? 'laast');
    button.hidden =
      reason === 'uden-prf' || reason === 'motor' || typeof signIn.stepUp !== 'function';
  };
  return { card, paint };
}

function logText(line) {
  const who = line.navn ?? 'Nogen';
  const detail = line.tekst !== null && typeof line.tekst === 'object' ? line.tekst : {};
  return (LINES[line.art] ?? (() => [`${who} ${line.art}`]))(who, detail);
}

function logCard(lines) {
  const items = (lines ?? []).map(line => {
    const stamp = new Date(line.tid * 1000);
    const label = since(line.tid) === 'i dag' ? clock(line.tid) : date(stamp);
    return h('li', h('time', { datetime: stamp.toISOString() }, label), h('span', logText(line)));
  });
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Logbog'), h('a.link', { href: '#sikkerhed' }, 'Se alle')),
    items.length ? h('ol.log', items) : h('p.sub', 'Ingen linjer endnu.'),
  );
}

function failureCard() {
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Hjem kunne ikke hentes')),
    h('p.sub', 'Tjek forbindelsen og prøv igen.'),
    h(
      'button.btn.lille.ost',
      { type: 'button', onclick: () => navigate(location.hash) },
      'Prøv igen',
    ),
  );
}

async function placeNames(drafts) {
  const names = new Map();
  if (!drafts?.some(draft => draft.sted?.id)) return names;
  const reply = await quiet(() => get('steder'));
  for (const place of reply?.steder ?? []) names.set(place.id, place.navn);
  return names;
}

async function load(root, alive, stops) {
  let data;
  try {
    data = await get('hjem');
  } catch (error) {
    if (error?.status === 401) location.reload();
    else if (alive()) root.append(failureCard());
    return;
  }
  const [drafts, grants] = await Promise.all([quiet(listDrafts), quiet(pendingGrants)]);
  const names = await placeNames(drafts);
  if (!alive()) return;
  update({ pending: data.venter ?? 0 });
  const lock = lockedCard();
  const pending = pendingCard(data.venter ?? 0, data.udgivet);
  const others = [grantsCard(grants), draftsCard(drafts, names)];
  const stack = h('div.stak');
  const arrange = () => {
    lock.paint();
    pending.paint(state.locked);
    const [grantsNode, draftsNode] = others;
    const order = state.locked
      ? [lock.card, pending.card, grantsNode, draftsNode]
      : [pending.card, grantsNode, lock.card, draftsNode];
    const nodes = order.filter(Boolean);
    if (nodes.every((node, index) => stack.children[index] === node)) return;
    const focused = stack.contains(document.activeElement) ? document.activeElement : null;
    stack.replaceChildren(...nodes);
    focused?.focus({ preventScroll: true });
  };
  arrange();
  stops.push(subscribe(arrange));
  root.append(stickers(data.tal ?? {}), h('div.to', stack, logCard(data.log)));
}

export function mount(root) {
  let live = true;
  const { link, paint } = lockLink();
  const name = state.member?.navn ?? '';
  root.append(
    h(
      'header.hilsen',
      h('div', h('h1', name ? `Hej ${name}` : 'Hej'), h('p.sub', longDate())),
      link,
    ),
  );
  const stops = [subscribe(paint)];
  load(root, () => live, stops);
  return () => {
    live = false;
    for (const stop of stops) stop();
  };
}
