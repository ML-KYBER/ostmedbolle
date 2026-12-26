import {
  copenhagenNow,
  openingStatus,
  openingStatusText,
} from '../../../assets/js/places/opening-hours.js';
import { WEEKDAYS } from '../../../assets/js/core/day.js';
import { capitalise } from '../../../assets/js/core/text.js';
import { make } from '../../../assets/js/core/elements.js';

const formatClock = minutes => {
  const hour = minutes && minutes % 1440 === 0 ? 24 : Math.floor(minutes / 60) % 24;
  return `${hour}.${String(minutes % 60).padStart(2, '0')}`;
};

/** The line about today, and the whole week when it is opened. */
export const openingHoursDetails = place => {
  const status = openingStatus(place);
  if (!status) return make('p', 'aab', 'Åbningstider ukendt');
  const details = make('details', 'aab');
  details.append(make('summary', status.open ? 'ja' : 'nej', openingStatusText(status)));
  const list = make('ul');
  const today = copenhagenNow().day;
  place.t.forEach((intervals, day) => {
    const item = make(
      'li',
      [day === today && 'idag', !intervals.length && 'fri'].filter(Boolean).join(' ') || null,
    );
    item.append(
      make('span', null, capitalise(WEEKDAYS[day])),
      make(
        'span',
        null,
        intervals.length
          ? intervals
              .map(([opens, closes]) => `${formatClock(opens)}\u2013${formatClock(closes)}`)
              .join(', ')
          : 'Lukket',
      ),
    );
    list.append(item);
  });
  const panel = make('div', 'tider');
  panel.append(list, make('small', null, 'Fra OpenStreetMap. Helligdage kan\u00a0afvige.'));
  details.append(panel);
  const dismiss = e => {
    if (e.type === 'keydown') {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
    } else if (details.contains(e.target)) return;
    details.open = false;
  };
  details.addEventListener('toggle', () => {
    if (details.open) {
      document.addEventListener('pointerdown', dismiss, true);
      document.addEventListener('keydown', dismiss, true);
    } else {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', dismiss, true);
    }
  });
  return details;
};
