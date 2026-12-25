import { storage } from '../core/utils.js';
import { loadedGames, state } from '../core/state.js';
import { loadGame } from '../games/loader.js';
import { startGame } from '../games/session.js';
import { leaveGame } from '../games/arcade.js';
import { cheeseBank } from '../cheese/bank.js';
import { giveFocus } from '../core/quiet-focus.js';

const RECORD = 'bmo-flugt-rekord';
const ADDRESS = '#bolleflugten';
const RISE = 450;
const LIFT = 600;
const SLIDE = 450;
const WAIT = 6000;
const LAST = 2500;
const THROW = 380;
const QUICK_THROW = 260;
const FLARE = 900;
const FLARE_LEAD = 240;
const PUSH = 10;
const FLIGHT = 0.6;
const TUMBLE = 660;
const FAR = 0.32;
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const tumbled = (degrees, scale) =>
  `translate(0, ${-56 * scale}%) rotate(${degrees}deg) translate(0, ${56 * scale}%) scale(${scale})`;

export function setupAbyss({ section, walker, post, toSign, runIn, gate, back, out }) {
  const record = post.querySelector('span');
  const showRecord = (best = +storage.get(RECORD) || 0) => {
    const metres = Math.floor(best);
    record.hidden = !(metres > 0);
    record.textContent = metres > 0 ? `Rekord ${metres} m` : '';
  };
  showRecord();
  document.addEventListener('spil:slut', event => {
    if (event.detail?.id === 'flugt') showRecord(event.detail.best);
  });

  for (const n of [1, 2]) {
    const dust = document.createElement('i');
    dust.className = `stoev s${n}`;
    dust.setAttribute('aria-hidden', 'true');
    walker.append(dust);
  }
  const flare = document.createElement('i');
  flare.className = 'afgrund-glimt';
  flare.setAttribute('aria-hidden', 'true');
  post.before(flare);

  post.addEventListener('click', event => {
    event.preventDefault();
    runIn();
  });

  const follow = instant => {
    if (location.hash === ADDRESS && !root.classList.contains('velkomst')) toSign(instant);
  };
  addEventListener('hashchange', () => follow(false));
  document.addEventListener('click', event => {
    const link = event.target instanceof Element && event.target.closest(`a[href="${ADDRESS}"]`);
    if (link && link !== post && location.hash === ADDRESS) toSign(false);
  });
  follow(true);

  let loading = null;
  const preload = () =>
    (loading ||= loadGame('flugt')
      .then(() => loadedGames.flugt.ready)
      .catch(error => {
        loading = null;
        throw error;
      }));
  section.addEventListener('gade:skridt', event => {
    if (event.detail.p > gate()) preload().catch(() => {});
  });

  const dark = document.createElement('div');
  dark.className = 'afgrund-dunkel';
  dark.hidden = true;
  dark.setAttribute('aria-hidden', 'true');
  document.body.append(dark);
  let liftTimer = 0;
  let slideTimer = 0;
  const hideDark = () => {
    clearTimeout(liftTimer);
    dark.hidden = true;
    dark.classList.remove('op', 'ud');
  };
  const rise = () => {
    clearTimeout(liftTimer);
    dark.classList.remove('ud');
    dark.hidden = false;
    if (!calm.matches) void dark.offsetWidth;
    dark.classList.add('op');
  };
  const lift = () => {
    if (calm.matches) return hideDark();
    dark.classList.add('ud');
    dark.classList.remove('op');
    liftTimer = setTimeout(hideDark, LIFT);
  };
  const chromeOut = () => {
    clearTimeout(slideTimer);
    root.classList.remove('afgrund-hjem');
    root.classList.add('afgrund-ind');
  };
  const chromeBack = slide => {
    clearTimeout(slideTimer);
    root.classList.toggle('afgrund-hjem', slide && !calm.matches);
    root.classList.remove('afgrund-ind');
    if (slide) slideTimer = setTimeout(() => root.classList.remove('afgrund-hjem'), SLIDE);
  };

  let bank = 0;
  let entering = false;
  let moves = 0;
  const enter = async () => {
    if (entering) return;
    if (root.classList.contains('velkomst') || state.game) return back('sign');
    entering = true;
    const at = moves;
    chromeOut();
    rise();
    const ready = await Promise.race([
      Promise.all([preload(), wait(calm.matches ? 0 : RISE)]).then(() => true),
      wait(WAIT).then(() => false),
    ]).catch(() => false);
    entering = false;
    if (!ready || at !== moves || state.game || root.classList.contains('velkomst')) {
      back('sign');
      chromeBack(true);
      lift();
      return;
    }
    bank = cheeseBank();
    history.pushState({ flugt: 1 }, '', ADDRESS);
    startGame('flugt');
    loadedGames.flugt.arrive();
    hideDark();
  };
  section.addEventListener('gade:mund', enter);

  let unwinding = false;
  addEventListener('popstate', event => {
    moves++;
    if (unwinding) {
      unwinding = false;
      return;
    }
    if (event.state?.flugt) return;
    if (state.gameId === 'flugt' && state.game && state.mode !== 'leaving')
      leaveGame(state.keyboardUsed, true);
  });

  let swallow = 0;
  addEventListener(
    'click',
    event => {
      if (performance.now() > swallow) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );

  const focusSign = (byKeyboard, tries) => {
    if (trip) return;
    if (getComputedStyle(post).visibility === 'visible' || !tries) giveFocus(post, byKeyboard);
    else requestAnimationFrame(() => focusSign(byKeyboard, tries - 1));
  };

  let trip = null;
  const goHome = ({ byKeyboard, quick }) => {
    trip?.finish();
    const timers = [];
    let flying = false;
    let there = false;
    const motions = [];
    const me = {};
    const finish = () => {
      if (trip !== me) return;
      trip = null;
      timers.forEach(clearTimeout);
      section.removeEventListener('gade:landet', landed);
      removeEventListener('keydown', skipKey, true);
      removeEventListener('pointerdown', skipTap, true);
      walker.classList.remove('afgrund-vaek', 'slynges');
      motions.forEach(motion => motion.cancel());
      if (!there) back('sign');
      if (flying) section.dispatchEvent(new CustomEvent('gade:fald', { detail: { height: 0.01 } }));
      hideDark();
      chromeBack(false);
      const box = walker.getBoundingClientRect();
      document.dispatchEvent(
        new CustomEvent('ost:hjem', {
          detail: {
            won: Math.max(0, cheeseBank() - bank),
            x: Math.round(box.left + box.width / 2),
            y: Math.round(box.top + box.height / 2),
          },
        }),
      );
      focusSign(byKeyboard, 40);
    };
    const landed = () => {
      flying = false;
      there = true;
      walker.classList.remove('slynges');
      if (quick) return finish();
      chromeBack(true);
      timers.push(setTimeout(finish, SLIDE));
    };
    const light = () =>
      motions.push(
        flare.animate(
          [
            { opacity: 0, transform: 'scale(0.5)' },
            { opacity: 1, transform: 'scale(1)', offset: 0.34 },
            { opacity: 0, transform: 'scale(1)' },
          ],
          { duration: FLARE, easing: 'ease-out' },
        ),
      );
    const throwOut = () => {
      flying = true;
      walker.classList.remove('afgrund-vaek');
      walker.classList.add('slynges');
      section.dispatchEvent(
        new CustomEvent('gade:fald', {
          detail: { height: walker.offsetHeight * 0.2, push: PUSH },
        }),
      );
      motions.push(
        walker.animate(
          [
            { opacity: 0, transform: tumbled(0, FAR) },
            { opacity: 1, transform: tumbled(72, 0.55), offset: 0.2 },
            { opacity: 1, transform: tumbled(230, 1), offset: 0.64 },
            { opacity: 1, transform: tumbled(360, 1) },
          ],
          { duration: TUMBLE },
        ),
      );
      out(FLIGHT);
      if (quick) chromeBack(true);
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

    dark.classList.remove('ud');
    dark.hidden = false;
    dark.classList.add('op');
    back('mouth');
    if (history.state?.flugt) {
      unwinding = true;
      history.back();
    }
    if (calm.matches) return finish();
    addEventListener('keydown', skipKey, true);
    addEventListener('pointerdown', skipTap, true);
    requestAnimationFrame(() => requestAnimationFrame(() => trip === me && lift()));
    walker.classList.add('afgrund-vaek');
    section.addEventListener('gade:landet', landed);
    const at = quick ? QUICK_THROW : THROW;
    timers.push(
      setTimeout(light, at - FLARE_LEAD),
      setTimeout(throwOut, at),
      setTimeout(finish, LAST),
    );
  };
  document.addEventListener('spil:hjem', event => {
    if (event.detail?.id === 'flugt') goHome(event.detail);
  });
}
