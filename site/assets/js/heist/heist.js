import { ASSET_VERSION } from '../core/config.js';
import { cheeseBank, spendCheese } from '../cheese/bank.js';
import { halt, streetEnds, walkSpeed, walkTo } from '../street/street.js';
import { borrowHat } from '../kiosk/hats.js';
import { sound } from '../core/sound.js';
import { COPTER, createChase, refit, step } from './chase.js';
import { createView, make } from './view.js';
import { showArrest, verdict } from './arrest.js';
import { setPolice } from '../flugt/police.js';
import { watchCave } from './cave.js';

const SPRITE = `assets/heist.svg?v=${ASSET_VERSION}`;
const STYLE = `assets/css/heist.css?v=${ASSET_VERSION}`;
const LOAD_MS = 6000;
const CARD_MS = 340;
const SIREN_GAP = 7;
const root = document.documentElement;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const frames = () =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

let running = false;

const loadStyle = () =>
  new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = STYLE;
    const fail = () => {
      link.remove();
      reject(new Error('style'));
    };
    const timer = setTimeout(fail, LOAD_MS);
    link.onload = () => {
      clearTimeout(timer);
      resolve(link);
    };
    link.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    document.head.append(link);
  });

const loadSprite = async () => {
  const answer = await fetch(SPRITE, { signal: AbortSignal.timeout(LOAD_MS) });
  if (!answer.ok || !(await answer.text()).includes('id="politibil"')) throw new Error('sprite');
};

const play = {
  crown: () => {
    sound.tone('triangle', 880, 660, 0.16, 0.12);
    sound.tone('sine', 1320, 1180, 0.22, 0.07, 0.05);
  },
  siren: () => {
    for (const at of [0, 0.62]) {
      sound.tone('triangle', 560, 760, 0.3, 0.05, at);
      sound.tone('triangle', 760, 560, 0.3, 0.05, at + 0.3);
    }
  },
  rotor: () => {
    for (let n = 0; n < 9; n++)
      sound.hiss(0.07, 240, 0.8, 0.16 - Math.abs(n - 4) * 0.025, n * 0.12, 'lowpass');
  },
  serious: () => {
    sound.tone('sine', 123, 82, 0.9, 0.24);
    sound.tone('triangle', 185, 123, 0.7, 0.07);
  },
  thud: () => {
    sound.hiss(0.35, 260, 0.6, 0.5, 0, 'lowpass');
    sound.tone('sine', 130, 42, 0.45, 0.4);
  },
};
const hear = name => sound.live && play[name]();

const begin = (ctx, link) => {
  const { section, strip, walker, frame, busy, calm, jump } = ctx;
  const still = calm.matches;
  const stops = [...section.querySelectorAll('.univers-kort .uk')];
  const mail = document.querySelector('#nyhed');
  const shop = document.querySelector('#kiosk');
  const stop = new AbortController();
  const { signal } = stop;
  const said = make('p', 'jagt-sagt');
  said.setAttribute('role', 'status');
  const heard = make('p', 'jagt-sagt');
  heard.setAttribute('role', 'status');
  const view = createView({ section, strip, walker, sprite: SPRITE, still });
  let state = null;
  let p = 0;
  let sx = 0;
  let resizing = false;
  let quiet = false;
  let siren = -SIREN_GAP;
  let rotor = false;
  let over = false;
  let seenP = 0;
  let cave = null;

  const tell = text => {
    said.textContent = text;
  };

  const reset = () => {
    over = true;
    stop.abort();
    view.dispose();
    said.remove();
    heard.remove();
    setPolice(false);
    root.classList.remove('jagt');
    section.classList.remove('jagt-stille');
    walker.classList.remove('krone-falder');
    borrowHat(null);
  };

  const measure = () => {
    const size = view.measure();
    p = size.p;
    sx = strip.scrollLeft;
    const [low, high] = streetEnds();
    return {
      low,
      high,
      pace: walkSpeed(),
      unit: size.unit,
      view: [size.home / size.unit, (size.width - size.home) / size.unit],
    };
  };

  const arrest = async () => {
    const bank = cheeseBank();
    const lines = verdict(Math.floor(state.t), bank > 0);
    halt();
    const rest = Math.min(state.high, Math.max(state.low, p + state.speed * 0.1));
    root.classList.add('snuppet');
    hear('thud');
    tell(`Snuppet! ${lines.join(' ')}`);
    try {
      await showArrest({
        section,
        lines,
        still,
        enter: () => view.officers(rest),
        reset: () => {
          reset();
          walkTo(0, true);
          walker.classList.remove('gaar', 'loeber', 'baglaens');
          root.classList.remove('snuppet');
          setTimeout(() => spendCheese(cheeseBank(), 'kaution'), still ? 0 : 380);
        },
      });
    } finally {
      root.classList.remove('snuppet');
      link.remove();
      running = false;
    }
  };

  const react = event => {
    if (event === 'stjerne') {
      view.star(state.stars, state.hunting || state.stars > 3);
      if (state.stars > 1) tell(`Efterlyst: ${state.stars} stjerner`);
    } else if (event === 'bil') {
      if (still) return;
      if (state.t - siren > SIREN_GAP) {
        siren = state.t;
        hear('siren');
      }
    } else if (event === 'alvor') {
      view.star(state.stars, true);
      view.say('Nu mener de det.');
      hear('serious');
    } else if (event === 'omringet') view.say('Nu er du omringet.', 4200);
  };

  const covered = () =>
    document.hidden ||
    resizing ||
    busy() ||
    !shop.hidden ||
    (!mail.hidden && !mail.classList.contains('vent'));

  const caveArrest = async () => {
    over = true;
    const lines = verdict(Math.floor(state.t), cheeseBank() > 0);
    hear('thud');
    heard.textContent = `Snuppet! ${lines.join(' ')}`;
    try {
      await showArrest({
        section,
        lines,
        still,
        enter: () => {},
        reset: () => {
          reset();
          spendCheese(cheeseBank(), 'kaution');
        },
      });
    } finally {
      link.remove();
      running = false;
    }
  };

  const giveUp = () => {
    if (over) return;
    over = true;
    quiet = false;
    section.classList.remove('jagt-stille');
    arrest();
  };

  const task = dt => {
    if (over) return false;
    if (cave.away) {
      if (cave.running()) state.t += dt;
      return true;
    }
    const now = covered();
    if (now !== quiet) {
      quiet = now;
      section.classList.toggle('jagt-stille', quiet);
      if (!quiet && document.activeElement?.matches('.stille')) document.activeElement.blur();
    }
    if (quiet) return true;
    const before = state.cars.length;
    step(state, dt, { p, height: jump.height() });
    for (const event of state.events.splice(0)) react(event);
    if (!still && !rotor && state.t >= COPTER) {
      rotor = true;
      hear('rotor');
    }
    view.render(state, dt, p, sx);
    if (still && (state.cars.length > before || Math.abs(p - seenP) > 1)) view.fadeCars();
    seenP = p;
    if (!state.caught) return true;
    over = true;
    arrest();
    return false;
  };

  const closed = event => {
    const target = event.target instanceof Element ? event.target : null;
    const thing = target?.closest('.uk, .npc, .by-figurer *');
    if (!thing) return;
    if (event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.detail > 0) document.activeElement?.blur();
    const stopHere = thing.matches('.uk') ? thing : thing.closest('li')?.querySelector('.uk');
    walkTo(Math.max(0, stops.indexOf(stopHere)));
    view.say('Lukket for kronetyve.');
    tell('Lukket for kronetyve.');
  };

  let turned = 0;
  const resized = async () => {
    const mine = ++turned;
    resizing = true;
    section.classList.add('jagt-skjult');
    await frames();
    if (mine !== turned) return;
    section.classList.remove('jagt-skjult');
    resizing = false;
    if (over) return;
    const next = measure();
    refit(state, next, p);
  };

  root.classList.add('jagt');
  try {
    section.append(said);
    document.body.append(heard);
    view.show();
    state = createChase({ ...measure(), still });
    seenP = p;
    section.addEventListener(
      'gade:skridt',
      event => {
        p = event.detail.p;
        sx = event.detail.sx;
      },
      { signal },
    );
    strip.addEventListener('click', closed, { capture: true, signal });
    cave = watchCave({
      signal,
      still,
      voice: heard,
      siren: () => hear('siren'),
      caught: caveArrest,
      gaveUp: giveUp,
    });
    addEventListener('resize', resized, { capture: true, signal });
    if (!still) walker.classList.add('krone-falder');
    borrowHat('krone');
    setTimeout(() => over || hear('crown'), still ? 0 : 430);
    setTimeout(() => walker.classList.remove('krone-falder'), 900);
    view.say('Løb! Politiet er på vej.', 4200);
    tell('Du har stjålet kronen. Løb! Politiet er på vej.');
    frame.add(task);
  } catch (error) {
    reset();
    throw error;
  }
};

export async function startHeist(ctx) {
  if (running) return;
  running = true;
  const style = loadStyle();
  try {
    const [link] = await Promise.all([style, loadSprite(), wait(CARD_MS)]);
    if (ctx.busy() || !document.querySelector('#kiosk').hidden) throw new Error('busy');
    begin(ctx, link);
  } catch (error) {
    style.then(link => link.remove()).catch(() => {});
    running = false;
  }
}
