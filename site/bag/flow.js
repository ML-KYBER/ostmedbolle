import { giveFocus, openedByKeyboard } from '../assets/js/core/quiet-focus.js';
import { twoFrames } from '../assets/js/core/timing.js';
import { byId } from '../assets/js/core/elements.js';
import { createBagSound } from './sound/sound.js';
import { REACTION_LINES, STEP_LINES, reactionFor } from './baker/lines.js';
import { createVoice } from './baker/voice.js';
import { DEFAULTS } from './bake/options.js';
import { normalize } from './bake/rules.js';
import { PLATE_DAWN, createDawn, stepDawn } from './opening/dawn.js';
import { describeBun } from './describe.js';
import { createPanel } from './flow-panel.js';
import { createGestureHolder } from './steps/gesture-holder.js';
import { STEPS } from './steps/list.js';

export const BAKER_NAME = 'Bagermester Skorpe';

const SETTLE_MS = 500;
const LINE_DELAY_MS = 1100;
const STILL_LINE_DELAY_MS = 300;

const createContext = ({ state, step, refs, panel, display, sound, voice, label, ...room }) => {
  const react = () => {
    if (STEPS[state.index] !== step) return;
    const key = reactionFor(step.id, state.bake, state.picked);
    if (key) voice.say(REACTION_LINES[key], 1);
  };
  return {
    get stage() {
      return state.stage;
    },
    people: room.people,
    still: room.still,
    dawn: room.dawn,
    panel: refs.krop,
    picked: state.picked,
    get bake() {
      return state.bake;
    },
    set: patch => {
      state.bake = normalize({ ...state.bake, ...patch });
      for (const key of Object.keys(patch)) state.picked.add(key);
      display.show(state.bake, step.made);
      label(step.made);
      state.sync?.(state.bake);
      clearTimeout(state.settleTimer);
      state.settleTimer = setTimeout(react, SETTLE_MS);
    },
    done: () => {
      state.completed.add(step.id);
      if (STEPS[state.index] === step) panel.mark(state.index, state.completed);
    },
    cue: sound.cue,
    say: text => voice.say(text, 1),
    hint: text => (refs.hint.textContent = text),
  };
};

export const createFlow = ({ refs, display, stage, people, still }) => {
  const dawn = createDawn(display.dawn, still);
  const sound = createBagSound(byId('lyd'));
  const voice = createVoice({
    bubble: byId('skorpe'),
    text: byId('skorpe-tekst'),
    live: byId('skorpe-sr'),
    onShow: () => sound.cue('line'),
  });
  const bunText = byId('bolle-tekst');
  const panel = createPanel(refs);
  const gestures = createGestureHolder();
  const hooks = { finish: null };
  const state = {
    stage,
    bake: normalize(DEFAULTS),
    picked: new Set(),
    completed: new Set(),
    index: -1,
    sync: null,
    settleTimer: 0,
    lineTimer: 0,
  };

  const label = made => (bunText.textContent = describeBun(state.bake, made));

  const leave = () => {
    clearTimeout(state.settleTimer);
    clearTimeout(state.lineTimer);
    gestures.clear();
    sound.stop();
    voice.clear();
    state.sync = null;
    panel.clear();
    state.stage?.set.heat(0);
    state.stage?.set.pan(0);
  };

  const look = (view, isOpening) => {
    if (!isOpening) return display.view(view);
    const mine = gestures.visit;
    twoFrames().then(() => {
      if (mine === gestures.visit) display.view(view);
    });
  };

  const enter = (index, byKeyboard = false) => {
    leave();
    state.index = index;
    const step = STEPS[index];
    const isOpening = refs.root.dataset.fase === 'aaben';
    panel.phase('trin');
    panel.title(index);
    display.show(state.bake, step.made);
    look(step.view, isOpening);
    dawn.to(stepDawn(index, state.bake.proof));
    label(step.made);
    const ctx = createContext({
      state,
      step,
      refs,
      panel,
      display,
      sound,
      voice,
      label,
      people,
      still,
      dawn,
    });
    state.sync = step.controls(ctx) ?? null;
    panel.mark(index, state.completed);
    people?.baker('idle');
    people?.apprentice('idle');
    giveFocus(refs.titel, byKeyboard);
    sound.cue('step');
    const delay = still ? STILL_LINE_DELAY_MS : LINE_DELAY_MS;
    state.lineTimer = setTimeout(() => voice.say(STEP_LINES[step.id]), delay);
    gestures.mount(ctx, step.id);
  };

  const go = (delta, event) => {
    const byKeyboard = openedByKeyboard(event.currentTarget);
    const next = state.index + delta;
    if (next < 0) return;
    if (next < STEPS.length) return enter(next, byKeyboard);
    leave();
    hooks.finish();
  };

  const reset = () => {
    leave();
    state.bake = normalize(DEFAULTS);
    state.picked = new Set();
    state.completed = new Set();
    state.index = -1;
    dawn.jump(0);
    display.show(state.bake, 'dough', { instant: true });
    label('dough');
  };

  refs.tilbage.addEventListener('click', event => go(-1, event));
  refs.naeste.addEventListener('click', event => {
    if (!refs.naeste.disabled) go(1, event);
  });

  return {
    hooks,
    dawn,
    sound,
    voice,
    ownHash: '',
    phase: panel.phase,
    lockScroll: panel.lockScroll,
    enter,
    reset,
    resume: saved => {
      reset();
      state.bake = normalize(saved);
      state.picked = new Set(Object.keys(DEFAULTS));
      state.completed = new Set(STEPS.map(step => step.id));
      enter(0);
    },
    useDrawn: () => {
      gestures.clear();
      state.stage = null;
    },
    label,
    plateDawn: () => dawn.to(PLATE_DAWN),
    get bake() {
      return state.bake;
    },
    set bake(value) {
      state.bake = normalize(value);
    },
  };
};
