const SVG = 'http://www.w3.org/2000/svg';
const EVERY = { cykel: [55, 75], maage: [40, 65] };
const FIRST = { cykel: [16, 26], maage: [7, 13] };
const BREATH = 6000;
const SKY_MARGIN = 6;
const HILL = 0.235;
const SLOPE = [0.05, 0.42];
const between = ([low, high]) => (low + Math.random() * (high - low)) * 1000;

const picture = (href, box, name) => {
  const svg = document.createElementNS(SVG, 'svg');
  const use = document.createElementNS(SVG, 'use');
  svg.setAttribute('viewBox', box);
  if (name) svg.setAttribute('class', name);
  use.setAttribute('href', href);
  svg.append(use);
  return svg;
};
const slide = (x, y = 0) => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;

export function setupPassers(world, sprite) {
  const { section, strip } = world;
  const due = {};
  let bike = null;
  let gull = null;
  let active = null;
  let timer = 0;

  const makeBike = () => {
    const el = document.createElement('i');
    el.className = 'liv-cykel';
    el.dataset.bevaeg = '';
    el.append(
      picture(`${sprite}#ladcykel-hjul`, '0 0 48 48', 'hjul'),
      picture(`${sprite}#ladcykel-hjul`, '0 0 48 48', 'hjul for'),
      picture(`${sprite}#ladcykel`, '0 0 190 132', 'stel'),
    );
    const lane = strip.querySelector('.gade-mellem');
    lane.insertBefore(el, lane.querySelector('.liv'));
    return el;
  };
  const climb = at => {
    const [low, high] = SLOPE;
    const [left, wide] = world.park();
    const across = (at - left) / wide;
    const side = Math.min(across, 1 - across);
    const t = Math.max(0, Math.min(1, (side - low) / (high - low)));
    return t * t * (3 - 2 * t);
  };
  const route = (from, to, size) => {
    const [left, wide] = world.park();
    const lift = world.unit() * HILL;
    const marks = [
      0,
      ...SLOPE.flatMap(s => [s, 1 - s]),
      0.12,
      0.2,
      0.28,
      0.35,
      0.65,
      0.72,
      0.8,
      0.88,
      1,
    ]
      .map(share => left + wide * share - size / 2)
      .filter(x => x > from && x < to);
    return [from, ...marks.sort((a, b) => a - b), to].map(x => {
      const mid = x + size / 2;
      const up = climb(mid);
      const tilt =
        -Math.atan2((climb(mid + 4) - climb(mid - 4)) * lift, 8) * 26 * Math.min(1, up * 3);
      return {
        offset: (x - from) / (to - from),
        transform: `${slide(x, -up * lift)} rotate(${tilt.toFixed(1)}deg)`,
      };
    });
  };
  const makeGull = () => {
    const el = document.createElement('i');
    el.className = 'liv-maage';
    el.setAttribute('aria-hidden', 'true');
    el.append(picture(`${sprite}#maage`, '0 0 120 50'));
    (section.querySelector('.gade-bagby') || section.firstElementChild).after(el);
    return el;
  };
  const inTown = () => world.left() + world.width() <= world.end();

  const starters = {
    cykel() {
      if (!inTown() || !strip.querySelector('.gade-mellem')) return null;
      bike ||= makeBike();
      const size = bike.offsetWidth;
      const from = world.left() - size - 8;
      const to = world.left() + world.width() + 8;
      const run = bike.animate(route(from, to, size), {
        duration: ((to - from) / (world.unit() * 0.62)) * 1000,
      });
      return {
        el: bike,
        mark: 'koerer',
        run,
        lost() {
          const x = from + ((to - from) * run.currentTime) / run.effect.getTiming().duration;
          return (
            x < world.left() - size - world.width() / 2 || x > world.left() + world.width() * 1.5
          );
        },
      };
    },
    maage() {
      if (!inTown()) return null;
      gull ||= makeGull();
      const size = gull.offsetWidth;
      const east = Math.random() < 0.5;
      const ends = [-size - 8, world.width() + 8];
      const [from, to] = east ? ends : ends.reverse();
      const turn = east ? '' : ' scaleX(-1)';
      const sky = SKY_MARGIN + gull.offsetHeight * 0.25 + world.unit() * 0.15;
      const y = Math.max(sky, world.ground() - world.unit() * (1.75 + Math.random() * 0.4));
      const drift = Math.max(sky, y + (Math.random() - 0.5) * world.unit() * 0.3);
      const run = gull.animate(
        [{ transform: slide(from, y) + turn }, { transform: slide(to, drift) + turn }],
        { duration: (Math.abs(to - from) / (world.unit() * 0.42)) * 1000 },
      );
      return { el: gull, mark: 'flyver', run, lost: () => false };
    },
  };

  const arm = () => {
    clearTimeout(timer);
    timer = 0;
    if (!world.live() || active) return;
    const wait = Math.min(...Object.values(due)) - performance.now();
    timer = setTimeout(tick, Math.max(400, wait));
  };
  const breathe = () => {
    const soonest = performance.now() + BREATH;
    for (const name of Object.keys(due)) due[name] = Math.max(due[name], soonest);
    arm();
  };
  const finish = pass => {
    if (active !== pass) return;
    active = null;
    pass.el.classList.remove(pass.mark);
    breathe();
  };
  const start = name => {
    const pass = starters[name]();
    if (!pass) return false;
    active = pass;
    pass.el.classList.add(pass.mark);
    due[name] = performance.now() + between(EVERY[name]);
    pass.run.finished.then(
      () => finish(pass),
      () => finish(pass),
    );
    return true;
  };
  const tick = () => {
    timer = 0;
    if (!world.live() || active) return;
    const name = Object.keys(due).sort((a, b) => due[a] - due[b])[0];
    if (!world.quiet() || !start(name)) due[name] = performance.now() + between([3, 6]);
    arm();
  };

  for (const name of Object.keys(FIRST)) due[name] = performance.now() + between(FIRST[name]);
  world.onLive(on => (on ? breathe() : (clearTimeout(timer), active?.run.cancel())));
  world.onStep(() => active?.lost() && active.run.cancel());
  arm();

  const thing = name => ({
    show: () => !active && start(name),
    dispose() {
      clearTimeout(timer);
      active?.run.cancel();
      (name === 'cykel' ? bike : gull)?.remove();
    },
  });
  return { cykel: thing('cykel'), maage: thing('maage') };
}
