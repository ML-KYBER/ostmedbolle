import { FACTS } from '../game/facts.js';
import { BOOK } from '../game/lines.js';
import { sea } from '../game/state.js';
import { openCard } from './card.js';
import { button, drawing, el } from './dom.js';

const IDS = Object.keys(FACTS);
const SPREAD = 2;

const entry = (id, latest) => {
  const fact = FACTS[id];
  const seen = sea().animals.includes(id);
  const stamp =
    seen && id === latest
      ? el(
          'p',
          { class: 'bog-stempel', role: 'status', 'aria-label': BOOK.new(fact.name) },
          BOOK.seen,
        )
      : null;
  return el(
    'article',
    { class: `dyr${seen ? '' : ' er-ukendt'}`, 'data-dyr': id },
    drawing('ting', `dyr-${id}`, 'dyr-billede'),
    el('h3', {}, seen ? fact.name : BOOK.unseen),
    seen && fact.latin ? el('p', { class: 'dyr-latin', lang: 'la' }, fact.latin) : null,
    seen ? el('p', { class: 'dyr-stoerrelse' }, fact.size) : null,
    el('p', {}, seen ? fact.line : fact.hint),
    stamp,
  );
};

export function openBook({ latest = null } = {}) {
  const wide = matchMedia('(min-width: 46rem) and (min-height: 30rem)');
  let page = Math.max(0, Math.floor(IDS.indexOf(latest) / SPREAD));
  let turn = null;
  const refit = () => turn?.();

  return openCard({
    title: BOOK.title,
    className: 'blad-bog',
    onClose: () => wide.removeEventListener('change', refit),
    build: body => {
      const count = sea().animals.length;
      const counted = el(
        'p',
        { class: 'bog-taeller' },
        count === IDS.length ? BOOK.full : BOOK.count(count, IDS.length),
      );
      const pages = el('div', { class: 'bog-sider' });
      const back = button(BOOK.back, () => flip(-1), 'bog-tilbage');
      const next = button(BOOK.next, () => flip(1), 'bog-frem');
      const bar = el('div', { class: 'raekke bog-blade' }, back, next);
      const last = Math.ceil(IDS.length / SPREAD) - 1;

      const show = () => {
        const list = wide.matches ? IDS.slice(page * SPREAD, page * SPREAD + SPREAD) : IDS;
        pages.replaceChildren(...list.map(id => entry(id, latest)));
        bar.hidden = !wide.matches;
        back.setAttribute('aria-disabled', String(page === 0));
        next.setAttribute('aria-disabled', String(page === last));
      };

      const flip = way => {
        const to = Math.min(last, Math.max(0, page + way));
        if (to === page) return;
        page = to;
        show();
      };

      body.append(counted, pages, bar);
      body.addEventListener('keydown', event => {
        if (!wide.matches || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        flip(event.key === 'ArrowLeft' ? -1 : 1);
      });
      turn = show;
      wide.addEventListener('change', refit);
      show();
      if (latest && !wide.matches)
        requestAnimationFrame(() =>
          pages.querySelector(`[data-dyr="${latest}"]`)?.scrollIntoView({ block: 'center' }),
        );
    },
  });
}
