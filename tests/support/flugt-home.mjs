import { addPilot } from './flugt-pilot.mjs';
import { atGate, inGame, settle } from './flugt-street.mjs';

const listen = async () => {
  const [{ state }, bank] = await Promise.all([
    import('/assets/js/front/state.js'),
    import('/assets/js/cheese/bank.js'),
  ]);
  const t = (window.__t = { state, log: [], entry: null });
  for (const name of ['game:start', 'game:leave', 'game:home', 'cheese:home'])
    document.addEventListener(name, event => {
      if (name === 'game:start' && t.entry === null) t.entry = bank.cheeseBank();
      t.log.push({ name, at: performance.now(), detail: event.detail, bank: bank.cheeseBank() });
    });
};

// Films the walker frame by frame from the moment he is thrown out of the cave until he is home.
const filmTheWayHome = () => {
  const t = window.__t;
  const walker = document.querySelector('.bollenaut');
  const follow = () => {
    if (!t.flight) return;
    const box = walker.getBoundingClientRect();
    const cave = document.querySelector('.afgrund').getBoundingClientRect();
    const turn = walker
      .getAnimations()
      .find(a => a instanceof Animation && a.effect.getKeyframes().some(k => k.transform));
    t.flight.push({
      at: performance.now(),
      x: (box.left + box.width / 2 - cave.left) / cave.width,
      up: +walker.style.getPropertyValue('--hy') / walker.offsetHeight,
      seen: getComputedStyle(walker).visibility === 'visible',
      size: turn ? new DOMMatrix(getComputedStyle(walker).transform) : null,
      flare: +getComputedStyle(document.querySelector('.afgrund-glimt')).opacity,
      landed: t.landed,
    });
    requestAnimationFrame(follow);
  };
  document.addEventListener('game:home', () => {
    t.flight = [];
    t.landed = false;
    requestAnimationFrame(follow);
  });
  document.querySelector('.gade').addEventListener('street:landed', () => (t.landed = true));
  document.addEventListener('cheese:home', () => {
    t.path = t.flight?.map(({ size, ...frame }) => ({
      ...frame,
      size: size && Math.hypot(size.a, size.b),
    }));
    t.flight = null;
  });
};

/** Notes what the game tells the town, films the way home and puts the pilot in. */
export const watchGame = async (page, base) => {
  await page.evaluate(listen);
  await page.evaluate(filmTheWayHome);
  await addPilot(page, base);
};

export const goIn = async (page, phone) => {
  await atGate(page);
  await page.evaluate(() => (window.__t.entry = null));
  if (phone) await page.locator('.flugt-skilt').tap();
  else await page.locator('.flugt-skilt').click();
  return inGame(page);
};

const happens = (page, condition, { timeout, pause }) =>
  page
    .waitForFunction(condition, null, { timeout })
    .then(() => page.waitForTimeout(pause))
    .then(() => true)
    .catch(() => false);

export const crash = page =>
  happens(page, () => window.__t.state.mode === 'over', { timeout: 40000, pause: 700 });

export const homeDone = (page, timeout = 8000) =>
  happens(page, () => window.__t.log.some(entry => entry.name === 'cheese:home'), {
    timeout,
    pause: 600,
  });

/** What is true of the page once he is home again. */
export const home = page =>
  page.evaluate(() => {
    const t = window.__t;
    const root = document.documentElement.classList;
    const centre = selector => {
      const r = document.querySelector(selector).getBoundingClientRect();
      return r.left + r.width / 2;
    };
    const homes = t.log.filter(entry => entry.name === 'cheese:home');
    const left = t.log.filter(entry => entry.name === 'game:home');
    const sign = document.querySelector('.flugt-skilt');
    const next = document.querySelector('.gade-pil.hoejre');
    const nextBox = next.getBoundingClientRect();
    const dark = document.querySelector('.afgrund-dunkel');
    return {
      homes: homes.length,
      won: homes[0]?.detail.won,
      expected: Math.max(0, (homes[0]?.bank ?? 0) - (t.entry ?? 0)),
      xy: homes[0] && [homes[0].detail.x, homes[0].detail.y],
      hjem: left.length,
      took: homes[0] && left[0] ? Math.round(homes[0].at - left[0].at) : -1,
      walker: centre('.bollenaut'),
      sign: centre('.flugt-skilt'),
      classes: ['playing', 'flugt', 'afgrund-ind', 'afgrund-hjem', 'spilscene'].filter(name =>
        root.contains(name),
      ),
      hud: !document.querySelector('.hud').hidden,
      game: Boolean(t.state.game),
      mode: t.state.mode,
      dark: dark ? !dark.hidden : false,
      next: !next.classList.contains('skjult') && nextBox.right <= innerWidth && nextBox.left > 0,
      label: next.getAttribute('aria-label'),
      logo: document.querySelector('main > .logo').getBoundingClientRect().top >= 0,
      focus: document.activeElement === sign,
      ring: sign.matches(':focus-visible'),
      flugtState: Boolean(history.state?.flugt),
      hidden: document.querySelector('.bollenaut').classList.contains('afgrund-vaek'),
      stop: document.querySelector('.gade').dataset.stop,
    };
  });

export const checkHome = (check, h, { keyboard = false } = {}) => {
  check('cheese:home sent once', h.homes === 1 && h.hjem === 1, h);
  check('cheese:home counts the cheese won', h.won === h.expected && h.won >= 0, h);
  check('he stands by the signpost', Math.abs(h.walker - h.sign) < 2 && !h.hidden, h);
  check('no game state left', !h.classes.length && !h.hud && !h.game && h.mode === 'idle', h);
  check('chrome back, dark gone', h.logo && !h.dark, h);
  check('right arrow there, Gå videre', h.next && h.label === 'Gå videre', h);
  check('focus on the signpost', h.focus && h.ring === keyboard, h);
  check('history entry used up', !h.flugtState, h);
};

export const checkWalksAgain = async (check, page, phone) => {
  if (phone) await page.locator('.gade-pil.venstre').tap();
  else await page.keyboard.press('ArrowLeft');
  await settle(page);
  const stop = await page.evaluate(() => document.querySelector('.gade').dataset.stop);
  check('the street walks again', stop === '16', stop);
};

/** The arc of the throw: out of the mouth, growing, over the signpost's board, lit beforehand. */
export const checkThrownOut = async (check, page) => {
  const path = await page.evaluate(() => window.__t.path || []);
  const seen = path.filter(frame => frame.seen);
  const air = seen.filter(frame => !frame.landed);
  const first = seen[0];
  const brief = {
    frames: path.length,
    first,
    last: seen[seen.length - 1],
    top: Math.max(0, ...air.map(frame => frame.up)),
    flare: Math.max(0, ...path.map(frame => frame.flare)),
  };
  check('he comes out of the cave mouth', first && Math.abs(first.x - 0.912) < 0.02, brief);
  check(
    'small at first, full size before he lands',
    first?.size < 0.6 && air.slice(-3).every(frame => !frame.size || frame.size > 0.98),
    brief,
  );
  check("an arc over the signpost's board", brief.top > 1.4 && brief.top < 2.4, brief);
  check(
    'always towards the signpost',
    seen.every((frame, i) => !i || frame.x <= seen[i - 1].x + 0.004),
    brief,
  );
  check(
    'the mouth lights up before he comes',
    brief.flare > 0.8 && path.findIndex(frame => frame.flare > 0.3) < path.indexOf(first),
    brief,
  );
};
