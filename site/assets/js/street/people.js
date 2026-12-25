import { currentStop, halt, walkTo } from './street.js';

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

const chased = () => document.documentElement.classList.contains('jagt');

const keepFocus = event => event.preventDefault();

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
  const lulu = section.querySelector('.lulu');
  if (!house || !lulu) return () => {};
  const index = [...section.querySelectorAll('.univers-kort .uk')].indexOf(house);
  let timer = 0;
  let pending = null;
  let keys = false;
  let place = index;

  const greet = async byClick => {
    const wanted = () =>
      !pending && !busy() && !chased() && (byClick || (!read(MET_LULU) && currentStop() === index));
    if (!wanted()) return;
    const { openDialogue } = await import('../town/dialogue.js');
    if (!wanted()) return;
    place = currentStop();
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
      if (go === 'ind' && (byClick || currentStop() === index))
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
    if (pending && event.detail.index !== place) pending.close();
    clearTimeout(timer);
    if (event.detail.index === index && !read(MET_LULU))
      timer = setTimeout(() => greet(false), WAIT_MS);
  };
  const onKey = event => {
    if (event.key === 'Enter' || event.key === ' ') keys = true;
  };
  const onPointer = () => (keys = false);
  const onClick = () => {
    clearTimeout(timer);
    greet(true);
  };
  lulu.addEventListener('mousedown', keepFocus);
  lulu.addEventListener('click', onClick);
  section.addEventListener('gade:skridt', onStep);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onPointer, true);
  return () => {
    clearTimeout(timer);
    lulu.removeEventListener('mousedown', keepFocus);
    lulu.removeEventListener('click', onClick);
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
    const dialogue = await import('../town/dialogue.js').catch(() => null);
    if (!dialogue || pending) return;
    const heard = listen();
    try {
      const answer = await (pending = dialogue.openDialogue({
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
    if (pending || read(MET_GUARD) || before === null || chased()) return;
    if (spot === null) measure();
    if (before < spot && p >= spot && !busy()) warn();
  };
  const forget = () => (spot = null);
  const onClick = () => {
    if (!pending && !busy()) warn();
  };
  guard.addEventListener('mousedown', keepFocus);
  guard.addEventListener('click', onClick);
  section.addEventListener('gade:skridt', onStep);
  addEventListener('resize', forget);
  return () => {
    section.removeEventListener('gade:skridt', onStep);
    removeEventListener('resize', forget);
    guard.removeEventListener('mousedown', keepFocus);
    guard.removeEventListener('click', onClick);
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
