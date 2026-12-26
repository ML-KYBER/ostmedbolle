import { storage } from '../assets/js/core/storage.js';
import { clamp } from '../assets/js/core/numbers.js';

const SOUND_KEY = 'bmo-lyd';
const VOLUME = 0.6;
const FADE_MS = 1400;

export const createMusic = ({ music, soundButton }, hasStarted) => {
  let soundOn = storage.get(SOUND_KEY) !== '0';

  const fadeTo = target => {
    const start = performance.now();
    const from = music.volume;
    const frame = now => {
      const progress = Math.min(1, (now - start) / FADE_MS);
      music.volume = clamp(from + (target - from) * progress, 0, 1);
      if (progress < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };

  const play = () => {
    if (!soundOn || !hasStarted() || document.hidden) return;
    music.volume = 0;
    music
      .play()
      .then(() => fadeTo(VOLUME))
      .catch(() => {});
  };

  const pause = () => music.pause();

  soundButton.setAttribute('aria-pressed', String(soundOn));
  soundButton.addEventListener('click', () => {
    soundOn = !soundOn;
    storage.set(SOUND_KEY, soundOn ? '1' : '0');
    soundButton.setAttribute('aria-pressed', String(soundOn));
    if (soundOn) play();
    else pause();
  });

  return { play, pause };
};
