import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { crashed, openGame, recordRuns, startRun, shoot } from '../../../support/flugt-game.mjs';
import { DESK } from '../../../support/flugt-street.mjs';

const BASE = await siteAddress();
const SIZES = [
  { name: 'desk', engine: chromium, device: DESK },
  { name: 'wide', engine: chromium, device: { viewport: { width: 2560, height: 1080 } } },
  { name: 'iphone', engine: webkit, device: devices['iPhone 13'] },
  { name: 'iphone-side', engine: webkit, device: devices['iPhone 13 landscape'] },
];

const { check, begin, finish } = createSuite();

const pointerDown = () =>
  new Promise(resolve => {
    const game = window.__t.state.game.game;
    const before = game.tick;
    const at = performance.now();
    document.querySelector('.rain').dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        pointerId: 7,
        clientX: innerWidth / 2,
        clientY: innerHeight / 2,
        pointerType: 'touch',
      }),
    );
    requestAnimationFrame(() =>
      resolve({
        jumped: game.vy > 0 && !game.grounded,
        ms: performance.now() - at,
        ticks: game.tick - before,
      }),
    );
  });

const pointerUp = () =>
  document
    .querySelector('.rain')
    .dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 }));

// The highest the runner comes when the finger stays down for `hold` ms.
const highest = async (page, hold) => {
  await startRun(page);
  await page.waitForTimeout(400);
  return page.evaluate(
    ms =>
      new Promise(resolve => {
        const t = window.__t;
        const game = t.state.game.game;
        let top = 0;
        t.view.down({ pointerId: 3, clientX: 1, clientY: 1 });
        setTimeout(() => t.view.up({ pointerId: 3 }), ms);
        const begun = performance.now();
        const watch = () => {
          top = Math.max(top, game.y);
          if (game.grounded && performance.now() - begun > 150) resolve(top);
          else requestAnimationFrame(watch);
        };
        requestAnimationFrame(watch);
      }),
    hold,
  );
};

const presses = async page => {
  await startRun(page);
  await page.waitForTimeout(500);
  const pointer = await page.evaluate(pointerDown);
  check('pointerdown jumps within one frame', pointer.jumped, pointer);
  await page.evaluate(pointerUp);
  await page.waitForFunction(() => window.__t.state.game.game.grounded);
  await page.waitForTimeout(80);
  await page.keyboard.down(' ');
  const space = await page.evaluate(
    () =>
      new Promise(resolve => {
        const game = window.__t.state.game.game;
        requestAnimationFrame(() => resolve(game.vy > 0 && !game.grounded));
      }),
  );
  await page.keyboard.up(' ');
  check('Space jumps within one frame', space);
  const tap = await highest(page, 40);
  const held = await highest(page, 500);
  check('holding jumps higher than a tap', held > tap + 0.8, { tap, held });
};

const falling = () => {
  const t = window.__t;
  if (t.state.mode === 'over') {
    document.querySelector('.again').click();
    return false;
  }
  const game = t.state.game?.game;
  return (
    game?.mode === 'fly' && !game.shore && game.lakes.some(l => l.x1 - game.x > 3) && game.vy < 0
  );
};

const twoFingers = () =>
  new Promise(resolve => {
    const t = window.__t;
    window.__pilot.on = false;
    const puffs = () => t.events.filter(event => event[0] === 'puff').length;
    const before = puffs();
    t.view.down({ pointerId: 11 });
    setTimeout(() => t.view.down({ pointerId: 12 }), 140);
    setTimeout(() => {
      t.view.up({ pointerId: 11 });
      t.view.up({ pointerId: 12 });
      resolve(puffs() - before);
    }, 260);
  });

const overTheLake = async (page, size) => {
  await page.evaluate(() => (window.__pilot.on = true));
  await startRun(page);
  await page.waitForFunction(falling, null, { timeout: 60000, polling: 50 });
  await shoot(page, size, 'lake-hint');
  const puffs = await page.evaluate(twoFingers);
  check('two fingers give two puffs', puffs === 2, puffs);
};

const hideTheTab = () => {
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  delete document.hidden;
};

const WAYS_TO_PAUSE = [
  ['Escape', page => page.keyboard.press('Escape')],
  ['P', page => page.keyboard.press('p')],
  ['the button', page => page.evaluate(() => document.querySelector('.hud .x').click())],
  ['a hidden tab', page => page.evaluate(hideTheTab)],
];

const pausedState = () => {
  const t = window.__t;
  return {
    paused: t.state.paused,
    card: !document.querySelector('.pause').hidden,
    x: t.state.game.game.x,
    text: document.querySelector('.quit').textContent,
  };
};

const picture = page => page.evaluate(() => document.querySelector('.rain').toDataURL('image/png'));
const travelled = page => page.evaluate(() => window.__t.state.game.game.x);

const pauses = async (page, size) => {
  await page.evaluate(() => (window.__pilot.on = true));
  await startRun(page);
  await page.waitForTimeout(2600);
  for (const [index, [way, act]] of WAYS_TO_PAUSE.entries()) {
    await act(page);
    await page.waitForTimeout(150);
    const at = await page.evaluate(pausedState);
    const one = await picture(page);
    if (index === 0) await shoot(page, size, 'pause');
    await page.waitForTimeout(300);
    const two = await picture(page);
    const still = await travelled(page);
    check(`pause by ${way}`, at.paused && at.card && at.x === still, at);
    check(`the picture stands still (${way})`, one === two);
    if (index === 0) check('pause card says Hjem til byen', at.text === 'Hjem til byen', at.text);
    await page.evaluate(() => document.querySelector('.go-on').click());
    await page.waitForTimeout(250);
    const later = await travelled(page);
    check(`resume goes on (${way})`, later > still, { still, later });
  }
  await page.evaluate(() => (window.__pilot.on = false));
};

const overCard = () => {
  const over = document.querySelector('.over');
  const t = window.__t;
  const game = t.state.game.game;
  return {
    lead: over.querySelector('.lead').textContent,
    res: over.querySelector('.res').textContent,
    back: over.querySelector('.back').textContent,
    focused: document.activeElement?.className,
    count: document.querySelector('.flugt-tal').textContent,
    cheese: game.slices + 5 * game.zone,
    line: over.querySelector('.sats-svar')?.hidden === false,
    lineText: over.querySelector('.sats-svar')?.textContent ?? '',
    run: t.runs[t.runs.length - 1],
  };
};

const checkCheeseLine = card => {
  const gained = card.run ? card.run.bank - card.run.from : NaN;
  const wanted = `Du samlede ${gained} ${gained === 1 ? 'ost' : 'oste'}.`;
  check(
    "the card's cheese line reads the run's cheese",
    gained > 0 ? card.line && card.lineText === wanted : gained === 0 && !card.line,
    { gained, shown: card.line, text: card.lineText },
  );
};

// Saves the score if the card asks for a name, then times the next run.
const againByEnter = async (page, size) => {
  if (!(await page.locator('.save').isHidden())) {
    await page.fill('.nm', `t${size.name.replace(/\W/g, '')}`);
    await page.click('.save button');
    await page.waitForSelector('.saved:not([hidden])', { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => document.querySelector('.again').focus());
  }
  await page.evaluate(() => {
    const t = window.__t;
    const pressed = performance.now();
    t.started = new Promise(resolve => {
      const wait = () => {
        if (t.state.game?.game?.tick > 0 && t.state.mode === 'play')
          resolve(performance.now() - pressed);
        else requestAnimationFrame(wait);
      };
      wait();
    });
  });
  await page.keyboard.press('Enter');
  const ms = await page.evaluate(() => window.__t.started);
  check('Enter starts a new run fast', ms < 600, ms);
};

const crash = async (page, size) => {
  await startRun(page);
  await crashed(page);
  await page.waitForTimeout(150);
  await shoot(page, size, 'crash');
  await page.waitForFunction(() => !document.querySelector('.over').hidden);
  await page.waitForTimeout(800);
  await shoot(page, size, 'over');
  const card = await page.evaluate(overCard);
  check("the count shows the run's cheese", +card.count === card.cheese, card);
  check(
    'card says Du nåede and metres',
    card.lead === 'Du nåede' && / meter$/.test(card.res),
    card,
  );
  check('card has Hjem til byen', card.back === 'Hjem til byen', card.back);
  checkCheeseLine(card);
  // A key only starts the next run where there is a keyboard.
  if (size.engine === chromium) {
    check('Spil igen has focus', /\bagain\b/.test(card.focused), card.focused);
    await againByEnter(page, size);
  }
};

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  for (const size of SIZES.filter(one => one.engine === engine)) {
    begin(size.name);
    const { page, troubles, violations, close } = await openGame(browser, BASE, size.device);
    await page.evaluate(() => localStorage.setItem('bmo-flugt-rekord', '9'));
    await recordRuns(page);
    await presses(page);
    await overTheLake(page, size);
    await pauses(page, size);
    await crash(page, size);
    check('0 page errors', !troubles.length, troubles);
    const refused = await violations();
    check('0 policy violations at the end', !refused.length, refused);
    await close();
  }
  await browser.close();
}
finish();
