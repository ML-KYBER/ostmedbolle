import { setupSeason } from './gade-season.js';
import { spreadProps } from './gade-props.js';
import { setupStreetInput } from './gade-input.js';
import { savedSpot } from './gade-store.js';
import { setupDoors } from './gade-doors.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(hover: none) and (pointer: coarse)');
const DOOR = 0.8125;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const doorShare = stop =>
  stop.classList.contains('hus') ? DOOR : stop.classList.contains('park-ven') ? 1.52 : 0.5;

let town = null;

export const walkTo = index => town?.walkTo(index);
export const currentStop = () => (town ? town.currentStop() : -1);
export const stopAnchors = () => (town ? town.stopAnchors() : []);
export const showRooms = () => (town ? town.showRooms() : Promise.resolve());

const busyTown = section =>
  section.closest('[inert]') ||
  section.classList.contains('snakker') ||
  section.classList.contains('spil-kort') ||
  document.querySelector('.dialogue') ||
  document.querySelector('dialog:modal') ||
  ['velkomst', 'kort', 'playing', 'in-space', 'privat-ind'].some(name =>
    document.documentElement.classList.contains(name),
  );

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
  const rooms = links.filter(stop => stop.classList.contains('sal'));
  const last = links.length - 1;
  const walker = section.querySelector('.bollenaut');
  const prev = section.querySelector('.gade-pil.venstre');
  const next = section.querySelector('.gade-pil.hoejre');
  const skyline = section.querySelector('.gade-skyline');
  const fore = section.querySelector('.gade-forgrund');
  const capsule = document.querySelector('footer .mini');
  const friend = list.querySelector('.park-ven');
  const land = list.querySelector('.skygge');
  const dusk = section.querySelector('.skumring');
  let friendSpan = null;
  const calm = reduced.matches;
  const blocked = () => busyTown(section);
  let anchors = [];
  let maxScroll = 0;
  let home = 0;
  let current = -1;
  let sx = 0;
  let ox = 0;
  let targetP = 0;
  let targetOx = 0;
  let drive = false;
  let written = -1;
  let lastP = 0;
  let started = false;
  let loop = 0;
  let stopTimer = 0;
  let settleTimer = 0;
  let touching = false;
  let fellBack = -1;
  let walked = false;
  let toldP = NaN;
  let toldIndex = -1;
  let duskFrom = 0;
  let duskTo = 0;
  let duskShown = -1;
  let glide = null;

  const position = () => (drive ? targetP : sx + ox);
  const nearest = p =>
    anchors.reduce(
      (best, anchor, i) => (Math.abs(anchor - p) < Math.abs(anchors[best] - p) ? i : best),
      0,
    );

  const measure = () => {
    const stripLeft = strip.getBoundingClientRect().left;
    const share = parseFloat(getComputedStyle(section).getPropertyValue('--gaa')) / 100 || 0.3;
    home = section.clientWidth * share;
    anchors = links.map(stop =>
      Math.round(
        stop.getBoundingClientRect().left -
          stripLeft +
          strip.scrollLeft +
          stop.offsetWidth * doorShare(stop) -
          home,
      ),
    );
    maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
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
  };

  const render = () => {
    const p = sx + ox;
    if (!calm) {
      skyline.style.transform = `translate3d(${-sx * 0.28}px,0,0)`;
      fore.style.transform = `translate3d(${-sx * 1.35}px,0,0)`;
    }
    if (land && dusk) {
      const t = clamp((p - duskFrom) / (duskTo - duskFrom), 0, 1);
      const shade = t * t * (3 - 2 * t);
      if (
        Math.abs(shade - duskShown) > 0.004 ||
        (shade !== duskShown && (shade === 0 || shade === 1))
      ) {
        duskShown = shade;
        dusk.style.opacity = (shade * 0.82).toFixed(3);
        if (shade) skyline.style.opacity = (1 - shade * 0.85).toFixed(3);
        else skyline.style.removeProperty('opacity');
      }
    }
    if (Math.abs(ox) < 0.5) walker.style.removeProperty('left');
    else walker.style.left = `calc(var(--gaa) + ${ox.toFixed(1)}px)`;
    const i = nearest(p);
    if (i !== current) {
      houses[current]?.classList.remove('taendt');
      current = i;
      houses[i].classList.add('taendt');
      section.dataset.stop = String(i);
      prev.classList.toggle('skjult', i === 0);
      next.classList.toggle('skjult', i === last);
    }
    if (i !== toldIndex || Math.abs(p - toldP) > 0.5) {
      toldIndex = i;
      toldP = p;
      section.dispatchEvent(new CustomEvent('gade:skridt', { detail: { index: i, p } }));
    }
    if (!started) {
      started = true;
      lastP = p;
    } else if (Math.abs(p - lastP) > 0.2) {
      if (!walked) {
        walked = true;
        next.classList.remove('vink');
      }
      if (!calm) {
        walker.classList.add('gaar');
        walker.classList.toggle('baglaens', p < lastP);
        clearTimeout(stopTimer);
        stopTimer = setTimeout(() => walker.classList.remove('gaar'), 170);
      }
      lastP = p;
    }
  };

  const ease = (from, to) => {
    const d = to - from;
    return Math.abs(d) < 0.6 ? to : from + Math.sign(d) * Math.max(1, Math.abs(d) * 0.13);
  };
  const step = () => {
    loop = 0;
    let done;
    if (drive) {
      let p = ease(sx + ox, targetP);
      if (glide) {
        const t = Math.min(1, (performance.now() - glide.start) / glide.span);
        p =
          t === 1
            ? targetP
            : glide.from + (targetP - glide.from) * (0.5 - Math.cos(Math.PI * t) / 2);
        if (t === 1) glide = null;
      }
      done = p === targetP;
      sx = clamp(p, 0, maxScroll);
      ox = p - sx;
      written = sx;
      strip.scrollLeft = sx;
    } else {
      ox = ease(ox, targetOx);
      done = ox === targetOx;
    }
    render();
    if (!done) loop = requestAnimationFrame(step);
    else {
      drive = false;
      strip.classList.remove('styret');
    }
  };
  const run = () => {
    if (!loop) loop = requestAnimationFrame(step);
  };
  const driveTo = (p, instant = false) => {
    const from = sx + ox;
    targetP = Math.round(clamp(p, Math.min(0, anchors[0]), Math.max(maxScroll, anchors[last])));
    const crossing =
      land &&
      last > 0 &&
      Math.min(from, targetP) >= anchors[last - 1] - 1 &&
      Math.abs(targetP - from) > 40;
    glide =
      crossing && !instant && !calm
        ? {
            from,
            start: performance.now(),
            span: clamp(Math.abs(targetP - from) / 0.6, 1100, 2000),
          }
        : null;
    drive = true;
    written = strip.scrollLeft;
    if (coarse.matches) strip.classList.add('styret');
    if (instant || calm) {
      if (loop) cancelAnimationFrame(loop);
      loop = 0;
      sx = clamp(targetP, 0, maxScroll);
      ox = targetP - sx;
      written = sx;
      strip.scrollLeft = sx;
      drive = false;
      render();
      strip.classList.remove('styret');
      return;
    }
    run();
  };
  const goTo = (i, instant = false) => driveTo(anchors[clamp(i, 0, last)], instant);
  const stepHouse = direction => goTo(nearest(position()) + direction);
  const settle = () => {
    if (touching) return;
    const i = nearest(sx + ox);
    const offset = anchors[i] - sx;
    const half = walker.getBoundingClientRect().width / 2;
    const lo = half - home;
    const hi = strip.clientWidth - half - home;
    if (coarse.matches && ((offset >= lo && offset <= hi) || i === fellBack)) {
      fellBack = -1;
      targetOx = clamp(offset, lo, hi);
      run();
    } else {
      fellBack = coarse.matches ? i : -1;
      goTo(i);
    }
  };

  strip.addEventListener(
    'scroll',
    () => {
      const now = strip.scrollLeft;
      if (!touching && Math.abs(now - written) < 1.5) {
        sx = now;
        return;
      }
      drive = false;
      glide = null;
      strip.classList.remove('styret');
      sx = now;
      targetOx = 0;
      render();
      run();
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 180);
    },
    { passive: true },
  );
  strip.addEventListener(
    'touchstart',
    () => {
      touching = true;
      fellBack = -1;
    },
    { passive: true },
  );
  const released = () => {
    touching = false;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 240);
  };
  strip.addEventListener('touchend', released, { passive: true });
  strip.addEventListener('touchcancel', released, { passive: true });

  const stepIn = () => {
    if (current >= 0 && !blocked()) links[current].click();
  };
  setupStreetInput({
    section,
    prev,
    next,
    calm,
    coarse,
    blocked,
    last,
    anchors: () => anchors,
    position,
    targetP: () => targetP,
    nearest,
    goTo,
    driveTo,
    stepHouse,
    stepIn,
  });

  list.addEventListener('focusin', event => {
    const link = event.target.closest('.uk');
    const i = links.indexOf(link);
    if (i >= 0 && link.matches(':focus-visible')) goTo(i);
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
      anchors,
      maxScroll,
      home,
      calm,
      friends: friendSpan ? [{ index: links.indexOf(friend), span: friendSpan }] : [],
    });
  const place = () => {
    measure();
    spread();
    if (current >= 0) goTo(current, true);
    else render();
  };
  addEventListener('resize', place);
  new ResizeObserver(place).observe(document.querySelector('footer'));
  if (document.fonts?.ready) document.fonts.ready.then(place);
  stamp();
  measure();
  spread();
  const spot = savedSpot(last);
  if (spot >= 0) goTo(spot, true);
  else {
    goTo(0, true);
    if (!calm) next.classList.add('vink');
  }
  walker.classList.remove('gaar');

  town = {
    walkTo: i => goTo(i),
    currentStop: () => current,
    stopAnchors: () => [...anchors],
    showRooms: () => lightRooms(rooms, calm),
  };
  return town;
}
