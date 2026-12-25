import { fadeWhenScrolls } from '../assets/js/core/scroll-fade.js';
import { giveFocus, openedByKeyboard } from '../assets/js/core/quiet-focus.js';
import { wornHat } from '../assets/js/kiosk/hats.js';
import { createBagSound } from './sound/sound.js';
import { REACTION_LINES, STEP_LINES, reactionFor } from './baker/lines.js';
import { createVoice } from './baker/voice.js';
import { DEFAULTS } from './bake/options.js';
import { normalize } from './bake/rules.js';
import { PLATE_DAWN, STEP_DAWN, createDawn } from './opening/dawn.js';
import { describeBun } from './describe.js';
import { byId, el, frames } from './dom.js';
import { STEPS, loadGesture } from './steps/list.js';

export const BAKER_NAME = 'Bagermester Skorpe';

const SETTLE_MS = 500;
const LINE_DELAY_MS = 1100;

export const createFlow = ({ refs, display, stage: first, people, still }) => {
  const dawn = createDawn(display.set.dawn, still);
  const sound = createBagSound(byId('lyd'));
  const voice = createVoice({
    bubble: byId('skorpe'),
    text: byId('skorpe-tekst'),
    live: byId('skorpe-sr'),
    onShow: () => sound.cue('line'),
  });
  const bunText = byId('bolle-tekst');
  let stage = first,
    bake = normalize(DEFAULTS),
    picked = new Set(),
    completed = new Set(),
    index = -1,
    teardown = null,
    sync = null,
    token = 0,
    settleTimer = 0,
    lineTimer = 0;
  const hooks = { finish: null };

  const phase = name => {
    refs.root.dataset.fase = name;
    refs.aaben.hidden = name !== 'aaben';
    refs.trin.hidden = name !== 'trin';
    refs.dom.hidden = name !== 'dom';
    document.documentElement.classList.toggle('bager', name !== 'dom');
    if (name !== 'dom') scrollTo(0, 0);
  };

  const lockScroll = on => document.documentElement.classList.toggle('bager', on);

  const label = made => (bunText.textContent = describeBun(bake, made));

  const dots = () => {
    [...refs.prikker.children].forEach((dot, i) => {
      if (i === index) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
      dot.classList.toggle('klar', completed.has(STEPS[i].id) && i !== index);
    });
  };

  const nav = () => {
    refs.tilbage.disabled = index <= 0;
    refs.naeste.disabled = !completed.has(STEPS[index].id);
    refs.naeste.textContent = index === STEPS.length - 1 ? 'Se dommen' : 'Næste';
  };

  const settle = step => {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (STEPS[index] !== step) return;
      const key = reactionFor(step.id, bake, picked);
      if (key) voice.say(REACTION_LINES[key], 1);
    }, SETTLE_MS);
  };

  const makeContext = step => {
    const ctx = {
      get stage() {
        return stage;
      },
      people,
      still,
      panel: refs.krop,
      picked,
      get bake() {
        return bake;
      },
      set: patch => {
        bake = normalize({ ...bake, ...patch });
        for (const key of Object.keys(patch)) picked.add(key);
        display.show(bake, step.made);
        label(step.made);
        sync?.(bake);
        settle(step);
      },
      done: () => {
        completed.add(step.id);
        if (STEPS[index] === step) {
          nav();
          dots();
        }
      },
      cue: sound.cue,
      say: text => voice.say(text, 1),
      hint: text => (refs.hint.textContent = text),
    };
    return ctx;
  };

  const leave = () => {
    token++;
    clearTimeout(settleTimer);
    clearTimeout(lineTimer);
    teardown?.();
    teardown = null;
    sound.stop();
    voice.clear();
    sync = null;
    refs.krop.replaceChildren();
    refs.hint.textContent = '';
    stage?.set.heat(0);
    stage?.set.pan(0);
  };

  const enter = async (next, byKeyboard = false) => {
    leave();
    const mine = token;
    index = next;
    const step = STEPS[next];
    const opening = refs.root.dataset.fase === 'aaben';
    phase('trin');
    refs.root.dataset.trin = step.id;
    refs.titel.textContent = step.title;
    refs.taeller.textContent = `${step.title}, trin ${next + 1} af ${STEPS.length}`;
    display.show(bake, step.made);
    if (opening)
      frames().then(() => {
        if (mine === token) display.view(step.view);
      });
    else display.view(step.view);
    dawn.to(STEP_DAWN[next]);
    label(step.made);
    const ctx = makeContext(step);
    sync = step.controls(ctx) ?? null;
    nav();
    dots();
    people?.baker('idle');
    people?.apprentice(wornHat(), 'idle');
    giveFocus(refs.titel, byKeyboard);
    sound.cue('step');
    lineTimer = setTimeout(() => voice.say(STEP_LINES[step.id]), still ? 300 : LINE_DELAY_MS);
    const gesture = stage ? await loadGesture(step.id) : null;
    if (mine !== token || !gesture?.mount) return;
    const undo = gesture.mount(ctx);
    if (typeof undo === 'function') teardown = undo;
  };

  const go = (delta, event) => {
    const byKeyboard = openedByKeyboard(event.currentTarget);
    const next = index + delta;
    if (next < 0) return;
    if (next >= STEPS.length) {
      leave();
      return hooks.finish();
    }
    enter(next, byKeyboard);
  };

  const buildDots = () => {
    for (const step of STEPS) {
      const dot = el('li', 'prik');
      dot.dataset.trin = step.id;
      refs.prikker.append(dot);
    }
  };

  const reset = () => {
    leave();
    bake = normalize(DEFAULTS);
    picked = new Set();
    completed = new Set();
    index = -1;
    dawn.jump(0);
    display.show(bake, 'dough', { instant: true });
    label('dough');
  };

  const resume = (saved, byKeyboard = false) => {
    reset();
    bake = normalize(saved);
    picked = new Set(Object.keys(DEFAULTS));
    completed = new Set(STEPS.map(step => step.id));
    return enter(0, byKeyboard);
  };

  const useDrawn = () => {
    token++;
    teardown?.();
    teardown = null;
    stage = null;
  };

  buildDots();
  fadeWhenScrolls(refs.rulle);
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
    phase,
    lockScroll,
    enter,
    reset,
    resume,
    useDrawn,
    label,
    plateDawn: () => dawn.to(PLATE_DAWN),
    get bake() {
      return bake;
    },
    set bake(value) {
      bake = normalize(value);
    },
  };
};
