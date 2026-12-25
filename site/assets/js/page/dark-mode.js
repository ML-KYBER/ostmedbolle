import { logo, logoImages, modeButton, root, themeMeta } from '../core/dom.js';
import { state } from '../core/state.js';
import { trustedHTML } from '../core/trusted-types.js';
import { storage } from '../core/utils.js';
import { reducedMotion } from '../core/config.js';

const applyMode = dark => {
  root.classList.toggle('dark', dark);
  modeButton.setAttribute('aria-pressed', String(dark));
  const src = `assets/bmo-logo${dark ? '-night.webp?v=2' : '.webp'}`;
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

const turnDayNight = async dark => {
  turning = true;
  const sky = document.createElement('div'),
    orb = document.createElement('i'),
    startTime = performance.now();
  const waitUntil = ms =>
    new Promise(resolve => setTimeout(resolve, ms - (performance.now() - startTime)));
  const flipLogo = async swap => {
    const halfTurn = logo.animate(
      { transform: ['translateY(0) rotateY(0deg)', 'translateY(-1.5rem) rotateY(90deg)'] },
      { duration: 420, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards', composite: 'add' },
    );
    await halfTurn.finished;
    swap();
    const backTurn = logo.animate(
      { transform: ['translateY(-1.5rem) rotateY(-90deg)', 'translateY(0) rotateY(0deg)'] },
      { duration: 750, easing: 'cubic-bezier(.25,1.6,.45,1)', composite: 'add' },
    );
    halfTurn.cancel();
    await backTurn.finished;
  };
  try {
    const width = innerWidth,
      height = innerHeight,
      logoRect = logo.getBoundingClientRect(),
      center = [logoRect.left + logoRect.width / 2, logoRect.top + logoRect.height / 2];
    const preload = new Image();
    preload.src = `assets/bmo-logo${dark ? '-night.webp?v=2' : '.webp'}`;
    sky.className = dark ? 'sky' : 'sky am';
    sky.setAttribute('aria-hidden', 'true');
    sky.style.setProperty('--o', `${Math.round(logoRect.width)}px`);
    sky.innerHTML = trustedHTML('<i class="glow"></i>');
    orb.className = 'orb';
    orb.setAttribute('aria-hidden', 'true');
    orb.innerHTML = trustedHTML(dark ? MOON_SVG : SUN_SVG);
    const glow = sky.firstChild;
    glow.style.translate = `${center[0]}px ${center[1]}px`;
    document.body.append(sky);
    root.classList.add(dark ? 'dusk' : 'dawn');
    glow.animate(
      [
        { opacity: 0, scale: 0.3, rotate: '0deg' },
        { opacity: 1, scale: 1, offset: 0.35 },
        { opacity: 1, offset: 0.7 },
        { opacity: 0, scale: 1.15, rotate: '50deg' },
      ],
      { delay: 350, duration: 2700, easing: 'ease-in-out' },
    );
    if (dark) {
      const stars = Array.from(
        { length: Math.round(Math.min(Math.max((width * height) / 50000, 10), 26)) },
        () => [Math.random() * width, Math.random() * height * 0.78],
      );
      stars
        .sort(
          (first, second) =>
            Math.hypot(first[0] - center[0], first[1] - center[1]) -
            Math.hypot(second[0] - center[0], second[1] - center[1]),
        )
        .forEach(([x, y], i) => {
          const star = document.createElement('i');
          star.className = 'star';
          star.style.cssText = `translate:${Math.round(x)}px ${Math.round(y)}px;--z:${Math.round(6 + Math.random() * 12)}px;animation-delay:-${(Math.random() * 1.2).toFixed(2)}s`;
          sky.append(star);
          star.animate(
            [
              { scale: 0, rotate: '-90deg' },
              { scale: 1.35, rotate: '0deg', offset: 0.4 },
              { scale: 1, rotate: '0deg' },
            ],
            {
              delay: 900 + (i / stars.length) * 1100 + Math.random() * 150,
              duration: 650,
              easing: 'cubic-bezier(.3,.7,.4,1)',
              fill: 'forwards',
            },
          );
          star.animate(
            { scale: [1, 0] },
            {
              delay: 3000 + i * 15,
              duration: 450,
              easing: 'cubic-bezier(.5,0,.75,0)',
              fill: 'forwards',
            },
          );
        });
    }
    setTimeout(() => root.classList.remove('dusk', 'dawn'), 3000);
    await flipLogo(() => logo.prepend(orb));
    await waitUntil(1600);
    applyMode(dark);
    await waitUntil(2600);
    await Promise.race([
      preload.decode().catch(() => {}),
      new Promise(resolve => setTimeout(resolve, 250)),
    ]);
    await flipLogo(() => orb.remove());
  } catch (e) {
    applyMode(dark);
  } finally {
    sky.remove();
    orb.remove();
    root.classList.remove('dusk', 'dawn');
    turning = false;
    const saved = storage.get('bmo-mode') === 'dark';
    if (saved !== root.classList.contains('dark')) applyMode(saved);
  }
};

export function setupDarkMode() {
  state.themeColor = themeMeta ? themeMeta.content : '';
  applyMode(root.classList.contains('dark'));
  modeButton.addEventListener('click', () => {
    if (turning)
      return void modeButton.animate(
        { rotate: ['0deg', '-16deg', '13deg', '-8deg', '0deg'] },
        { duration: 420, easing: 'ease-out' },
      );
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
