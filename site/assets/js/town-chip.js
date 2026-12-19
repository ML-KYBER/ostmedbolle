import { walkTo, currentStop } from './gade.js';
import { storage } from './utils.js';
import { giveFocus } from './quiet-focus.js';
import { fadeWhenScrolls } from './scroll-fade.js';
import { setupCheeseChip } from './cheese-chip.js';

const SVG = 'http://www.w3.org/2000/svg';
const FEST = 'bmo-by-fest';

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const icon = (viewBox, paths, className) => {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('class', className);
  for (const attrs of paths) {
    const part = document.createElementNS(SVG, attrs.tag);
    for (const [name, value] of Object.entries(attrs))
      if (name !== 'tag') part.setAttribute(name, value);
    svg.append(part);
  }
  return svg;
};

const pin = () =>
  icon(
    '0 0 24 24',
    [
      { tag: 'path', d: 'M12 21.5s-6.5-5.9-6.5-11a6.5 6.5 0 0 1 13 0c0 5.1-6.5 11-6.5 11z' },
      { tag: 'circle', cx: 12, cy: 10.5, r: 2.2 },
    ],
    'by-pin',
  );

const sliceIcon = sprite => {
  const svg = icon('0 0 48 48', [], 'by-skive');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `${sprite}#ostskive`);
  svg.append(use);
  return svg;
};

const readFest = () => {
  try {
    const value = JSON.parse(storage.get(FEST));
    return value && typeof value === 'object' ? value : {};
  } catch (error) {
    return {};
  }
};

export function setupChip({ section, particles, cheese, calm, sprite }) {
  const list = section.querySelector('.univers-kort');
  const stops = [...list.querySelectorAll('.uk')];
  const buildings = [...list.children].filter(
    li => !li.matches('.park, .skygge, .skyggeborg, .afgrund'),
  );
  const nameOf = stop => stop.querySelector('b')?.textContent.trim() || stop.textContent.trim();
  const stopVisited = stop =>
    stop.classList.contains('besoegt') ||
    (!stop.parentElement.classList.contains('borg') &&
      stop.parentElement.classList.contains('besoegt'));
  const buildingVisited = li =>
    li.classList.contains('besoegt') || Boolean(li.querySelector('.uk.besoegt'));

  const wrap = make('div', 'by-chip-vaerk');
  const chip = make('button', 'by-chip');
  chip.type = 'button';
  chip.setAttribute('aria-expanded', 'false');
  const places = make('span', 'by-steder');
  const placeCount = make('span', 'by-n');
  places.append(placeCount);
  const slices = make('span', 'by-ost');
  const sliceCount = make('b', 'by-tal', '0');
  slices.append(sliceIcon(sprite), sliceCount);
  chip.append(pin(), places, slices);
  const line = make('p', 'by-fest');
  line.setAttribute('role', 'status');
  const card = make('div', 'by-kort');
  card.id = 'by-kort';
  card.hidden = true;
  card.setAttribute('role', 'group');
  card.setAttribute('aria-labelledby', 'by-kort-h');
  chip.setAttribute('aria-controls', card.id);
  const heading = make('h3', 'by-kort-h', 'Byens steder');
  heading.id = 'by-kort-h';
  const items = make('ul', 'by-liste');
  const entries = stops.map((stop, index) => {
    if (stop.classList.contains('park-ven')) return null;
    const li = make('li', stop.classList.contains('sal') ? 'by-sal' : '');
    const button = make('button', 'by-sted');
    button.type = 'button';
    button.dataset.stop = String(index);
    const name = make('span', 'by-navn', nameOf(stop));
    const stamp = make('i', 'by-stempel');
    const said = make('span', 'by-skjult', ' besøgt');
    button.append(name, stamp, said);
    li.append(button);
    items.append(li);
    return { stop, li, button, stamp, said };
  });
  const tally = make('p', 'by-ialt');
  const stash = make('p', 'by-bank');
  stash.hidden = true;
  card.append(heading, items, tally, stash);
  const updateFade = fadeWhenScrolls(card);
  const bank = setupCheeseChip({
    chip,
    item: slices,
    number: sliceCount,
    sprite,
    calm,
    changed: () => refresh(),
  });
  wrap.append(chip, line, card);
  section.append(wrap);

  const word = (count, total) => `${count} af ${total} besøgt`;
  let shownVisited = -1;
  let cheeseNow = [0, 0];

  const refresh = () => {
    const seen = buildings.filter(buildingVisited).length;
    const [count, total] = cheeseNow;
    if (seen !== shownVisited) {
      shownVisited = seen;
      placeCount.textContent = `${seen}/${buildings.length}`;
    }
    const owned = bank.shown();
    chip.setAttribute(
      'aria-label',
      `Byens steder: ${word(seen, buildings.length)}, ${owned === count ? `${count} af ${total} oste` : `${owned} oste`}`,
    );
    tally.textContent = `Ost samlet: ${count} af ${total}`;
    stash.textContent = `Din ost: ${owned}.`;
    stash.hidden = owned === count;
    entries.filter(Boolean).forEach(entry => {
      const done = stopVisited(entry.stop);
      entry.li.classList.toggle('besoegt', done);
      entry.said.hidden = !done;
    });
    celebrate();
  };

  const queue = [];
  let talking = false;
  const say = text => {
    queue.push(text);
    if (!talking) next();
  };
  const next = () => {
    const text = queue.shift();
    if (!text) {
      talking = false;
      return;
    }
    talking = true;
    line.textContent = text;
    line.classList.add('vist');
    setTimeout(() => {
      line.classList.remove('vist');
      setTimeout(() => {
        line.textContent = '';
        next();
      }, 300);
    }, 2200);
    if (!calm.matches) {
      const crest = document.querySelector('main > .logo')?.getBoundingClientRect();
      const at = crest || chip.getBoundingClientRect();
      particles.burst(at.left + at.width / 2, at.top + at.height * 0.7);
    }
  };
  let waiting = 0;
  const cardOpen = () =>
    document.querySelector(
      'dialog:modal, #nyhed:not([hidden]), #kiosk:not([hidden]), #privat:not([hidden]), .dialogue',
    );
  const celebrate = () => {
    const fest = readFest();
    const [count, total] = cheeseNow;
    const everything = buildings.length > 0 && buildings.every(buildingVisited);
    const owed = (everything && !fest.by) || (total > 0 && count >= total && !fest.ost);
    if (owed && cardOpen()) {
      clearTimeout(waiting);
      waiting = setTimeout(celebrate, 700);
      return;
    }
    if (everything && !fest.by) {
      fest.by = 1;
      storage.set(FEST, JSON.stringify(fest));
      say('Hele byen set');
    }
    if (total > 0 && count >= total && !fest.ost) {
      fest.ost = 1;
      storage.set(FEST, JSON.stringify(fest));
      say('Al osten spist');
    }
  };

  let opened = false;
  let byKeyboard = false;
  const close = (back = true) => {
    if (!opened) return;
    opened = false;
    card.hidden = true;
    chip.setAttribute('aria-expanded', 'false');
    section.classList.remove('spil-kort');
    const inside = card.contains(document.activeElement);
    if (back && inside) giveFocus(chip, byKeyboard);
  };
  const open = () => {
    refresh();
    opened = true;
    card.hidden = false;
    updateFade();
    chip.setAttribute('aria-expanded', 'true');
    section.classList.add('spil-kort');
    const here = entries[currentStop()] || entries[currentStop() - 1] || entries[0];
    giveFocus(here.button, byKeyboard);
    here.li.scrollIntoView?.({ block: 'nearest' });
  };
  chip.addEventListener('click', event => {
    byKeyboard = event.detail === 0;
    if (opened) close();
    else open();
  });
  items.addEventListener('click', event => {
    const button = event.target.closest('.by-sted');
    if (!button) return;
    const index = +button.dataset.stop;
    close();
    walkTo(index);
  });
  const onKey = event => {
    if (event.key === 'Tab' && opened) byKeyboard = true;
    if (event.key !== 'Escape' || !opened) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  const onOutside = event => {
    if (opened && !wrap.contains(event.target)) close(false);
  };
  const onFocusOut = event => {
    if (opened && event.relatedTarget && !wrap.contains(event.relatedTarget)) close(false);
  };
  addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onOutside, true);
  wrap.addEventListener('focusout', onFocusOut);

  const watcher = new MutationObserver(refresh);
  watcher.observe(list, { attributes: true, attributeFilter: ['class'], subtree: true });
  cheese.onCount((count, total) => {
    cheeseNow = [count, total];
    refresh();
  });
  refresh();

  return {
    say,
    refresh,
    dispose() {
      clearTimeout(waiting);
      bank.dispose();
      removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onOutside, true);
      watcher.disconnect();
      wrap.remove();
      section.classList.remove('spil-kort');
    },
  };
}
