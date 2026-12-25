import { createRide } from '../ride/ride.js';
import { createResult } from '../ride/ride-result.js';
import { makeSharePicture } from '../share/share-picture.js';
import { shareNiche, shareRide } from '../share/share-tower.js';
import { createScopeLink } from '../guide/top-link.js';
import { createTowerSound } from '../tower-sound.js';

const STEP_SLOTS = 1 / 3;
const JUMP_SLOTS = 3;
const FLASH_MS = 2200;
const SHORT = { 'Delt.': 'Delt', 'Linket er kopieret.': 'Kopieret' };

const byId = id => document.getElementById(id);

export const createExtras = ({ stage, walker, layout, card, lock, sync, closeView, still }) => {
  const sound = createTowerSound(),
    status = byId('status'),
    tril = byId('tril-ned'),
    soundButton = byId('lyd'),
    cardShare = byId('k-del'),
    scope = createScopeLink(byId('taarn'), stage, layout);
  let lastSeconds = 0,
    shareTimer = 0,
    lastSlot = null,
    stepped = 0;

  const result = createResult({
    onAgain: async () => {
      result.hide();
      walker.goTo(layout.topSlot, { instant: true });
      ride.start();
    },
    onUp: () => {
      result.hide();
      walker.goTo(layout.topSlot, { instant: still });
    },
    onShare: () =>
      shareRide(lastSeconds, () =>
        makeSharePicture({ stage, walker, seconds: lastSeconds, night: stage.night }),
      ).catch(() => 'Det gik ikke.'),
  });

  const ride = createRide({
    stage,
    walker,
    layout,
    page: { lock, sync },
    closeView,
    sound,
    result,
    still,
  });

  ride.onChange((active, finished) => {
    if (active) {
      scope.hide();
      tril.hidden = true;
      sound.wind(false);
    }
    if (finished) lastSeconds = finished.seconds;
  });

  tril.addEventListener('click', () => ride.start());

  soundButton.addEventListener('click', () => {
    let on = false;
    try {
      on = sound.toggle();
    } catch {
      on = false;
    }
    soundButton.setAttribute('aria-pressed', String(on));
    soundButton.setAttribute('aria-label', on ? 'Slå lyden fra' : 'Slå lyden til');
  });

  cardShare.addEventListener('click', async () => {
    if (!card.niche) return;
    const message = await shareNiche(card.niche);
    if (!message) return;
    status.textContent = message;
    cardShare.textContent = SHORT[message] ?? 'Del';
    clearTimeout(shareTimer);
    shareTimer = setTimeout(() => (cardShare.textContent = 'Del'), FLASH_MS);
  });

  const moved = slot => {
    const atTop = slot >= layout.topSlot - 0.5;
    tril.hidden = !atTop || still || ride.active;
    scope.place(slot);
    sound.wind(atTop && !ride.active);
    if (atTop) ride.prepare();
    if (slot > 0.6 && result.isOpen && !ride.active) result.hide();
    if (lastSlot !== null && !ride.active) {
      const away = Math.abs(slot - lastSlot);
      if (away < JUMP_SLOTS) stepped += away;
      let count = 0;
      while (stepped >= STEP_SLOTS && count < 2) {
        stepped -= STEP_SLOTS;
        count++;
        sound.step();
      }
      stepped = Math.min(stepped, STEP_SLOTS);
    }
    lastSlot = slot;
  };

  return { ride, result, sound, scope, moved, arrived: niche => niche && sound.note(niche.total) };
};
