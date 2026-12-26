import { devices } from './browsers.mjs';
import { openVisitor } from './visitor.mjs';

export const DESK = { viewport: { width: 1440, height: 900 } };
export const PHONE = devices['iPhone 13'];

/** A visitor at the street that ends in the cave; `calm` asks for reduced motion. */
export const openStreet = (browser, base, device, { calm = false, ...options } = {}) =>
  openVisitor(browser, base, {
    device: { ...device, reducedMotion: calm ? 'reduce' : 'no-preference' },
    ...options,
  });

const welcomeOver = () =>
  !['velkomst', 'velk-port', 'velk-rejs'].some(name =>
    document.documentElement.classList.contains(name),
  );

export const loadStreet = async (page, base, hash = '') => {
  await page.goto(`${base}/${hash}`);
  await page.waitForSelector('.gade .hus');
  await page.waitForFunction(welcomeOver, null, { timeout: 15000 }).catch(() => {});
  // The street measures itself again when the pictures and the type have arrived.
  await page.waitForTimeout(1200);
};

/** Waits until neither the street nor the walker has moved for twelve frames. */
export const settle = page =>
  page.evaluate(
    () =>
      new Promise(done => {
        const strip = document.querySelector('.gade-strip');
        const walker = document.querySelector('.bollenaut');
        let last = '';
        let still = 0;
        let frames = 0;
        const tick = () => {
          const now = `${strip.scrollLeft}|${walker.getBoundingClientRect().left}`;
          still = now === last && !walker.classList.contains('gaar') ? still + 1 : 0;
          last = now;
          if (still >= 12 || ++frames > 900) done(frames);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );

export const walkTo = async (page, index) => {
  await page.evaluate(i => import('/assets/js/street/street.js').then(m => m.walkTo(i)), index);
  await settle(page);
  await page.waitForTimeout(120);
};

export const atGate = async page => {
  await page.keyboard.press('End');
  await settle(page);
  await page.waitForTimeout(200);
};

/** Where the walker, the gate, the signpost and the cave mouth are on the screen. */
export const where = page =>
  page.evaluate(() => {
    const centre = element => {
      const r = element.getBoundingClientRect();
      return r.left + r.width / 2;
    };
    const land = document.querySelector('.afgrund').getBoundingClientRect();
    const next = document.querySelector('.gade-pil.hoejre');
    return {
      walker: centre(document.querySelector('.bollenaut')),
      gate: centre(document.querySelector('.skygge-port')),
      sign: centre(document.querySelector('.flugt-skilt')),
      // The mouth of the cave lies this far into its picture.
      mouth: land.left + land.width * 0.912,
      land: [land.left, land.right],
      scroll: document.querySelector('.gade-strip').scrollLeft,
      dusk: +getComputedStyle(document.querySelector('.skumring')).opacity,
      inside: document.documentElement.classList.contains('afgrund-ind'),
      running: document.querySelector('.bollenaut').classList.contains('loeber'),
      next: next.className,
      label: next.getAttribute('aria-label'),
      stop: document.querySelector('.gade').dataset.stop,
      hash: location.hash,
      vw: innerWidth,
    };
  });

/** True when he has run into the cave mouth within `timeout`. */
export const ranIn = (page, timeout = 6000) =>
  page
    .waitForFunction(() => document.documentElement.classList.contains('afgrund-ind'), null, {
      timeout,
    })
    .then(() => true)
    .catch(() => false);

/** True when Bolleflugten is on the screen and its clock runs. */
export const inGame = async page => {
  const shown = await page
    .waitForFunction(
      () =>
        ['playing', 'flugt'].every(name => document.documentElement.classList.contains(name)) &&
        !document.querySelector('.hud').hidden,
      null,
      { timeout: 9000 },
    )
    .then(() => true)
    .catch(() => false);
  const run = await page.evaluate(async () => {
    const { state } = await import('/assets/js/front/state.js');
    const from = state.game?.game?.tick ?? -1;
    await new Promise(resolve => setTimeout(resolve, 500));
    return { id: state.gameId, from, to: state.game?.game?.tick ?? -1 };
  });
  return shown && run.id === 'flugt' && run.to > run.from;
};

/** A finger that rests on a touch screen in Chromium and can be pulled along. */
export const finger = async (context, page) => {
  const cdp = await context.newCDPSession(page);
  const send = (type, x) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x === undefined ? [] : [{ x, y: 420, id: 1 }],
    });
  return {
    down: x => send('touchStart', x),
    move: x => send('touchMove', x),
    up: () => send('touchEnd'),
  };
};
