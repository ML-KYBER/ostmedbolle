import { make } from '../../../assets/js/core/elements.js';
import { hasMap } from '../core/page.js';
import { FORWARD_ICON, createButton, createIcon } from '../core/parts.js';
import { resizeSheetAround } from '../core/panel.js';
import { actions } from '../core/state.js';
import { doorOf, loadSkylines, sunnySlugs } from './door-sun.js';
import { onSunClock, shownTime } from './sun-clock.js';
import { describeDoorSun } from './sun-text.js';

const SUN_ICON = [
  'M12 7.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4z',
  'M12 2.6v2M12 19.4v2M2.6 12h2M19.4 12h2M5.4 5.4l1.4 1.4M17.2 17.2l1.4 1.4M5.4 18.6l1.4-1.4M17.2 6.8l1.4-1.4',
];

let lines = [];
let isReady = false;

const updateLine = ({ button, text, slug }, sunny) => {
  button.hidden = !doorOf(slug);
  if (button.hidden) return;
  const sun = describeDoorSun(slug);
  if (text.textContent !== sun.text) text.textContent = sun.text;
  button.classList.toggle('ja', sunny.has(slug));
  button.disabled = !sun.best || !hasMap();
};

const updateLines = () => {
  if (!lines.length) return;
  const sunny = sunnySlugs(shownTime());
  for (const line of lines) updateLine(line, sunny);
};

onSunClock(() => {
  lines = lines.filter(({ button }) => button.isConnected);
  updateLines();
});

export const prepareSunLines = async () => {
  if (isReady) return;
  await loadSkylines();
  isReady = true;
  if (lines.some(({ button }) => button.isConnected)) resizeSheetAround(updateLines);
  else updateLines();
};

export const forgetSunLines = () => {
  lines = [];
};

export const createSunLine = place => {
  const { slug, lukket } = place;
  if (lukket || (isReady && !doorOf(slug))) return null;
  const button = createButton('pil-linje sol-linje');
  const text = make('span');
  button.append(createIcon(...SUN_ICON), text, createIcon(FORWARD_ICON));
  button.addEventListener('click', e => actions.openSun({ place, fromKeyboard: e.detail === 0 }));
  const line = { button, text, slug };
  lines.push(line);
  if (isReady) updateLine(line, sunnySlugs(shownTime()));
  else {
    button.hidden = true;
    prepareSunLines().catch(() => {});
  }
  return button;
};
