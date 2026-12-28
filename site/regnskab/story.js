import { make } from '../assets/js/core/elements.js';
import { burstConfetti } from './confetti.js';
import { startCounters } from './counters.js';
import { createMusic } from './music.js';
import { parts } from './parts.js';

const CONFETTI_DELAY_MS = 1300;

const buildSlide = (slide, facts, actions) => {
  const node = make('section', 'slide');
  node.setAttribute('aria-roledescription', 'side');
  node.setAttribute('aria-label', slide.name);
  node.append(...slide.build(facts, actions));
  parts.slides.append(node);
  return node;
};

// The first slide is a cover and has no bar of its own.
const buildBar = (slideIndex, finished) => {
  const bar = make('span');
  const fill = make('i');
  fill.addEventListener('animationend', () => finished(slideIndex));
  bar.append(fill);
  parts.bars.append(bar);
  return bar;
};

const updateBars = (bars, index, duration) => {
  bars.forEach((bar, position) => {
    bar.className = position < index - 1 ? 'fuld' : '';
  });
  const bar = bars[index - 1];
  if (!bar) return;
  if (!duration) {
    bar.className = 'fuld';
    return;
  }
  bar.style.setProperty('--dur', `${duration}ms`);
  void bar.offsetWidth;
  bar.className = 'koer';
};

const paint = ({ background, colour }) => {
  parts.root.style.setProperty('--bg', background);
  parts.root.style.setProperty('--fg', colour);
  parts.themeColour.content = background;
};

const SPOKEN = 'p, h1, small, b';

const textsOf = node =>
  [...node.querySelectorAll(SPOKEN)]
    .filter(part => !part.parentElement.closest(`${SPOKEN}, [aria-hidden="true"]`))
    .map(part => part.textContent);

// A button on the slide being left must not keep the focus.
const dropFocus = node => {
  const focused = document.activeElement;
  if (focused?.closest('.slide') && !node.contains(focused)) focused.blur();
};

const reveal = (nodes, index) =>
  nodes.forEach((node, position) => {
    node.classList.toggle('aktiv', position === index);
    node.inert = position !== index;
  });

export const createStory = (slides, facts, actions) => {
  const state = { index: -1, paused: false, held: false, started: false };
  const nodes = slides.map(slide => buildSlide(slide, facts, actions));
  // Read before the numbers begin to count.
  const texts = nodes.map(textsOf);
  const bars = slides.slice(1).map((_, position) =>
    buildBar(position + 1, index => {
      if (state.index === index) step(1);
    }),
  );
  const music = createMusic(parts, () => state.started);

  const show = index => {
    state.index = index;
    const slide = slides[index];
    dropFocus(nodes[index]);
    paint(slide);
    reveal(nodes, index);
    updateBars(bars, index, slide.duration);
    startCounters(nodes[index], () => state.index === index);
    if (state.started)
      parts.spoken.replaceChildren(...texts[index].map(text => make('p', null, text)));
    if (slide.confetti)
      setTimeout(() => {
        if (state.index === index) burstConfetti(parts.story);
      }, CONFETTI_DELAY_MS);
    parts.previousButton.disabled = index === 0;
    parts.nextButton.disabled = index === slides.length - 1;
  };

  const start = () => {
    state.started = true;
    music.play();
    show(1);
  };

  const step = direction => {
    if (state.index === 0 && direction > 0) return start();
    const next = state.index + direction;
    if (next < (state.started ? 1 : 0) || next >= slides.length) return;
    show(next);
  };

  const showPaused = paused => parts.story.classList.toggle('pauset', paused);

  const setPaused = paused => {
    state.paused = paused;
    parts.pauseButton.setAttribute('aria-pressed', String(paused));
    parts.pauseButton.setAttribute('aria-label', paused ? 'Fortsæt' : 'Pause');
    showPaused(paused || state.held);
  };

  const togglePause = () => setPaused(!state.paused);

  const toggle = () => {
    if (state.index === 0) start();
    else togglePause();
  };

  const hold = () => {
    state.held = true;
    parts.story.classList.add('pauset');
  };

  const release = () => {
    if (!state.held) return false;
    state.held = false;
    showPaused(state.paused);
    return true;
  };

  document.addEventListener('visibilitychange', () => {
    showPaused(document.hidden || state.paused || state.held);
    if (document.hidden) music.pause();
    else music.play();
  });

  return { show, step, start, togglePause, toggle, hold, release };
};
