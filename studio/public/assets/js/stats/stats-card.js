import { h } from '../core/dom.js';
import { number } from '../core/format.js';
import { state } from '../core/state.js';
import { change } from './stats-charts.js';
import { loadStats, shiftDay, total, weekdayOf } from './stats-data.js';

const WEEKDAYS = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];
const FRESH_MS = 30000;

export function statsCard() {
  const recent = h('b', '0');
  const today = h('b', '0');
  const note = h('p.sub');
  const card = h(
    'div.kort.statistik-hjem',
    { hidden: true },
    h('div.kort-hoved', h('h2', 'Statistik'), h('a.link', { href: '#statistik' }, 'Se alle')),
    h(
      'div.stor-tal',
      h('p', recent, h('span', 'sidevisninger de sidste 5 minutter')),
      h('p', today, h('span', 'besøg i dag')),
    ),
    note,
  );
  let busy = false;
  let loaded = 0;

  async function refresh() {
    if (state.locked) {
      card.hidden = true;
      return;
    }
    if (busy || Date.now() - loaded < FRESH_MS) return;
    busy = true;
    try {
      const model = await loadStats({ days: 8, scope: 'i-dag' });
      if (!model.ready) {
        card.hidden = true;
        return;
      }
      const cut = model.now - 300;
      const views = model.minutes.filter(([time]) => time > cut).reduce((sum, [, n]) => sum + n, 0);
      const visits = total(model.days.get(model.today)?.taeller, 'besoeg');
      const lastWeek = model.days.get(shiftDay(model.today, -7));
      const weekday = WEEKDAYS[weekdayOf(model.today)];
      recent.textContent = number(views);
      today.textContent = number(visits);
      if (lastWeek) {
        const before = lastWeek.timer.besoeg
          .slice(0, model.hour + 1)
          .reduce((sum, n) => sum + n, 0);
        note.textContent = [
          `Sidste ${weekday} til samme tid: ${number(before)}`,
          change(visits, before),
        ]
          .filter(Boolean)
          .join(', ');
      } else {
        note.textContent = 'Tal uden cookies. Kun holdet kan læse dem.';
      }
      loaded = Date.now();
      card.hidden = false;
    } catch {
      card.hidden = true;
    } finally {
      busy = false;
    }
  }

  return { card, refresh };
}
