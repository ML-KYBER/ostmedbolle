import { storage } from '../core/storage.js';
import { shake, turnSky } from '../core/day-night.js';
import { make } from '../core/elements.js';
import { logo, logoImages, modeButton, root, themeMeta } from './dom.js';
import { state } from './state.js';
import { trustedHTML } from './trusted-types.js';
import { reducedMotion } from './config.js';

const logoFor = dark => `assets/bmo-logo${dark ? '-night.webp?v=2' : '.webp'}`;

const applyMode = dark => {
  root.classList.toggle('dark', dark);
  modeButton.setAttribute('aria-pressed', String(dark));
  const src = logoFor(dark);
  for (const img of logoImages) if (img.getAttribute('src') !== src) img.src = src;
  state.themeColor = dark ? '#141B2F' : '#F9F3E8';
  if (themeMeta && !root.classList.contains('disco') && !root.classList.contains('deep'))
    themeMeta.content = state.themeColor;
};

const SUN_SVG =
  '<svg viewBox="-50 -50 100 100"><g class="b"><path class="rays" d="M0-37v-10M0 37v10M-37 0h-10M37 0h10M26.2-26.2l7.1-7.1M-26.2 26.2l-7.1 7.1M26.2 26.2l7.1 7.1M-26.2-26.2l-7.1-7.1"/><circle class="bun" r="30"/><path class="shine" d="M-19-9a21 21 0 0 1 12-12"/><ellipse class="seed" cx="4" cy="-16" rx="2.8" ry="1.5" transform="rotate(25 4 -16)"/><ellipse class="seed" cx="15" cy="-8" rx="2.8" ry="1.5" transform="rotate(-40 15 -8)"/><ellipse class="seed" cx="-5" cy="-5" rx="2.8" ry="1.5" transform="rotate(70 -5 -5)"/><ellipse class="seed" cx="10" cy="4" rx="2.8" ry="1.5" transform="rotate(5 10 4)"/></g></svg>';

const MOON_SVG =
  '<svg viewBox="-50 -50 100 100"><g class="b"><circle class="ost" r="44"/><circle class="hole" cx="-15" cy="-15" r="9"/><circle class="hole" cx="16" cy="-6" r="6"/><circle class="hole" cx="-5" cy="17" r="7.5"/><circle class="hole" cx="21" cy="20" r="4"/><circle class="hole" cx="-27" cy="9" r="4.5"/></g></svg>';

let turning = false;

const createOrb = dark => {
  const orb = make('i', 'orb');
  orb.setAttribute('aria-hidden', 'true');
  orb.innerHTML = trustedHTML(dark ? MOON_SVG : SUN_SVG);
  return orb;
};

const turnDayNight = async dark => {
  turning = true;
  try {
    await turnSky({
      dark,
      logo,
      nextLogo: logoFor(dark),
      orb: createOrb(dark),
      lift: '-1.5rem',
      starsDownTo: 0.78,
      recolor: () => applyMode(dark),
    });
  } catch {
    applyMode(dark);
  } finally {
    turning = false;
    const saved = storage.get('bmo-mode') === 'dark';
    if (saved !== root.classList.contains('dark')) applyMode(saved);
  }
};

export function setupDarkMode() {
  state.themeColor = themeMeta ? themeMeta.content : '';
  applyMode(root.classList.contains('dark'));
  modeButton.addEventListener('click', () => {
    if (turning) {
      shake(modeButton);
      return;
    }
    const dark = !root.classList.contains('dark');
    storage.set('bmo-mode', dark ? 'dark' : 'light');
    if (reducedMotion) return applyMode(dark);
    turnDayNight(dark);
  });
}

export function setupThemeSync() {
  addEventListener('storage', e => {
    if (e.key === 'bmo-mode' && !turning) applyMode(e.newValue === 'dark');
  });
  addEventListener('pageshow', e => {
    if (e.persisted && !turning) applyMode(storage.get('bmo-mode') === 'dark');
  });
}
