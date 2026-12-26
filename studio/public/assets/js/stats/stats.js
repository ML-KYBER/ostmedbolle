import { h, icon } from '../core/dom.js';
import { shortFailure } from '../core/api-client.js';
import { lockMessage } from '../keys/e2e-keys.js';
import { stepUp } from '../keys/step-up.js';
import { state, subscribe } from '../core/state.js';
import { daysBetween, shiftDay, sumDays } from './stats-counts.js';
import { loadStats, replaceKey } from './stats-data.js';
import { daysCard, hoursCard, nowCard, sourcesCard } from './stats-cards.js';
import { moreCard } from './stats-more.js';

const PERIODS = [7, 30, 90];

function periodPicker(period, choose) {
  return h(
    'div.vaelger',
    { role: 'group', 'aria-label': 'Periode' },
    PERIODS.map(days =>
      h(
        'button',
        { type: 'button', 'aria-pressed': String(days === period), onclick: () => choose(days) },
        `${days} dage`,
      ),
    ),
  );
}

function lockedCard() {
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Tallene er låst'), h('span.tag.jam', icon('laas', 's'), 'Låst')),
    h('p.sub', lockMessage() || 'Lås op med Face ID for at se tallene.'),
    h(
      'div.knapper',
      h(
        'button.btn.lille.ost',
        { type: 'button', onclick: () => stepUp() },
        icon('face'),
        'Lås op',
      ),
    ),
  );
}

function mismatchCard(reload) {
  const message = h('p.besked', { role: 'alert', hidden: true });
  return h(
    'div.kort.advarsel',
    h('div.kort-hoved', h('h2', 'Nøglen passer ikke')),
    h(
      'p',
      'Serveren krypterer tallene til en anden nøgle end holdets. Det bør ikke ske. Sig det til de andre, før du skifter den.',
    ),
    h(
      'div.knapper',
      h(
        'button.btn.lille.ost',
        {
          type: 'button',
          onclick: async () => {
            message.hidden = true;
            try {
              await replaceKey();
              reload();
            } catch {
              message.textContent = 'Nøglen blev ikke skiftet. Prøv igen.';
              message.hidden = false;
            }
          },
        },
        icon('face'),
        'Brug holdets nøgle',
      ),
    ),
    message,
  );
}

export function mount(root) {
  let alive = true;
  let model = null;
  let period = 30;
  let stamp = 0;
  let nowNode = null;
  const body = h(
    'div.stak.statistik',
    { 'aria-busy': 'true' },
    h('p.sub', 'Henter og åbner tallene…'),
  );

  function paint() {
    if (!model) return;
    if (model.locked) return body.replaceChildren(lockedCard());
    if (model.mismatch) return body.replaceChildren(mismatchCard(load));
    const list = daysBetween(model, shiftDay(model.today, -(period - 1)), model.today);
    const counts = sumDays(list);
    nowNode = nowCard(model);
    body.replaceChildren(
      nowNode,
      periodPicker(period, days => {
        period = days;
        paint();
        body.querySelector(`.vaelger [aria-pressed="true"]`)?.focus();
      }),
      h('div.to', daysCard(model, period), sourcesCard(counts)),
      hoursCard(model, list),
      moreCard(model, list, counts, period),
    );
  }

  async function load() {
    const mine = ++stamp;
    body.setAttribute('aria-busy', 'true');
    try {
      const next = await loadStats({ days: 100 });
      if (!alive || mine !== stamp) return;
      model = next;
      paint();
    } catch (error) {
      if (!alive || mine !== stamp) return;
      body.replaceChildren(
        h(
          'p.besked',
          { role: 'alert' },
          shortFailure(error, 'Tallene kunne ikke hentes. Prøv igen.'),
        ),
        h('button.btn.lille.papir', { type: 'button', onclick: load }, 'Prøv igen'),
      );
    } finally {
      if (alive && mine === stamp) body.removeAttribute('aria-busy');
    }
  }

  const stop = subscribe((current, patch) => {
    if (patch && 'locked' in patch && alive && !state.locked && model?.locked) load();
  });
  async function tick() {
    if (document.visibilityState !== 'visible' || !model?.ready || !nowNode) return;
    try {
      const fresh = await loadStats({ days: 8, scope: 'i-dag' });
      if (!alive || !fresh.ready || !model?.ready) return;
      if (fresh.today !== model.today) return load();
      Object.assign(model, { now: fresh.now, hour: fresh.hour, minutes: fresh.minutes });
      model.days.set(fresh.today, fresh.days.get(fresh.today));
      const next = nowCard(model);
      nowNode.replaceWith(next);
      nowNode = next;
    } catch {
      nowNode?.querySelector('.tag')?.replaceChildren('Ikke opdateret');
    }
  }
  const timer = setInterval(tick, 60000);

  root.append(
    h('h1', 'Statistik'),
    h('p.sub', 'Tal uden cookies og uden script. Kun holdet kan læse dem.'),
    body,
  );
  load();

  return () => {
    alive = false;
    stop();
    clearInterval(timer);
  };
}
