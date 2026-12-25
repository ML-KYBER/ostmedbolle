import { setupSeason } from './gade-season.js';
import { spreadProps } from './gade-props.js';
import { setupStreetInput } from './gade-input.js';
import { savedSpot } from './gade-store.js';
import { setupDoors } from './gade-doors.js';
import { setupAbyss } from './abyss.js';
import { setupHarbour } from './street-harbour.js';
import { whenStill } from './town-still.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const DOOR = 0.8125;
const WALK = 2.4;
const RUN = 1.25;
const DASH = 1.9;
const LEAD = 0.3;
const SPRING = 60;
const GRIP = 500;
const RAMP = 0.22;
const COAST = 0.4;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const doorShare = stop =>
  stop.classList.contains('hus') ? DOOR : stop.classList.contains('park-ven') ? 1.52 : 0.5;

let town = null;

export const walkTo = (index, instant) => town?.walkTo(index, instant);
export const walkSpeed = () => (town ? town.walkSpeed() : 0);
export const streetEnds = () => (town ? town.ends() : [0, 0]);
export const halt = () => town?.halt();
export const currentStop = () => (town ? town.currentStop() : -1);
export const stopAnchors = () => (town ? town.stopAnchors() : []);
export const showRooms = () => (town ? town.showRooms() : Promise.resolve());
export const walkToHarbour = () => town?.toHarbour();

const busyTown = section =>
  section.closest('[inert]') ||
  section.classList.contains('snakker') ||
  section.classList.contains('spil-kort') ||
  section.classList.contains('havn-ud') ||
  document.querySelector('.dialogue') ||
  document.querySelector('dialog:modal') ||
  [
    'velkomst',
    'kort',
    'playing',
    'in-space',
    'privat-ind',
    'afgrund-ind',
    'snuppet',
    'husintro',
  ].some(name => document.documentElement.classList.contains(name));

const lightRooms = (rooms, calm) => {
  if (calm) {
    rooms.forEach(room => room.classList.add('vist'));
    return Promise.resolve();
  }
  return new Promise(resolve =>
    rooms.forEach((room, n) =>
      setTimeout(() => {
        room.classList.add('vist');
        if (n === rooms.length - 1) setTimeout(resolve, 350);
      }, n * 450),
    ),
  );
};

export function setupGade(section) {
  const strip = section.querySelector('.gade-strip');
  if (!strip) return null;
  const list = strip.querySelector('.univers-kort');
  const links = [...list.querySelectorAll('.uk')];
  const houses = links.map(stop => (stop.classList.contains('hus') ? stop.parentElement : stop));
  const rooms = links.filter(stop => stop.matches('.sol-port, .sal'));
  const last = links.length - 1;
  const walker = section.querySelector('.bollenaut');
  const prev = section.querySelector('.gade-pil.venstre');
  const next = section.querySelector('.gade-pil.hoejre');
  const skyline = section.querySelector('.gade-skyline');
  const backRow = section.querySelector('.gade-bagby');
  const fore = section.querySelector('.gade-forgrund');
  const capsule = document.querySelector('footer .mini');
  const friend = list.querySelector('.park-ven');
  const land = list.querySelector('.skygge');
  const dusk = section.querySelector('.skumring');
  let friendSpan = null;
  const npcs = [...list.querySelectorAll('li > .npc')];
  let npcSpans = [];
  const calm = reduced.matches;
  const blocked = () => busyTown(section);
  let anchors = [];
  let maxScroll = 0;
  let home = 0;
  let current = -1;
  let sx = 0;
  let ox = 0;
  let p = 0;
  let v = 0;
  let target = 0;
  let walk = 600;
  let cap = 600;
  let hold = 0;
  let dragging = false;
  let grabP = 0;
  let lastT = 0;
  let written = -1;
  let lastP = 0;
  let started = false;
  let loop = 0;
  let stopTimer = 0;
  let walked = false;
  let toldP = NaN;
  let toldIndex = -1;
  let duskFrom = 0;
  let duskTo = 0;
  let duskShown = -1;
  const abyss = list.querySelector('.afgrund');
  const post = abyss?.querySelector('.flugt-skilt');
  let fullMax = 0;
  let signP = 0;
  let mouthP = 0;
  let lead = 0;
  let pace = 0;
  let charging = false;
  let entered = false;
  let nextGone = null;
  const barrier = section.querySelector('.gade-sperre');
  let floor = 0;
  let rest = 0;
  let added = 0;
  let harbour = null;

  const low = () => (barrier ? floor : Math.min(0, anchors[0]));
  const high = () => (abyss ? mouthP : Math.max(maxScroll, anchors[last]));
  const soft = () => (abyss ? Math.max(p, signP) : high());
  const beyond = () => p >= signP - 2;
  const camera = q => {
    const gate = anchors[last];
    const start = anchors[0];
    const lean =
      q >= start
        ? Math.max(q, start + rest)
        : floor + rest > 0
          ? ((q - floor) * (start + rest)) / (start - floor)
          : q + rest;
    if (!abyss || q <= gate) return clamp(lean, 0, maxScroll);
    const base = clamp(gate, 0, maxScroll);
    const d = gate - base;
    const t = calm ? 0 : clamp((q - gate) / section.clientWidth, 0, 1);
    return clamp(q - d - (Math.min(d, lead) - d) * t * t * (3 - 2 * t), base, fullMax);
  };
  const nearest = q =>
    anchors.reduce(
      (best, anchor, i) => (Math.abs(anchor - q) < Math.abs(anchors[best] - q) ? i : best),
      0,
    );

  const measure = () => {
    const stripLeft = strip.getBoundingClientRect().left;
    const share = parseFloat(getComputedStyle(section).getPropertyValue('--gaa')) / 100 || 0.3;
    home = section.clientWidth * share;
    added = parseFloat(getComputedStyle(section).getPropertyValue('--mere')) || 0;
    anchors = links.map(stop =>
      Math.round(
        stop.getBoundingClientRect().left -
          stripLeft +
          strip.scrollLeft +
          stop.offsetWidth * doorShare(stop) -
          home,
      ),
    );
    const gaps = anchors
      .slice(1)
      .map((anchor, i) => anchor - anchors[i])
      .sort((a, b) => a - b);
    walk = (gaps[gaps.length >> 1] || 250) * WALK;
    maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
    rest = Math.max(0, home - section.clientWidth / 2);
    if (barrier) {
      const end = barrier.getBoundingClientRect().right - stripLeft + strip.scrollLeft;
      floor = Math.min(anchors[0], Math.round(end + walker.offsetWidth * 0.62 - home));
    }
    fullMax = maxScroll;
    if (abyss) {
      const box = abyss.getBoundingClientRect();
      const castle = abyss.previousElementSibling.getBoundingClientRect();
      const sign = post.getBoundingClientRect();
      const shift = strip.scrollLeft - stripLeft - home;
      maxScroll = Math.max(0, Math.round(fullMax - (box.right - castle.right)));
      signP = Math.round(sign.left + sign.width / 2 + shift);
      mouthP = Math.round(box.left + box.width * 0.912 + shift);
      lead = section.clientWidth * LEAD - home;
    }
    harbour?.measure();
    sx = strip.scrollLeft;
    if (land && dusk) {
      duskFrom = land.getBoundingClientRect().left - stripLeft + strip.scrollLeft - home;
      duskTo = Math.max(duskFrom + 1, anchors[last]);
      duskShown = -1;
    }
    if (friend) {
      const box = friend.getBoundingClientRect();
      const shift = strip.scrollLeft - stripLeft;
      friendSpan = [box.left + shift, box.right + shift];
    }
    npcSpans = npcs.flatMap(npc => {
      const index = links.indexOf(npc.parentElement.querySelector('.uk'));
      if (index < 0) return [];
      const box = npc.getBoundingClientRect();
      const shift = strip.scrollLeft - stripLeft;
      return [{ index, span: [box.left + shift, box.right + shift] }];
    });
  };

  const render = () => {
    const at = sx + ox;
    if (!calm) {
      const gone = sx - added;
      skyline.style.transform = `translate3d(${-gone * 0.28}px,0,0)`;
      if (backRow) backRow.style.transform = `translate3d(${-gone * 0.6}px,0,0)`;
      fore.style.transform = `translate3d(${-gone * 1.35}px,0,0)`;
    }
    harbour?.render(sx);
    if (land && dusk) {
      const t = clamp((at - duskFrom) / (duskTo - duskFrom), 0, 1);
      const deep = abyss ? clamp((at - duskTo) / (mouthP - duskTo), 0, 1) : 0;
      const shade = t * t * (3 - 2 * t) + deep * deep * (3 - 2 * deep);
      if (
        Math.abs(shade - duskShown) > 0.004 ||
        (shade !== duskShown && (shade === 0 || shade === 1 || shade === 2))
      ) {
        duskShown = shade;
        dusk.style.opacity = (Math.min(shade, 1) * 0.82 + Math.max(0, shade - 1) * 0.11).toFixed(3);
        for (const layer of [skyline, backRow]) {
          if (!layer) continue;
          if (shade) layer.style.opacity = (1 - Math.min(shade, 1) * 0.85).toFixed(3);
          else layer.style.removeProperty('opacity');
        }
      }
    }
    if (Math.abs(ox) < 0.5) walker.style.removeProperty('left');
    else walker.style.left = `calc(var(--gaa) + ${ox.toFixed(1)}px)`;
    const i = nearest(at);
    if (i !== current) {
      houses[current]?.classList.remove('taendt');
      current = i;
      houses[i].classList.add('taendt');
      section.dataset.stop = String(i);
      prev.classList.toggle('skjult', i === 0);
      if (abyss) next.setAttribute('aria-label', i === last ? 'Gå videre' : 'Næste hus');
    }
    const gone = abyss ? entered || at >= high() - 1 : i === last;
    if (gone !== nextGone) {
      nextGone = gone;
      next.classList.toggle('skjult', gone);
    }
    if (i !== toldIndex || Math.abs(at - toldP) > 0.5) {
      toldIndex = i;
      toldP = at;
      section.dispatchEvent(new CustomEvent('gade:skridt', { detail: { index: i, p: at, sx } }));
    }
    if (!started) {
      started = true;
      lastP = at;
    } else if (Math.abs(at - lastP) > 0.2) {
      if (!walked) {
        walked = true;
        next.classList.remove('vink');
      }
      if (!calm) {
        walker.classList.add('gaar');
        walker.classList.toggle('baglaens', at < lastP);
        clearTimeout(stopTimer);
        stopTimer = setTimeout(() => walker.classList.remove('gaar'), 170);
      }
      lastP = at;
    }
  };

  const show = () => {
    sx = camera(p);
    ox = p - sx;
    written = sx;
    strip.scrollLeft = sx;
    render();
  };

  const letUp = () => {
    if (!hold) return;
    hold = 0;
    target = clamp(p + v * 0.15, low(), soft());
  };
  const enterMouth = () => {
    if (loop) cancelAnimationFrame(loop);
    loop = 0;
    entered = true;
    hold = 0;
    dragging = false;
    charging = false;
    v = 0;
    p = target = mouthP;
    show();
    section.dispatchEvent(new CustomEvent('gade:mund'));
  };

  const step = now => {
    loop = 0;
    const dt = clamp((now - lastT) / 1000, 0, 0.05);
    lastT = now;
    if (hold && blocked()) letUp();
    if (charging && blocked()) {
      charging = false;
      target = clamp(p + v * 0.1, low(), soft());
    }
    if (abyss) {
      const pushing = hold > 0 || charging || (dragging && target > p + 1);
      const running = pushing && p > mouthP - section.clientWidth * 0.6;
      pace = clamp(pace + (running ? dt / 0.8 : -dt / 0.3), 0, 1);
      if (pace && (hold > 0 || charging || dragging))
        cap = Math.max(cap, walk * (1 + (DASH - 1) * pace));
      walker.classList.toggle('loeber', pace > 0.1);
      if (entered) entered = p >= mouthP - 2;
      else if (p >= mouthP - 1 && !blocked()) return enterMouth();
    }
    if (hold) target = clamp(p + hold * cap, low(), high());
    if (abyss && (hold > 0 || charging)) target = p + cap;
    const k = dragging ? GRIP : SPRING;
    const pull = k * (target - p) - 2 * Math.sqrt(k) * v;
    const braking = v && Math.sign(pull) !== Math.sign(v);
    const limit = (cap / RAMP) * (braking ? 4 : dragging ? 2 : 1);
    v = clamp(v + clamp(pull, -limit, limit) * dt, -cap, cap);
    const moved = p + v * dt;
    p = clamp(moved, low(), high());
    if (p !== moved) v = 0;
    const done = !hold && !dragging && Math.abs(target - p) < 0.5 && Math.abs(v) < 10;
    if (done) {
      p = target;
      v = 0;
      if (pace) {
        pace = 0;
        walker.classList.remove('loeber');
      }
    }
    show();
    if (!done) loop = requestAnimationFrame(step);
  };
  const run = () => {
    if (loop || calm) return;
    lastT = performance.now();
    loop = requestAnimationFrame(step);
  };
  const jumpTo = q => {
    if (loop) cancelAnimationFrame(loop);
    loop = 0;
    hold = 0;
    dragging = false;
    charging = false;
    v = 0;
    p = target = clamp(q, low(), high());
    show();
  };
  const goTo = (i, instant = false) => {
    const q = anchors[clamp(i, 0, last)];
    if (instant || calm) return jumpTo(q);
    hold = 0;
    dragging = false;
    charging = false;
    target = clamp(q, low(), high());
    cap = Math.max(walk, Math.abs(target - p) / RUN);
    run();
  };
  const walkOn = (q, quick = false) => {
    if (calm) return jumpTo(q);
    hold = 0;
    dragging = false;
    charging = false;
    target = clamp(q, low(), high());
    cap = quick ? Math.max(walk, Math.abs(target - p) / RUN) : walk;
    run();
  };
  const runIn = () => {
    if (!abyss || entered || blocked()) return;
    if (calm) {
      jumpTo(mouthP);
      return enterMouth();
    }
    hold = 0;
    dragging = false;
    charging = true;
    target = mouthP;
    cap = Math.max(walk, (signP - p) / RUN);
    run();
  };
  const stepHouse = (direction, near = false, free = true) => {
    const from = !hold && Math.sign(target - p) === direction ? target : p;
    let best = -1;
    anchors.forEach((anchor, n) => {
      if ((anchor - from) * direction > 2 && (best < 0 || (anchor - anchors[best]) * direction < 0))
        best = n;
    });
    if (best < 0 && abyss && direction > 0) {
      if ((near ? p : from) < signP - 2) return walkOn(signP);
      if (!free) return;
      return runIn();
    }
    if (best < 0 && direction < 0 && !near && p > low() + 2) return walkOn(low(), true);
    if (best < 0) return letUp();
    if (calm) return jumpTo(anchors[best]);
    hold = 0;
    dragging = false;
    charging = false;
    target = anchors[best];
    cap = walk;
    run();
  };
  const holdOn = direction => {
    if (calm) return;
    dragging = false;
    charging = false;
    hold = direction;
    cap = walk;
    run();
  };
  const nudge = (delta, free = false) => {
    if (hold || dragging || charging) return;
    cap = walk;
    target = clamp(
      clamp(target + delta, p - walk * 0.35, p + walk * 0.35),
      low(),
      free ? high() : soft(),
    );
    run();
  };
  const grab = () => {
    const moving = Math.abs(v) > 60;
    hold = 0;
    charging = false;
    dragging = true;
    cap = walk;
    v = 0;
    target = grabP = p;
    return moving;
  };
  const dragBy = dx => {
    if (!dragging) return;
    target = clamp(grabP - dx, low(), high());
    run();
  };
  const letGo = speed => {
    if (!dragging) return;
    dragging = false;
    const coast = clamp(-speed, -cap, cap) * COAST;
    target = clamp(
      clamp(target + coast, p - cap * 0.6, p + cap * 0.6),
      low(),
      grabP >= signP - 2 ? high() : soft(),
    );
    run();
  };

  if (!calm) strip.classList.add('styret');
  strip.addEventListener(
    'scroll',
    () => {
      const now = strip.scrollLeft;
      if (Math.abs(now - written) < (calm ? 16 : 1.5)) return;
      sx = written = now;
      p = sx + ox;
      v = 0;
      if (!loop) target = p;
      render();
    },
    { passive: true },
  );

  const stepIn = () => {
    if (current >= 0 && !blocked()) links[current].click();
  };
  setupStreetInput({
    section,
    strip,
    prev,
    next,
    calm,
    blocked,
    bounds: () => [low(), high()],
    position: () => p,
    beyond,
    goTo,
    stepHouse,
    stepIn,
    hold: holdOn,
    release: letUp,
    nudge,
    grab,
    dragBy,
    letGo,
    last,
  });

  list.addEventListener('focusin', event => {
    if (post && event.target === post) {
      if (post.matches(':focus-visible') && !entered) walkOn(signP, true);
      return;
    }
    const link = event.target.closest('.uk');
    const i = links.indexOf(link);
    if (i >= 0 && link.matches(':focus-visible')) goTo(i);
  });
  strip.addEventListener('focusin', event => {
    if (event.target.closest('.by-figurer') && event.target.matches(':focus-visible')) goTo(0);
  });

  const light = i => {
    houses[current]?.classList.remove('taendt');
    current = i;
    houses[i].classList.add('taendt');
  };

  const stamp = setupDoors({
    list,
    links,
    houses,
    blocked,
    calm,
    light,
    goTo,
    current: () => current,
  });
  document.addEventListener('dialogue:open', () => section.classList.add('snakker'));
  document.addEventListener('dialogue:close', () => section.classList.remove('snakker'));

  setupSeason(section);

  const spread = () =>
    capsule &&
    spreadProps({
      section,
      fore,
      walker,
      obstacles: [
        { element: capsule, room: 96 },
        { element: document.querySelector('footer .motto'), room: 96 },
        { element: prev, room: 0 },
        { element: next, room: 0 },
      ],
      anchors: anchors.map(anchor => anchor - (calm ? 0 : added)),
      maxScroll: maxScroll - (calm ? 0 : added),
      home,
      calm,
      friends: [
        ...(friendSpan ? [{ index: links.indexOf(friend), span: friendSpan }] : []),
        ...npcSpans,
      ].map(({ index, span }) => ({
        index,
        span: span.map(edge => edge - (calm ? 0 : added)),
      })),
      views: barrier
        ? [
            {
              scroll: Math.max(0, Math.round(camera(floor))) - (calm ? 0 : added),
              at: floor - (calm ? 0 : added),
            },
          ]
        : [],
    });
  const keepProps = () => {
    spread();
    if (
      fore &&
      ![...fore.children].some(prop => prop.style.display !== 'none' && !prop.matches('.pullert'))
    )
      fore.classList.remove('placeret');
  };
  const place = whenStill(() => {
    const i = current;
    const off = i >= 0 ? (p - anchors[i]) / walk : 0;
    measure();
    keepProps();
    if (i >= 0) jumpTo(anchors[i] + off * walk);
    else render();
  });
  addEventListener('resize', place);
  new ResizeObserver(place).observe(document.querySelector('footer'));
  if (document.fonts?.ready) document.fonts.ready.then(place);
  harbour = setupHarbour({
    section,
    strip,
    walker,
    calm,
    blocked,
    town: {
      floor: () => low(),
      position: () => p,
      place: jumpTo,
      walk: q => walkOn(q, true),
    },
  });
  stamp();
  measure();
  keepProps();
  const spot = savedSpot(last);
  if (spot >= 0) goTo(spot, true);
  else {
    goTo(0, true);
    if (!calm) next.classList.add('vink');
  }
  harbour?.arrive();
  walker.classList.remove('gaar');

  town = {
    walkTo: (i, instant) => goTo(i, instant),
    walkSpeed: () => walk,
    ends: () => [low(), abyss ? signP : high()],
    halt: () => {
      if (calm) return;
      hold = 0;
      dragging = false;
      charging = false;
      target = clamp(p + v * 0.1, low(), soft());
      run();
    },
    currentStop: () => current,
    stopAnchors: () => [...anchors],
    showRooms: () => lightRooms(rooms, calm),
    toHarbour: () => walkOn(low(), true),
  };
  if (abyss)
    setupAbyss({
      section,
      walker,
      post,
      toSign: instant => (instant ? jumpTo(signP) : walkOn(signP, true)),
      runIn,
      gate: () => anchors[last],
      back: spot => {
        entered = spot === 'mouth';
        pace = 0;
        walker.classList.remove('loeber');
        jumpTo(entered ? mouthP : signP);
        walker.classList.remove('baglaens');
      },
      out: seconds => {
        target = signP;
        cap = (mouthP - signP) / seconds;
        run();
      },
    });
  return town;
}
