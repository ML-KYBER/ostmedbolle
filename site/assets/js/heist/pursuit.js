import { cheeseBank, spendCheese } from '../cheese/bank.js';
import { clamp } from '../core/utils.js';
import { setPolice } from '../flugt/police.js';
import { borrowHat } from '../kiosk/hats.js';
import { halt, streetEnds, walkSpeed, walkTo } from '../street/street.js';
import { showArrest, verdict } from './arrest.js';
import { watchCave } from './cave.js';
import { COPTER, createChase, refit, step } from './chase.js';
import { hear } from './sounds.js';
import { createView, make } from './view.js';

const SIREN_GAP = 7;
const root = document.documentElement;
const twoFrames = () =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

const statusLine = () => {
  const line = make('p', 'jagt-sagt');
  line.setAttribute('role', 'status');
  return line;
};

const createVoices = section => {
  const street = statusLine();
  const cave = statusLine();
  return {
    cave,
    tell(text) {
      street.textContent = text;
    },
    show() {
      section.append(street);
      document.body.append(cave);
    },
    remove() {
      street.remove();
      cave.remove();
    },
  };
};

const createQuiet = (section, busy, run) => {
  const mail = document.querySelector('#nyhed');
  const shop = document.querySelector('#kiosk');
  const covered = () =>
    document.hidden ||
    run.resizing ||
    busy() ||
    !shop.hidden ||
    (!mail.hidden && !mail.classList.contains('vent'));
  return () => {
    const now = covered();
    if (now === run.quiet) return;
    run.quiet = now;
    section.classList.toggle('jagt-stille', now);
    if (!now && document.activeElement?.matches('.stille')) document.activeElement.blur();
  };
};

const createReactions = (view, voices, still) => {
  let siren = -SIREN_GAP;
  let rotor = false;
  const reactions = {
    stjerne({ stars, hunting }) {
      view.star(stars, hunting || stars > 3);
      if (stars > 1) voices.tell(`Efterlyst: ${stars} stjerner`);
    },
    bil({ t }) {
      if (still || t - siren <= SIREN_GAP) return;
      siren = t;
      hear('siren');
    },
    alvor({ stars }) {
      view.star(stars, true);
      view.say('Nu mener de det.');
      hear('serious');
    },
    omringet() {
      view.say('Nu er du omringet.', 4200);
    },
  };
  return state => {
    for (const event of state.events.splice(0)) reactions[event](state);
    if (still || rotor || state.t < COPTER) return;
    rotor = true;
    hear('rotor');
  };
};

const payBail = () => spendCheese(cheeseBank(), 'kaution');

const dropCrown = (walker, still, run) => {
  if (!still) walker.classList.add('krone-falder');
  borrowHat('krone');
  setTimeout(() => run.over || hear('crown'), still ? 0 : 430);
  setTimeout(() => walker.classList.remove('krone-falder'), 900);
};

export const beginPursuit = (ctx, sprite, finish) => {
  const { section, strip, walker, frame, busy, calm, jump } = ctx;
  const still = calm.matches;
  const stops = [...section.querySelectorAll('.univers-kort .uk')];
  const listeners = new AbortController();
  const { signal } = listeners;
  const voices = createVoices(section);
  const view = createView({ section, strip, walker, sprite, still });
  const runner = { at: 0, scroll: 0, before: 0 };
  const run = { over: false, quiet: false, resizing: false, turns: 0 };
  const react = createReactions(view, voices, still);
  const keepQuiet = createQuiet(section, busy, run);
  let state = null;
  let cave = null;

  const reset = () => {
    run.over = true;
    listeners.abort();
    view.dispose();
    voices.remove();
    setPolice(false);
    root.classList.remove('jagt');
    section.classList.remove('jagt-stille');
    walker.classList.remove('krone-falder');
    borrowHat(null);
  };

  const measure = () => {
    const { p, home, width, unit } = view.measure();
    runner.at = p;
    runner.scroll = strip.scrollLeft;
    const [low, high] = streetEnds();
    return { low, high, pace: walkSpeed(), unit, view: [home / unit, (width - home) / unit] };
  };

  const sentence = () => verdict(Math.floor(state.t), cheeseBank() > 0);

  const arrestInStreet = async () => {
    const lines = sentence();
    halt();
    const rest = clamp(runner.at + state.speed * 0.1, state.low, state.high);
    root.classList.add('snuppet');
    hear('thud');
    voices.tell(`Snuppet! ${lines.join(' ')}`);
    const wakeUp = () => {
      reset();
      walkTo(0, true);
      walker.classList.remove('gaar', 'loeber', 'baglaens');
      root.classList.remove('snuppet');
      setTimeout(payBail, still ? 0 : 380);
    };
    try {
      const enter = () => view.officers(rest);
      await showArrest({ section, lines, still, enter, reset: wakeUp });
    } finally {
      root.classList.remove('snuppet');
      finish();
    }
  };

  const arrestInCave = async () => {
    run.over = true;
    const lines = sentence();
    hear('thud');
    voices.cave.textContent = `Snuppet! ${lines.join(' ')}`;
    const wakeUp = () => {
      reset();
      payBail();
    };
    try {
      await showArrest({ section, lines, still, enter: () => {}, reset: wakeUp });
    } finally {
      finish();
    }
  };

  const giveUp = () => {
    if (run.over) return;
    run.over = true;
    run.quiet = false;
    section.classList.remove('jagt-stille');
    arrestInStreet();
  };

  const chaseOn = dt => {
    const before = state.cars.length;
    step(state, dt, { p: runner.at, height: jump.height() });
    react(state);
    view.render(state, dt, runner.at, runner.scroll);
    const moved = Math.abs(runner.at - runner.before) > 1;
    if (still && (state.cars.length > before || moved)) view.fadeCars();
    runner.before = runner.at;
  };

  const task = dt => {
    if (run.over) return false;
    if (cave.away) {
      if (cave.running()) state.t += dt;
      return true;
    }
    keepQuiet();
    if (run.quiet) return true;
    chaseOn(dt);
    if (!state.caught) return true;
    run.over = true;
    arrestInStreet();
    return false;
  };

  const refuseThief = event => {
    const target = event.target instanceof Element ? event.target : null;
    const thing = target?.closest('.uk, .npc, .by-figurer *');
    if (!thing || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.detail > 0) document.activeElement?.blur();
    const house = thing.matches('.uk') ? thing : thing.closest('li')?.querySelector('.uk');
    walkTo(Math.max(0, stops.indexOf(house)));
    view.say('Lukket for kronetyve.');
    voices.tell('Lukket for kronetyve.');
  };

  const resized = async () => {
    const mine = ++run.turns;
    run.resizing = true;
    section.classList.add('jagt-skjult');
    await twoFrames();
    if (mine !== run.turns) return;
    section.classList.remove('jagt-skjult');
    run.resizing = false;
    if (run.over) return;
    refit(state, measure(), runner.at);
  };

  const followRunner = ({ detail }) => {
    runner.at = detail.p;
    runner.scroll = detail.sx;
  };

  const listen = () => {
    section.addEventListener('gade:skridt', followRunner, { signal });
    strip.addEventListener('click', refuseThief, { capture: true, signal });
    cave = watchCave({
      signal,
      still,
      voice: voices.cave,
      siren: () => hear('siren'),
      caught: arrestInCave,
      gaveUp: giveUp,
    });
    addEventListener('resize', resized, { capture: true, signal });
  };

  root.classList.add('jagt');
  try {
    voices.show();
    view.show();
    state = createChase({ ...measure(), still });
    runner.before = runner.at;
    listen();
    dropCrown(walker, still, run);
    view.say('Løb! Politiet er på vej.', 4200);
    voices.tell('Du har stjålet kronen. Løb! Politiet er på vej.');
    frame.add(task);
  } catch (error) {
    reset();
    throw error;
  }
};
