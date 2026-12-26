import { cheeseBank } from '../../assets/js/cheese/bank.js';
import { cheeses } from '../../assets/js/cheese/words.js';
import { GOODS } from '../game/economy.js';
import { SHOP } from '../game/lines.js';
import { buyGood, nextGood, owns, sea, wearGood } from '../game/state.js';
import { openCard } from './card.js';
import { button, calm, drawing, el } from './dom.js';
import { createPreview } from './shop-preview.js';

const COUNT_MS = 600;

const flight = (from, to) => {
  if (calm() || !from || !to) return;
  const start = from.getBoundingClientRect();
  const end = to.getBoundingClientRect();
  const ghost = from.cloneNode(true);
  ghost.classList.add('butik-flyver');
  Object.assign(ghost.style, {
    left: `${start.left}px`,
    top: `${start.top}px`,
    width: `${start.width}px`,
    height: `${start.height}px`,
  });
  from.closest('dialog').append(ghost);
  const x = end.left + end.width / 2 - start.left - start.width / 2;
  const y = end.top + end.height / 2 - start.top - start.height / 2;
  ghost.animate(
    [
      { transform: 'translate(0, 0) scale(1)' },
      { transform: `translate(${x / 2}px, ${y / 2 - 80}px) scale(1.25) rotate(-8deg)` },
      { transform: `translate(${x}px, ${y}px) scale(0.6)`, opacity: 0.2 },
    ],
    { duration: 620, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' },
  ).onfinish = () => ghost.remove();
};

export function openShop({ stall = false, sound } = {}) {
  let frame = 0;
  return openCard({
    title: stall ? SHOP.stall : SHOP.title,
    className: 'blad-butik',
    onClose: () => cancelAnimationFrame(frame),
    build: body => {
      let shownBank = cheeseBank();
      const bank = el('p', { class: 'butik-bank' }, SHOP.bank(shownBank));
      const said = el('p', { class: 'kun-oplaeser', role: 'status' });
      const preview = createPreview();
      const shelves = el('div', { class: 'butik-hylder' });
      const top = el('div', { class: 'butik-top' }, preview.node, bank);

      const countTo = target => {
        cancelAnimationFrame(frame);
        const from = shownBank;
        const start = performance.now();
        shownBank = target;
        if (calm()) {
          bank.textContent = SHOP.bank(target);
          return;
        }
        const step = now => {
          const part = Math.min(1, (now - start) / COUNT_MS);
          bank.textContent = SHOP.bank(Math.round(from + (target - from) * part));
          if (part < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
      };

      const act = (good, control) => {
        const card = control.closest('.vare');
        const picture = card.querySelector('.tegning');
        if (!owns(good.id)) {
          if (!buyGood(good.id)) return;
          flight(picture, preview.node);
          sound?.play?.('koeb');
        } else {
          if (!wearGood(good.id)) return;
          sound?.play?.('sejl');
        }
        const [name] = SHOP.goods[good.id];
        said.textContent = `${name}. ${SHOP.bank(cheeseBank())}`;
        preview.draw();
        countTo(cheeseBank());
        render(good.id);
      };

      const control = good => {
        if (!owns(good.id)) {
          const missing = good.price - cheeseBank();
          if (missing > 0) return el('p', { class: 'vare-mangler' }, SHOP.missing(missing));
          const buy = button(SHOP.buy(good.price), () => act(good, buy), 'kn-ost');
          return buy;
        }
        if (!good.wears)
          return el('p', { class: 'vare-din' }, good.group === 'havn' ? SHOP.stands : SHOP.mine);
        const worn = sea().wear[good.kind] === good.wears;
        const wear = button(worn ? SHOP.off : SHOP.wear, () => act(good, wear));
        return el(
          'div',
          { class: 'vare-paa' },
          el('p', { class: 'vare-din' }, worn ? SHOP.on : SHOP.mine),
          wear,
        );
      };

      const item = (good, tag = 'li', extra = '') => {
        const [name, line] = SHOP.goods[good.id];
        return el(
          tag,
          { class: `vare ${extra}${owns(good.id) ? ' er-min' : ''}`, 'data-vare': good.id },
          drawing('ting', `vare-${good.id}`, 'vare-billede'),
          el(
            'div',
            { class: 'vare-tekst' },
            el('h4', {}, name),
            el('p', {}, line),
            owns(good.id) || good.price <= cheeseBank()
              ? null
              : el('p', { class: 'vare-pris' }, cheeses(good.price)),
          ),
          control(good),
        );
      };

      const render = keep => {
        const next = nextGood();
        const featured = next
          ? el(
              'section',
              { class: 'butik-naeste' },
              el(
                'h3',
                {},
                cheeseBank() >= next.price
                  ? SHOP.enough(SHOP.goods[next.id][0])
                  : SHOP.next(SHOP.goods[next.id][0], next.price - cheeseBank()),
              ),
              item(next, 'div', 'er-naeste '),
            )
          : el('p', { class: 'stor' }, SHOP.all);
        const shelf = (group, title) =>
          el(
            'section',
            { class: 'butik-hylde' },
            el('h3', {}, title),
            el(
              'ul',
              {},
              ...GOODS.filter(good => good.group === group && good.id !== next?.id).map(good =>
                item(good),
              ),
            ),
          );
        shelves.replaceChildren(
          featured,
          shelf('baad', SHOP.boat),
          shelf('havn', SHOP.harbour),
          el('p', { class: 'butik-hvor' }, SHOP.where),
        );
        if (keep) {
          const target = shelves.querySelector(`[data-vare="${keep}"] button`);
          if (target) target.focus({ preventScroll: true });
          else
            shelves
              .closest('.blad-ark')
              ?.querySelector('.blad-titel')
              .focus({ preventScroll: true });
        }
      };

      render();
      body.append(top, shelves, said);
    },
  });
}
