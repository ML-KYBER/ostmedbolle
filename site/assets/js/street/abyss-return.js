import { cheeseBank } from '../cheese/bank.js';
import { giveFocus } from '../core/quiet-focus.js';

const LAST = 2500;
const THROW = 380;
const QUICK_THROW = 260;
const FLARE = 900;
const FLARE_LEAD = 240;
const PUSH = 10;
const FLIGHT = 0.6;
const TUMBLE = 660;
const FAR = 0.32;

const tumbled = (degrees, scale) =>
  `translate(0, ${-56 * scale}%) rotate(${degrees}deg) translate(0, ${56 * scale}%) scale(${scale})`;

const flash = flare =>
  flare.animate(
    [
      { opacity: 0, transform: 'scale(0.5)' },
      { opacity: 1, transform: 'scale(1)', offset: 0.34 },
      { opacity: 0, transform: 'scale(1)' },
    ],
    { duration: FLARE, easing: 'ease-out' },
  );

const tumble = walker =>
  walker.animate(
    [
      { opacity: 0, transform: tumbled(0, FAR) },
      { opacity: 1, transform: tumbled(72, 0.55), offset: 0.2 },
      { opacity: 1, transform: tumbled(230, 1), offset: 0.64 },
      { opacity: 1, transform: tumbled(360, 1) },
    ],
    { duration: TUMBLE },
  );

/** The way home from Bolleflugten: the abyss throws the walker back up on the street. */
export function createReturn({ section, walker, sign, flare, walk, curtain, calm, bankBefore }) {
  let trip = null;
  let unwinding = false;
  let swallow = 0;

  const fall = detail => section.dispatchEvent(new CustomEvent('street:fall', { detail }));
  const focusSign = (byKeyboard, tries) => {
    if (trip) return;
    if (getComputedStyle(sign).visibility === 'visible' || !tries) giveFocus(sign, byKeyboard);
    else requestAnimationFrame(() => focusSign(byKeyboard, tries - 1));
  };
  const tellPrize = () => {
    const box = walker.getBoundingClientRect();
    const detail = {
      won: Math.max(0, cheeseBank() - bankBefore()),
      x: Math.round(box.left + box.width / 2),
      y: Math.round(box.top + box.height / 2),
    };
    document.dispatchEvent(new CustomEvent('cheese:home', { detail }));
  };

  const goHome = ({ byKeyboard, quick }) => {
    trip?.finish();
    const me = {};
    const timers = [];
    const motions = [];
    let flying = false;
    let there = false;

    const finish = () => {
      if (trip !== me) return;
      trip = null;
      timers.forEach(clearTimeout);
      section.removeEventListener('street:landed', landed);
      removeEventListener('keydown', skipKey, true);
      removeEventListener('pointerdown', skipTap, true);
      walker.classList.remove('afgrund-vaek', 'slynges');
      motions.forEach(motion => motion.cancel());
      if (!there) walk.comeBack('sign');
      if (flying) fall({ height: 0.01 });
      curtain.hide();
      curtain.barsBack(false);
      tellPrize();
      focusSign(byKeyboard, 40);
    };
    const landed = () => {
      flying = false;
      there = true;
      walker.classList.remove('slynges');
      if (quick) return finish();
      curtain.barsBack(true);
      timers.push(setTimeout(finish, curtain.slideTime));
    };
    const throwOut = () => {
      flying = true;
      walker.classList.remove('afgrund-vaek');
      walker.classList.add('slynges');
      fall({ height: walker.offsetHeight * 0.2, push: PUSH });
      motions.push(tumble(walker));
      walk.comeOut(FLIGHT);
      if (quick) curtain.barsBack(true);
    };
    const skipKey = event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      finish();
    };
    const skipTap = event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      swallow = performance.now() + 800;
      finish();
    };
    me.finish = finish;
    trip = me;

    curtain.cover();
    walk.comeBack('mouth');
    if (history.state?.flugt) {
      unwinding = true;
      history.back();
    }
    if (calm.matches) return finish();
    addEventListener('keydown', skipKey, true);
    addEventListener('pointerdown', skipTap, true);
    requestAnimationFrame(() => requestAnimationFrame(() => trip === me && curtain.lift()));
    walker.classList.add('afgrund-vaek');
    section.addEventListener('street:landed', landed);
    const at = quick ? QUICK_THROW : THROW;
    timers.push(
      setTimeout(() => motions.push(flash(flare)), at - FLARE_LEAD),
      setTimeout(throwOut, at),
      setTimeout(finish, LAST),
    );
  };

  /** True once after our own step back in the history. */
  const wasOwnStep = () => {
    const own = unwinding;
    unwinding = false;
    return own;
  };
  const swallowsClick = () => performance.now() <= swallow;

  return { goHome, wasOwnStep, swallowsClick };
}
