import { state as game } from '../front/state.js';
import { setPolice } from '../flugt/police.js';

export function watchCave({ signal, still, voice, siren, caught, gaveUp }) {
  let inside = false;
  let left = false;
  const mine = event => event.detail?.id === 'flugt';
  const listen = (name, handle) => document.addEventListener(name, handle, { signal });
  listen('game:start', event => {
    if (inside || left || !mine(event)) return;
    inside = true;
    setPolice(true, still);
    siren();
    voice.textContent = 'Politiet følger efter dig ind i hulen.';
  });
  listen('game:over', event => {
    if (!inside || !mine(event)) return;
    inside = false;
    event.detail.hold?.(caught());
  });
  listen('game:leave', event => {
    if (!inside || !mine(event) || event.detail.mode !== 'play') return;
    inside = false;
    left = true;
  });
  listen('cheese:home', () => {
    if (!left) return;
    left = false;
    setPolice(false);
    gaveUp();
  });
  return {
    get away() {
      return inside || left;
    },
    running: () =>
      inside &&
      game.mode === 'play' &&
      !game.paused &&
      Boolean(game.game?.game) &&
      !document.hidden,
  };
}
