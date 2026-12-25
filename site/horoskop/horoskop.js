import { steder } from '../kort/js/places/place-data.js';
import { readStored, writeStored } from '../kort/js/core/helpers.js';
import { setupConsent } from '../assets/js/privacy/consent.js';
import { setupSiteMenu } from '../assets/js/page/site-menu.js?v=2';
import { SIGNS, TYPE_TO_SIGN } from './horoskop-data.js';
import { copenhagenDay, dayLabel, horoscope, shareText, signById } from './horoskop-logic.js';
import { bunBadge } from './horoskop-bun.js';

setupConsent();
setupSiteMenu();

const SIGN_KEY = 'bmo-horoskop-tegn';
const QUIZ_KEY = 'bmo-bolletype';
const SHARE_URL = 'https://ostmedbolle.dk/horoskop/';
const PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const picker = document.getElementById('tegn');
const card = document.getElementById('horo');
const message = document.getElementById('besked');
const shareButton = document.getElementById('del');
const allButton = document.getElementById('alle-knap');
const allSection = document.getElementById('alle');
const allList = document.getElementById('alle-liste');

const day = copenhagenDay();
const buttons = new Map();
let current = null;
let messageTimer = 0;

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

const tied = text => text.replace(/ (\S+)$/, '\u00a0$1');

const readSaved = () => {
  const stored = readStored(SIGN_KEY);
  if (stored) return stored;
  try {
    return localStorage.getItem(SIGN_KEY);
  } catch {
    return null;
  }
};

const startSign = () => {
  const saved = readSaved();
  if (saved && signById(saved)) return saved;
  const quiz = readStored(QUIZ_KEY);
  return TYPE_TO_SIGN[quiz?.type] ?? SIGNS[0].id;
};

const die = number => {
  const face = element('span', 'terning');
  face.setAttribute('role', 'img');
  face.setAttribute('aria-label', `Terning: ${number}`);
  for (let i = 0; i < 9; i++) face.append(element('i', PIPS[number].includes(i) ? 'pip' : ''));
  return face;
};

const fact = (label, ...content) => {
  const row = element('li', 'fakta');
  row.append(element('small', null, label), ...content);
  return row;
};

const render = signId => {
  const sign = signById(signId);
  const reading = horoscope(signId, day, steder);
  const head = element('div', 'horo-top');
  const badge = element('span', 'horo-bun');
  badge.append(bunBadge(signId));
  const title = element('div');
  title.append(
    element('p', 'horo-dag', dayLabel(day)),
    element('h2', 'horo-navn', sign.name),
    element('p', 'horo-motto', tied(sign.motto)),
  );
  head.append(badge, title);
  const placeLine = element('p', 'horo-linje');
  if (reading.place) {
    const place = element('a', 'horo-sted', reading.place.navn);
    place.href = `/kort/#${reading.place.slug}`;
    placeLine.append(
      `${reading.intro} `,
      place,
      `,\u00a0${reading.place.by.replace(/ /g, '\u00a0')}.`,
    );
  }
  const facts = element('ul', 'fakta-liste');
  facts.append(
    fact('Pris', element('span', null, tied(reading.price))),
    fact('Ost', element('span', null, tied(reading.cheese))),
    fact('Heldig bydel', element('b', null, reading.district)),
    fact('Heldigt tal', die(reading.number)),
  );
  card.replaceChildren(head, element('p', 'horo-humoer', tied(reading.mood)), placeLine, facts);
  card.dataset.tegn = signId;
  current = reading;
};

const choose = (signId, focus) => {
  writeStored(SIGN_KEY, signId);
  for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === signId));
  render(signId);
  message.textContent = '';
  if (focus) buttons.get(signId).scrollIntoView({ block: 'nearest', inline: 'center' });
};

for (const sign of SIGNS) {
  const button = element('button', 'tegn-knap');
  button.type = 'button';
  button.dataset.tegn = sign.id;
  button.setAttribute('aria-pressed', 'false');
  button.append(bunBadge(sign.id), element('span', 'tegn-navn', sign.name));
  button.addEventListener('click', () => choose(sign.id, true));
  buttons.set(sign.id, button);
  picker.append(button);
}

const dots = element('div', 'tegn-prikker');
dots.setAttribute('aria-hidden', 'true');
picker.after(dots);

const showPage = () => {
  const max = picker.scrollWidth - picker.clientWidth;
  const page = max > 0 ? Math.round((picker.scrollLeft / max) * (dots.children.length - 1)) : 0;
  [...dots.children].forEach((dot, index) => dot.classList.toggle('aktiv', index === page));
};

const countPages = () => {
  const pages =
    picker.scrollWidth - picker.clientWidth > 1
      ? Math.ceil(picker.scrollWidth / picker.clientWidth)
      : 0;
  if (dots.children.length !== pages)
    dots.replaceChildren(...Array.from({ length: pages }, () => element('i')));
  showPage();
};

picker.addEventListener('scroll', showPage, { passive: true });
new ResizeObserver(countPages).observe(picker);

const buildAll = () => {
  allList.replaceChildren();
  for (const sign of SIGNS) {
    const reading = horoscope(sign.id, day, steder);
    const item = element('li');
    const button = element('button', 'alle-kort');
    button.type = 'button';
    button.dataset.tegn = sign.id;
    const badge = element('span', 'alle-bun');
    badge.append(bunBadge(sign.id));
    const body = element('span', 'alle-tekst');
    body.append(
      element('b', null, sign.name),
      element('span', null, reading.place.navn),
      element('span', null, `Under ${reading.limit} kr.`),
      element('span', null, `Tal ${reading.number}`),
    );
    button.append(badge, body);
    button.addEventListener('click', () => {
      choose(sign.id, true);
      toggleAll(false);
      card.scrollIntoView({
        block: 'start',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    });
    item.append(button);
    allList.append(item);
  }
};

function toggleAll(open) {
  allSection.hidden = !open;
  allButton.setAttribute('aria-expanded', String(open));
  allButton.textContent = open ? 'Skjul alle tegn' : 'Alle tegn';
  if (open) buildAll();
}

allButton.addEventListener('click', () => toggleAll(allSection.hidden));

shareButton.addEventListener('click', async () => {
  const text = shareText(current, SHARE_URL);
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Bollehoroskopet', text, url: SHARE_URL });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    message.textContent = 'Kopieret. Send det videre.';
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => (message.textContent = ''), 2500);
  } catch {
    message.textContent = 'Kunne ikke kopiere. Prøv igen.';
  }
});

const start = startSign();
choose(start, false);
const chosen = buttons.get(start);
picker.scrollLeft = chosen.offsetLeft - (picker.clientWidth - chosen.offsetWidth) / 2;
