import { parts } from './parts.js';

const HOLD_MS = 230;
const BACK_ZONE = 0.3;

// A short tap turns the page, a longer press only holds it.
const setupTouch = story => {
  let timer = 0;
  let down = false;
  parts.story.addEventListener('pointerdown', event => {
    if (event.target.closest('a,button') || event.button) return;
    down = true;
    timer = setTimeout(() => story.hold(), HOLD_MS);
  });
  const lift = (event, turns) => {
    clearTimeout(timer);
    if (!down) return;
    down = false;
    if (story.release() || !turns) return;
    const box = parts.story.getBoundingClientRect();
    story.step(event.clientX - box.left < box.width * BACK_ZONE ? -1 : 1);
  };
  parts.story.addEventListener('pointerup', event => lift(event, true));
  parts.story.addEventListener('pointercancel', event => lift(event, false));
  parts.story.addEventListener('contextmenu', event => event.preventDefault());
};

const onKey = (story, event) => {
  if (event.key === 'ArrowRight') story.step(1);
  else if (event.key === 'ArrowLeft') story.step(-1);
  else if (
    event.key === 'Escape' &&
    (event.target === document.body || event.target.closest('.ramme'))
  )
    parts.closeLink.click();
  else if (event.key === ' ' && !event.target.closest('a,button')) {
    event.preventDefault();
    story.toggle();
  }
};

export const setupInput = story => {
  parts.pauseButton.addEventListener('click', () => story.togglePause());
  parts.previousButton.addEventListener('click', () => story.step(-1));
  parts.nextButton.addEventListener('click', () => story.step(1));
  setupTouch(story);
  addEventListener('keydown', event => onKey(story, event));
};
