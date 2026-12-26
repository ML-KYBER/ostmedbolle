import { make } from '../../../assets/js/core/elements.js';
import { createButton, createIcon } from '../core/parts.js';
import { reducedMotion, rootElement } from '../core/page.js';
import { createPopupMenu } from '../core/popup-menu.js';
import { addDays, dayOf, daylightOn } from './sun.js';
import { createSunPath } from './sun-path.js';
import { clockText, dateText } from './sun-text.js';

const PLAY_ICON = 'M8 5.5v13l10.5-6.5z';
const PAUSE_ICON = 'M8.5 6v12M15.5 6v12';
const DOWN_ICON = 'M7 10l5 5 5-5';
const SATURDAY = 6;

const nextDate = (today, monthAndDay) => {
  const year = +today.slice(0, 4);
  const date = `${year}-${monthAndDay}`;
  return date > today ? date : `${year + 1}-${monthAndDay}`;
};

const dayChoices = () => {
  const today = dayOf(Date.now());
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const toSaturday = SATURDAY - weekday;
  return [
    { day: today, name: 'I dag' },
    { day: addDays(today, 1), name: 'I morgen' },
    ...(toSaturday > 1 ? [{ day: addDays(today, toSaturday), name: 'På lørdag' }] : []),
    { day: nextDate(today, '03-21'), name: '21. marts' },
    { day: nextDate(today, '06-21'), name: '21. juni' },
  ];
};

const dayName = day => dayChoices().find(choice => choice.day === day)?.name ?? dateText(day);

const createDayMenu = (button, onDay) => {
  const menu = make('div', 'hop solbar-dage');
  const list = make('div');
  menu.setAttribute('aria-label', 'Vælg dag');
  menu.append(
    make('p', 'hop-titel', 'Vælg dag'),
    list,
    make(
      'p',
      'fint',
      'Regnet ud fra husene i byens 3D-modeller. Træer, parasoller og skyer er ikke med.',
    ),
  );
  let shown = '';
  const popup = createPopupMenu(button, menu);
  return {
    close: popup.close,
    update(current) {
      const choices = dayChoices();
      const state = JSON.stringify([choices, current]);
      if (state === shown) return;
      shown = state;
      list.replaceChildren(
        ...choices.map(({ day, name }) => {
          const { rise, set } = daylightOn(day);
          const choice = createButton('hop-valg');
          choice.setAttribute('aria-pressed', String(day === current));
          choice.append(
            make('b', null, name),
            make('small', null, `${clockText(rise)} til ${clockText(set)}`),
          );
          choice.addEventListener('click', () => {
            popup.close();
            onDay(day);
          });
          return choice;
        }),
      );
    },
  };
};

const iconButton = (className, label, path, onClick) => {
  const button = createButton(className);
  button.setAttribute('aria-label', label);
  button.append(createIcon(path));
  button.addEventListener('click', onClick);
  return button;
};

export const createSunBar = ({ onGrab, onMove, onRelease, onDay, onNow, onPlay, onClose }) => {
  const bar = make('section', 'solbar');
  const head = make('div', 'solbar-top');
  const foot = make('div', 'solbar-bund');
  const clock = make('b', 'solbar-ur');
  const dayButton = createButton('solbar-dag');
  const dayText = make('span');
  const nowButton = createButton('solbar-nu', 'Nu');
  const playButton = iconButton('solbar-spil', 'Afspil dagen', PLAY_ICON, onPlay);
  const closeButton = createButton('solbar-luk', '×');
  const rise = make('span');
  const set = make('span');
  const answer = createButton('solbar-svar');
  const path = createSunPath({ onGrab, onMove, onRelease });

  bar.hidden = true;
  bar.setAttribute('aria-label', 'Bolle i solskin');
  dayButton.setAttribute('aria-expanded', 'false');
  dayButton.append(dayText, createIcon(DOWN_ICON));
  nowButton.setAttribute('aria-label', 'Nu, vis solen lige nu');
  nowButton.addEventListener('click', onNow);
  playButton.hidden = reducedMotion.matches;
  closeButton.setAttribute('aria-label', 'Luk Bolle i solskin');
  closeButton.addEventListener('click', onClose);
  answer.setAttribute('aria-live', 'polite');
  head.append(clock, dayButton, nowButton, playButton, closeButton);
  foot.append(rise, answer, set);
  bar.append(head, path.track, foot);
  document.body.append(bar);

  const days = createDayMenu(dayButton, onDay);
  let act = null;
  answer.addEventListener('click', () => act?.());

  new ResizeObserver(() =>
    rootElement.style.setProperty('--solbar', `${bar.offsetHeight}px`),
  ).observe(bar);

  return {
    bar,
    path,
    nowButton,
    closeDays: days.close,
    setDay(day) {
      const daylight = daylightOn(day);
      path.setDay({ date: day, ...daylight });
      dayText.textContent = dayName(day);
      rise.textContent = clockText(daylight.rise);
      set.textContent = clockText(daylight.set);
      days.update(day);
    },
    setTime(minutes) {
      const text = clockText(minutes);
      clock.textContent = text;
      path.setTime(minutes, `kl. ${text}`);
    },
    setAnswer(text, onClick) {
      act = onClick;
      answer.disabled = !onClick;
      if (answer.textContent !== text) answer.textContent = text;
    },
    setBusy(busy) {
      answer.setAttribute('aria-live', busy ? 'off' : 'polite');
    },
    setPlaying(playing) {
      playButton.setAttribute('aria-label', playing ? 'Stop' : 'Afspil dagen');
      playButton.replaceChildren(createIcon(playing ? PAUSE_ICON : PLAY_ICON));
    },
  };
};
