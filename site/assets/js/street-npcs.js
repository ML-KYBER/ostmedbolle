import { currentStop, halt, walkTo } from './gade.js';

const WAIT_MS = 900;
const MET_LULU = 'bmo-lulu';
const MET_GUARD = 'bmo-vogter';
const LULU_ASK = 'Hej skat. Er du ude efter lidt sjov?';
const LULU_IN = 'Så gå bare indenfor. Musikken spiller allerede.';
const GUARD_WARN =
  'Stop, din bandit! Bag den port ligger det farligste sted i hele Bollebyen... adminområdet.';

const read = key => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};

const listen = () => {
  let heard = false;
  const mark = () => (heard = true);
  document.addEventListener('dialogue:open', mark);
  return () => {
    document.removeEventListener('dialogue:open', mark);
    return heard;
  };
};

const setupLulu = ({ section, busy }) => {
  const house = section.querySelector('.h-tek');
  if (!house || !section.querySelector('.lulu')) return () => {};
  const index = [...section.querySelectorAll('.univers-kort .uk')].indexOf(house);
  let timer = 0;
  let pending = null;
  let keys = false;

  const greet = async () => {
    if (pending || read(MET_LULU) || currentStop() !== index || busy()) return;
    const { openDialogue } = await import('./dialogue.js');
    if (pending || currentStop() !== index || busy()) return;
    const say = (text, choices) =>
      (pending = openDialogue({ speaker: 'Lulu', portrait: 'lulu', text, choices }));
    const heard = listen();
    try {
      const answer = await say(LULU_ASK, [
        { id: 'ja', label: 'Ja tak' },
        { id: 'nej', label: 'Nej tak' },
      ]);
      if (!heard()) return;
      write(MET_LULU, '1');
      if (answer !== 'ja') return;
      const go = await say(LULU_IN, [{ id: 'ind', label: 'Gå ind' }]);
      if (go === 'ind' && currentStop() === index)
        house.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, detail: keys ? 0 : 1 }),
        );
    } catch (error) {
    } finally {
      heard();
      pending = null;
    }
  };

  const onStep = event => {
    const here = event.detail.index === index;
    if (!here && pending) pending.close();
    clearTimeout(timer);
    if (here && !read(MET_LULU)) timer = setTimeout(greet, WAIT_MS);
  };
  const onKey = event => {
    if (event.key === 'Enter' || event.key === ' ') keys = true;
  };
  const onPointer = () => (keys = false);
  section.addEventListener('gade:skridt', onStep);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onPointer, true);
  return () => {
    clearTimeout(timer);
    section.removeEventListener('gade:skridt', onStep);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('pointerdown', onPointer, true);
    pending?.close();
  };
};

const setupGuard = ({ section, strip, walker, busy }) => {
  const guard = section.querySelector('.vogter');
  const gate = section.querySelector('.skygge-port');
  if (!guard || !gate || !strip) return () => {};
  const back = [...section.querySelectorAll('.univers-kort .uk')].indexOf(gate) - 1;
  let spot = null;
  let last = null;
  let pending = null;

  const measure = () => {
    const share = parseFloat(getComputedStyle(section).getPropertyValue('--gaa')) / 100 || 0.3;
    spot =
      guard.getBoundingClientRect().right -
      strip.getBoundingClientRect().left +
      strip.scrollLeft -
      section.clientWidth * share +
      (walker ? walker.offsetWidth * 0.5 : 0);
  };

  const warn = async () => {
    halt();
    const heard = listen();
    try {
      const { openDialogue } = await import('./dialogue.js');
      const answer = await (pending = openDialogue({
        speaker: 'Vogteren',
        portrait: 'vogter',
        text: GUARD_WARN,
        choices: [
          { id: 'videre', label: 'Jeg tør godt' },
          { id: 'vend', label: 'Vend om' },
        ],
      }));
      if (!heard()) return;
      write(MET_GUARD, '1');
      if (answer === 'vend' && back >= 0) walkTo(back);
    } catch (error) {
    } finally {
      heard();
      pending = null;
    }
  };

  const onStep = event => {
    const p = event.detail.p;
    const before = last;
    last = p;
    if (pending || read(MET_GUARD) || before === null) return;
    if (spot === null) measure();
    if (before < spot && p >= spot && !busy()) warn();
  };
  const forget = () => (spot = null);
  section.addEventListener('gade:skridt', onStep);
  addEventListener('resize', forget);
  return () => {
    section.removeEventListener('gade:skridt', onStep);
    removeEventListener('resize', forget);
    pending?.close();
  };
};

export function setupNpcs(ctx) {
  const stops = [setupLulu(ctx), setupGuard(ctx)];
  return {
    dispose() {
      for (const stop of stops) stop();
    },
  };
}
