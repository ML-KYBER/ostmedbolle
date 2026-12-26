import { walkTo, walkToHarbour, currentStop } from '../street/street.js';
import { giveFocus } from '../core/quiet-focus.js';
import { fadeWhenScrolls } from '../core/scroll-fade.js';
import { setupCheeseChip } from '../cheese/chip.js';
import { setupHatGoal } from '../kiosk/hat-goal.js';
import { storage } from '../core/storage.js';
import { createChipParts } from './chip-parts.js';
import { createVoice } from './chip-voice.js';

const PARTIES = 'bmo-by-fest';
const RETRY_MS = 700;
const OPEN_CARDS =
  'dialog:modal, #nyhed:not([hidden]), #kiosk:not([hidden]), #privat:not([hidden]), .dialogue';

const readParties = () => {
  const value = storage.read(PARTIES);
  return value && typeof value === 'object' ? value : {};
};

const saveParties = changes => {
  const next = { ...readParties(), ...changes };
  storage.write(PARTIES, next);
  return next;
};

const isVisited = node => node.classList.contains('besoegt');

const stopVisited = ({ classList, parentElement: li }) =>
  classList.contains('besoegt') || (!li.classList.contains('borg') && isVisited(li));

const buildingVisited = li => isVisited(li) || Boolean(li.querySelector('.uk.besoegt'));

const visitedText = (count, total) => `${count} af ${total} besøgt`;

const createCelebration = (buildings, cheeseCount, say) => {
  let waiting = 0;
  const celebrate = () => {
    const parties = readParties();
    const [count, total] = cheeseCount();
    const wholeTown = buildings.length > 0 && buildings.every(buildingVisited) && !parties.by;
    const allCheese = total > 0 && count >= total && !parties.ost;
    if ((wholeTown || allCheese) && document.querySelector(OPEN_CARDS)) {
      clearTimeout(waiting);
      waiting = setTimeout(celebrate, RETRY_MS);
      return;
    }
    if (wholeTown) {
      saveParties({ by: 1 });
      say('Hele byen set');
    }
    if (allCheese) {
      saveParties({ ost: 1 });
      say('Al osten spist');
    }
  };
  return { celebrate, dispose: () => clearTimeout(waiting) };
};

const createCardControl = ({ section, parts, goal, kiosk, updateFade, refresh }) => {
  const { wrap, chip, card, items, entries, quay } = parts;
  let opened = false;
  let byKeyboard = false;

  const close = (back = true) => {
    if (!opened) return;
    opened = false;
    card.hidden = true;
    chip.setAttribute('aria-expanded', 'false');
    section.classList.remove('spil-kort');
    if (back && card.contains(document.activeElement)) giveFocus(chip, byKeyboard);
  };
  const open = () => {
    refresh();
    goal.here(currentStop() === kiosk);
    opened = true;
    card.hidden = false;
    card.style.setProperty('--maal', `${goal.block.offsetHeight}px`);
    updateFade();
    chip.setAttribute('aria-expanded', 'true');
    section.classList.add('spil-kort');
    const here = entries[currentStop()] || entries[currentStop() - 1] || entries[0];
    giveFocus(here.button, byKeyboard);
    here.li.scrollIntoView?.({ block: 'nearest' });
  };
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

  chip.addEventListener('click', event => {
    byKeyboard = event.detail === 0;
    if (opened) close();
    else open();
  });
  items.addEventListener('click', event => {
    const button = event.target.closest('.by-sted');
    if (!button) return;
    close();
    if (button === quay) walkToHarbour();
    else walkTo(Number(button.dataset.stop));
  });
  addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onOutside, true);
  wrap.addEventListener('focusout', event => {
    if (opened && event.relatedTarget && !wrap.contains(event.relatedTarget)) close(false);
  });
  return {
    close,
    dispose: () => {
      removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onOutside, true);
    },
  };
};

export function setupChip({ section, particles, cheese, calm, sprite, busy }) {
  const list = section.querySelector('.univers-kort');
  const stops = [...list.querySelectorAll('.uk')];
  const kiosk = stops.findIndex(stop => stop.matches('.h-kiosk'));
  const buildings = [...list.children].filter(
    li => !li.matches('.park, .skygge, .skyggeborg, .afgrund'),
  );
  const parts = createChipParts(stops, sprite);
  const { wrap, chip, line, card, heading, items, tally, slices, sliceCount } = parts;
  const say = createVoice({ line, chip, particles, calm });
  let cheeseNow = [0, 0];

  const bank = setupCheeseChip({
    chip,
    item: slices,
    number: sliceCount,
    sprite,
    calm,
    changed: () => refresh(),
  });
  const goal = setupHatGoal({
    sprite,
    icon: slices,
    busy,
    memory: { read: readParties, save: saveParties },
    say,
    go() {
      control.close();
      walkTo(kiosk);
    },
  });
  card.append(goal.block, heading, items, tally);
  const updateFade = fadeWhenScrolls(card);
  wrap.append(chip, line, card);
  section.append(wrap);
  const party = createCelebration(buildings, () => cheeseNow, say);

  const refresh = () => {
    const seen = buildings.filter(buildingVisited).length;
    const [count, total] = cheeseNow;
    const visited = `${seen}/${buildings.length}`;
    if (parts.placeCount.textContent !== visited) parts.placeCount.textContent = visited;
    const owned = bank.shown();
    party.celebrate();
    goal.refresh(owned);
    const cheeseText = owned === count ? `${count} af ${total} oste` : `${owned} oste`;
    chip.setAttribute(
      'aria-label',
      `Byens steder: ${visitedText(seen, buildings.length)}, ${cheeseText}${goal.words()}`,
    );
    tally.textContent = `Ost samlet: ${count} af ${total}`;
    for (const entry of parts.entries.filter(Boolean)) {
      const done = stopVisited(entry.stop);
      entry.li.classList.toggle('besoegt', done);
      entry.said.hidden = !done;
    }
  };

  const control = createCardControl({ section, parts, goal, kiosk, updateFade, refresh });
  const watcher = new MutationObserver(refresh);
  watcher.observe(list, { attributes: true, attributeFilter: ['class'], subtree: true });
  cheese.onCount((count, total) => {
    cheeseNow = [count, total];
    refresh();
  });
  refresh();
  if (cheese.shipped) say('Osteskibet har været her. Der hænger ny ost i gaden.', { stay: 4200 });

  return {
    say,
    refresh,
    dispose() {
      party.dispose();
      bank.dispose();
      goal.dispose();
      control.dispose();
      watcher.disconnect();
      wrap.remove();
      section.classList.remove('spil-kort');
    },
  };
}
