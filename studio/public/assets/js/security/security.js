import { h, icon } from '../core/dom.js';
import { backToMore } from '../core/list-page.js';
import { shortFailure } from '../core/api-client.js';
import { clock } from '../core/format.js';
import { logCard } from './log-view.js';
import { ROWS, loadChecks } from './security-checks.js';
import { openRotationSheet } from './rotation-sheet.js';
import { proofCard } from './security-proof.js';
import { printBlock } from '../keys/print.js';
import { stepUp } from '../keys/step-up.js';
import { subscribe } from '../core/state.js';

function mark(ok) {
  if (ok === true) return h('span.ok', { role: 'img', 'aria-label': 'Grøn' }, icon('tjek', 's'));
  if (ok === false) return h('span.ok.roed', { role: 'img', 'aria-label': 'Rød' }, '!');
  return h('span.ok.graa', { role: 'img', 'aria-label': 'Grå' }, '?');
}

const TONES = new Map([
  [true, ''],
  [false, 'roed'],
  [null, 'graa'],
]);

function passedOf(result) {
  if (result.ok === result.total) return true;
  return result.rows.some(row => row.ok === false) ? false : null;
}

function bannerOf(result) {
  if (!result) {
    return { passed: null, tone: 'graa', title: 'Tjekker sikkerheden', sub: 'Et øjeblik' };
  }
  const passed = passedOf(result);
  return {
    passed,
    tone: TONES.get(passed),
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
    const { passed, tone, title, sub } = bannerOf(result);
    banner.className = `stor-status${tone ? ` ${tone}` : ''}`;
    banner.replaceChildren(mark(passed), h('div', h('b', title), h('span', sub)));
  }

  const rowButton = (label, onclick) =>
    h('button.btn.lille.papir', { type: 'button', onclick }, icon('face'), label);

  async function changeKey() {
    if (await openRotationSheet()) refresh();
  }

  function rowItem(row, checked) {
    return h(
      'li.tjek',
      checked ? mark(row.ok) : h('span.ok.graa', { 'aria-hidden': 'true' }, '…'),
      h(
        'div',
        h('b', row.label),
        h('p.algo', row.algo),
        h('p.stat', checked ? row.stat : 'Tjekker nu'),
        row.print ? [h('p.stat', 'Holdets fingeraftryk'), printBlock(row.print)] : null,
        row.unlock ? rowButton('Lås op', () => stepUp('laas-op')) : null,
        row.rotate ? rowButton('Skift nøglen', changeKey) : null,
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
      message.textContent = shortFailure(error, 'Tjekkene kunne ikke hentes. Prøv igen.');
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
    backToMore(),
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
