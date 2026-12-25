const root = document.documentElement;
const QUIET = ['jagt', 'husintro', 'fra-hus-ud'];

const createSizes = ({ section, strip, list }) => {
  const land = list.querySelector('.skygge');
  const lawn = list.querySelector('.park');
  let stale = true;
  let last = { width: 0 };

  const measure = () => {
    const width = section.clientWidth;
    const share = parseFloat(getComputedStyle(section).getPropertyValue('--gaa')) / 100 || 0.3;
    return {
      width,
      home: width * share,
      unit: list.querySelector('.hus')?.offsetWidth || 240,
      ground: section.clientHeight - (section.querySelector('.gade-jord')?.offsetHeight || 100),
      end: land ? land.offsetLeft : strip.scrollWidth,
      park: lawn ? [lawn.offsetLeft, lawn.offsetWidth] : [-1e6, 1],
    };
  };
  return {
    now() {
      if (stale) last = measure();
      stale = false;
      return last;
    },
    lastWidth: () => last.width,
    stale: () => stale,
    forget: () => (stale = true),
  };
};

const createHearing = ({ section, list, walker, calm }, live, onStep, onResize) => {
  const steps = new Set();
  const rests = new Set();
  const wakes = new Set();
  const resizes = new Set();
  const doors = new Set();
  let walking = walker.classList.contains('gaar');
  let awake = live();

  const step = event => {
    onStep(event.detail);
    for (const act of steps) act();
  };
  const resize = () => {
    onResize();
    for (const act of resizes) act();
  };
  const door = event => {
    if (event.target.closest?.('.uk')) for (const act of doors) act();
  };
  const wake = () => {
    const now = live();
    if (now === awake) return;
    awake = now;
    for (const act of wakes) act(now);
  };
  const feet = new MutationObserver(() => {
    const now = walker.classList.contains('gaar');
    if (now === walking) return;
    walking = now;
    if (now) return;
    for (const act of rests) act();
  });
  feet.observe(walker, { attributes: true, attributeFilter: ['class'] });
  const eyes = new MutationObserver(wake);
  eyes.observe(section, { attributes: true, attributeFilter: ['class'] });
  section.addEventListener('gade:skridt', step);
  list.addEventListener('click', door, true);
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', wake);
  calm.addEventListener('change', wake);

  return {
    walking: () => walking,
    onStep: act => steps.add(act),
    onRest: act => rests.add(act),
    onLive: act => wakes.add(act),
    onResize: act => resizes.add(act),
    onDoor: act => doors.add(act),
    dispose() {
      feet.disconnect();
      eyes.disconnect();
      section.removeEventListener('gade:skridt', step);
      list.removeEventListener('click', door, true);
      removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', wake);
      calm.removeEventListener('change', wake);
    },
  };
};

export const createWorld = ({ section, strip, walker, busy, calm }) => {
  const list = strip.querySelector('.univers-kort');
  const sizes = createSizes({ section, strip, list });
  let at = 0;
  let left = 0;
  let stop = -1;

  const live = () => section.classList.contains('vaagen') && !document.hidden && !calm.matches;
  const follow = detail => {
    const { home } = sizes.now();
    left = detail.sx;
    at = detail.p + home;
    stop = detail.index;
  };

  return {
    section,
    strip,
    list,
    walker,
    live,
    quiet: () =>
      live() &&
      !busy() &&
      !QUIET.some(name => root.classList.contains(name)) &&
      !section.classList.contains('disko') &&
      !list.querySelector(':scope > .ind'),
    width: () => sizes.now().width,
    unit: () => sizes.now().unit,
    ground: () => sizes.now().ground,
    end: () => sizes.now().end,
    park: () => sizes.now().park,
    left: () => (sizes.stale() ? strip.scrollLeft : left),
    far(x) {
      const width = sizes.lastWidth();
      return x < left - width / 2 || x > left + width * 1.5;
    },
    walkerAt: () => at,
    walkerOn: () => at - left,
    stop: () => stop,
    spot(node, share = 0.5) {
      const box = node.getBoundingClientRect();
      return box.left + box.width * share - strip.getBoundingClientRect().left + strip.scrollLeft;
    },
    ...createHearing({ section, list, walker, calm }, live, follow, sizes.forget),
  };
};
