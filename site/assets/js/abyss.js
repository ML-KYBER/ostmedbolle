import { storage } from './utils.js';
import { loadedGames, state } from './state.js';
import { loadGame } from './game-loader.js';
import { startGame } from './game-session.js';
import { leaveGame } from './arcade.js';
import { cheeseBank } from './cheese-bank.js';
import { giveFocus } from './quiet-focus.js';

const RECORD = 'bmo-flugt-rekord';
const ADDRESS = '#bolleflugten';
const RISE = 450;
const LIFT = 600;
const DROP = 300;
const SLIDE = 450;
const WAIT = 6000;
const LAST = 2500;
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export function setupAbyss({ section, walker, post, toSign, runIn, gate, back }) {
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

  const focusGate = (link, byKeyboard, tries) => {
    if (trip) return;
    if (getComputedStyle(link).visibility === 'visible' || !tries) giveFocus(link, byKeyboard);
    else requestAnimationFrame(() => focusGate(link, byKeyboard, tries - 1));
  };

  let trip = null;
  const goHome = ({ byKeyboard, quick }) => {
    trip?.finish();
    const timers = [];
    let falling = false;
    const me = {};
    const finish = () => {
      if (trip !== me) return;
      trip = null;
      timers.forEach(clearTimeout);
      section.removeEventListener('gade:landet', landed);
      removeEventListener('keydown', skipKey, true);
      removeEventListener('pointerdown', skipTap, true);
      walker.classList.remove('afgrund-vaek');
      if (falling)
        section.dispatchEvent(new CustomEvent('gade:fald', { detail: { height: 0.01 } }));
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
      const links = section.querySelectorAll('.uk');
      focusGate(links[links.length - 1], byKeyboard, 40);
    };
    const landed = () => {
      falling = false;
      chromeBack(true);
      timers.push(setTimeout(finish, SLIDE));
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
    back('gate');
    if (history.state?.flugt) {
      unwinding = true;
      history.back();
    }
    if (calm.matches) return finish();
    addEventListener('keydown', skipKey, true);
    addEventListener('pointerdown', skipTap, true);
    requestAnimationFrame(() => requestAnimationFrame(() => trip === me && lift()));
    if (quick) {
      chromeBack(true);
      timers.push(setTimeout(finish, LIFT));
      return;
    }
    walker.classList.add('afgrund-vaek');
    section.addEventListener('gade:landet', landed);
    timers.push(
      setTimeout(() => {
        walker.classList.remove('afgrund-vaek');
        falling = true;
        section.dispatchEvent(
          new CustomEvent('gade:fald', {
            detail: { height: Math.ceil(walker.getBoundingClientRect().bottom) + 8 },
          }),
        );
      }, DROP),
      setTimeout(finish, LAST),
    );
  };
  document.addEventListener('spil:hjem', event => {
    if (event.detail?.id === 'flugt') goHome(event.detail);
  });
}
