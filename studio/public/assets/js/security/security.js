import { h, icon } from '../core/dom.js';
import { ApiError } from '../core/api-client.js';
import { clock } from '../core/format.js';
import { logCard } from './log-view.js';
import { ROWS, loadChecks } from './security-checks.js';
import { proofCard } from './security-proof.js';
import { stepUp } from '../keys/step-up.js';
import { subscribe } from '../core/state.js';

function mark(ok) {
  if (ok === true) return h('span.ok', { role: 'img', 'aria-label': 'Grøn' }, icon('tjek', 's'));
  if (ok === false) return h('span.ok.roed', { role: 'img', 'aria-label': 'Rød' }, '!');
  return h('span.ok.graa', { role: 'img', 'aria-label': 'Grå' }, '?');
}

const PRINT = /^(.*?)((?:[0-9a-f]{4} ){3}[0-9a-f]{4})$/;

function statNodes(text) {
  const found = PRINT.exec(text);
  return found ? [found[1], h('span.aftryk', found[2])] : text;
}

function failureText(error) {
  if (error instanceof ApiError && error.code === 'net')
    return 'Der er ingen forbindelse. Prøv igen.';
  if (error instanceof ApiError && error.status === 429) return 'Prøv igen om lidt.';
  return 'Tjekkene kunne ikke hentes. Prøv igen.';
}

function bannerOf(result) {
  if (!result) return { tone: 'graa', title: 'Tjekker sikkerheden', sub: 'Et øjeblik' };
  const tone =
    result.ok === result.total ? '' : result.rows.some(row => row.ok === false) ? 'roed' : 'graa';
  return {
    tone,
    title: `${result.ok} af ${result.total} tjek er grønne`,
    sub: `Tjekket lige nu, ${clock(result.time)}`,
  };
}

export function mount(root, params) {
  let alive = true;
  let stamp = 0;
  const banner = h('div.stor-status.graa', { role: 'status' });
  const rows = h('ul.tjekliste');
  const message = h('p.besked', { role: 'alert', hidden: true });
  const retry = h(
    'button.btn.lille.papir',
    { type: 'button', hidden: true, onclick: () => refresh() },
    'Prøv igen',
  );
  const proof = proofCard(params?.query);
  const log = logCard();

  function paintBanner(result) {
    const { tone, title, sub } = bannerOf(result);
    banner.className = `stor-status${tone ? ` ${tone}` : ''}`;
    const circle = result
      ? mark(result.ok === result.total ? true : tone === 'roed' ? false : null)
      : mark(null);
    banner.replaceChildren(circle, h('div', h('b', title), h('span', sub)));
  }

  function rowItem(row, checked) {
    const unlock = row.unlock
      ? h(
          'button.btn.lille.papir',
          {
            type: 'button',
            onclick: async () => {
              await stepUp();
            },
          },
          icon('face'),
          'Lås op',
        )
      : null;
    return h(
      'li.tjek',
      checked ? mark(row.ok) : h('span.ok.graa', { 'aria-hidden': 'true' }, '…'),
      h(
        'div',
        h('b', row.label),
        h('p.algo', row.algo),
        h('p.stat', checked ? statNodes(row.stat) : 'Tjekker nu'),
        unlock,
      ),
    );
  }

  function paintRows(result) {
    const list = result ? result.rows : ROWS;
    rows.replaceChildren(...list.map(row => rowItem(row, result !== null)));
  }

  async function refresh() {
    const mine = ++stamp;
    message.hidden = true;
    retry.hidden = true;
    try {
      const result = await loadChecks();
      if (!alive || mine !== stamp) return;
      paintBanner(result);
      paintRows(result);
      proof.load(result.file);
    } catch (error) {
      if (!alive || mine !== stamp) return;
      message.textContent = failureText(error);
      message.hidden = false;
      retry.hidden = false;
    }
  }

  const stop = subscribe((current, patch) => {
    if (patch && 'locked' in patch && alive) refresh();
  });

  paintBanner(null);
  paintRows(null);
  root.append(
    h('header.top.kun', h('a.rund', { href: '#mere', 'aria-label': 'Tilbage' }, icon('tilbage'))),
    h('h1', 'Sikkerhed'),
    banner,
    message,
    retry,
    h(
      'div.sikker-to',
      h('div.stak', h('div.kort', h('div.kort-hoved', h('h2', 'Lag for lag')), rows), proof.card),
      log.card,
    ),
  );
  refresh();

  return () => {
    alive = false;
    stop();
    log.stop();
  };
}
