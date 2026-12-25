import { prepareSunLines } from './sun-line.js';
import { sunClock } from './sun-clock.js';
import { actions } from '../core/state.js';
import { query, reducedMotion } from '../core/helpers.js';

const button = query('#solside');

const loadMode = () => import('./sun-mode.js');

const shake = () => {
  if (reducedMotion.matches) return;
  button.animate(
    { rotate: ['0deg', '-16deg', '13deg', '-8deg', '0deg'] },
    { duration: 420, easing: 'ease-out' },
  );
};

const openSun = async options => {
  button.classList.add('vent');
  try {
    const { openSun: open } = await loadMode();
    await open(options);
  } catch {
    shake();
  } finally {
    button.classList.remove('vent');
  }
};

export const setupSun = () => {
  actions.openSun = openSun;
  button.addEventListener('click', e => {
    const fromKeyboard = e.detail === 0;
    if (sunClock.on) actions.closeSun(fromKeyboard);
    else openSun({ fromKeyboard });
  });
  for (const type of ['pointerenter', 'focus'])
    button.addEventListener(type, () => loadMode().catch(() => {}), { once: true });
  const prepare = () => prepareSunLines().catch(() => {});
  if ('requestIdleCallback' in window) requestIdleCallback(prepare, { timeout: 4000 });
  else setTimeout(prepare, 1500);
};
