import { h, icon } from '../core/dom.js';
import { number, price } from '../core/format.js';
import { confirmSheet, notify } from '../core/shell.js';
import { state } from '../core/state.js';
import { bunRating } from '../review/bun-rating.js';
import { bmoScore, kitScore } from '../review/score-rule.js';
import { lockMessage, openNote, sealNote } from '../keys/e2e-keys.js';
import { stepUp } from '../keys/sign-in.js';
import { commit, failureText } from './place-data.js';
import {
  comma,
  enqueue,
  field,
  paintAll,
  readDate,
  readLink,
  readNumber,
  readText,
  saveVisit,
  tomorrow,
} from './editor-fields.js';

const GRADES = [
  ['bolle', 'Bollen'],
  ['ost', 'Osten'],
  ['smor', 'Smørret'],
  ['kaffe', 'Kaffen'],
  ['sodt', 'Det søde'],
];

const one = value => number(value, 1);

const LONG_DATE = new Intl.DateTimeFormat('da-DK', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const longDate = iso => {
  const [year, month, day] = iso.split('-').map(Number);
  return LONG_DATE.format(new Date(year, month - 1, day));
};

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
    max: tomorrow(),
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
      const reply = await commit('skjul', body, text, () => ctx.reload());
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
      text: `Anmeldelsen fra ${longDate(visit.dato)} ligger i papirkurven i 30 dage. Det kræver Face ID.`,
      action: {
        label: 'Slet',
        run: async () => {
          await ctx.queue;
          const body = { type: 'besoeg', id: visit.id, rev: visit.rev };
          await commit('slet', body, 'Anmeldelsen ligger i papirkurven', () => ctx.reload());
        },
      },
    });
    if (sure && ctx.alive) await ctx.reload();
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
    name.textContent = longDate(visit.dato);
    sub.textContent =
      [visit.ostetype, visit.pris === null ? null : price(visit.pris)].filter(Boolean).join(', ') ||
      'Ingen detaljer';
    tag.hidden = !visit.skjult;
    pill.textContent = visit.bmo === null || visit.bmo === undefined ? '' : one(visit.bmo);
  });
  if (ctx.open === visit.id) set(true);
  return h('li', toggle, panel);
}

export function visitsCard(ctx) {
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
