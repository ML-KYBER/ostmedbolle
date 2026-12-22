import { tourStops } from './tour-stops.js';

const WAIT_MS = 5000;
const GIVE_UP_MS = 25000;
const NEAR_SLOTS = 0.05;

const byId = id => document.getElementById(id);

export const createTour = ({ walker, niches, layout, still, onStart }) => {
  const button = byId('rundtur'),
    banner = byId('tur-linje'),
    name = byId('tur-navn'),
    text = byId('tur-tekst'),
    dots = byId('tur-prikker'),
    stops = tourStops(niches);
  let at = -1,
    running = false,
    timer = 0;

  const label = on => {
    button.textContent = on ? 'Stop' : 'Rundtur';
    button.setAttribute('aria-pressed', String(on));
  };

  const paintDots = () =>
    dots.replaceChildren(
      ...stops.map((_, i) => {
        const dot = document.createElement('i');
        dot.className = i === at ? 'nu' : i < at ? 'set' : '';
        return dot;
      }),
    );

  const stop = () => {
    clearTimeout(timer);
    running = false;
    at = -1;
    banner.hidden = true;
    text.textContent = '';
    label(false);
  };

  const next = () => {
    clearTimeout(timer);
    if (at + 1 >= stops.length) return stop();
    go(at + 1);
  };

  const arrived = () => {
    clearTimeout(timer);
    text.textContent = stops[at].line;
    timer = setTimeout(next, WAIT_MS);
  };

  function go(i) {
    at = i;
    const stopNow = stops[i],
      slot = layout.slotOf(stopNow.index);
    name.textContent = stopNow.label;
    text.textContent = '';
    banner.hidden = false;
    paintDots();
    clearTimeout(timer);
    timer = setTimeout(arrived, GIVE_UP_MS);
    walker.goTo(slot, { instant: still });
    if (Math.abs(walker.progress - slot) < NEAR_SLOTS && running) arrived();
  }

  const start = () => {
    if (!stops.length) return;
    onStart?.();
    running = true;
    label(true);
    go(0);
  };

  walker.onArrive(index => {
    if (running && index === stops[at]?.index) arrived();
  });

  const touch = event => {
    if (running && !button.contains(event.target)) stop();
  };
  for (const type of ['pointerdown', 'keydown', 'wheel'])
    addEventListener(type, touch, { capture: true, passive: true });

  button.addEventListener('click', () => (running ? stop() : start()));

  return {
    start,
    stop,
    get running() {
      return running;
    },
    stops,
  };
};
