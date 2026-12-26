import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { overlaps } from '../../../support/geometry.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { wanted } from '../../../support/suite.mjs';
import {
  jumpHint,
  hintFades,
  walkHint,
  hintsStayGone,
  cardLayout,
  cardOpensAndCloses,
  cardByKeyboard,
  jumpWaitsForDialogue,
  spaceOnButton,
  jumpWaitsForMap,
} from './card.mjs';
import {
  wait,
  openTown,
  load,
  reload,
  json,
  chipText,
  rafCount,
  sampleJump,
  swipe,
  realSwipe,
  rects,
  clearOf,
  PROTECT,
  singleLine,
  oneRow,
  snap,
  midJumpShot,
  gapOf,
  walkToStop,
  slicesOnObstacles,
  read,
  check,
  finish,
  clean,
} from './common.mjs';

const BASE = await siteAddress();

const townShape = page =>
  page.evaluate(() => {
    const section = document.querySelector('.gade');
    return {
      hint: getComputedStyle(section.querySelector(':scope > p')).display,
      stops: section.querySelectorAll('.univers-kort .uk').length,
      slices: section.querySelectorAll('.spil-ost .skive').length,
      buildings: section.querySelectorAll(
        '.univers-kort > li:not(.park, .skygge, .skyggeborg, .afgrund)',
      ).length,
      places: section.querySelectorAll('.univers-kort .uk:not(.park-ven)').length,
      sliceClasses: [...section.querySelectorAll('.spil-ost .skive')].map(s =>
        s.getAttribute('class'),
      ),
      keys: [...section.querySelectorAll('.spil-ost .skive')].map(s => ({
        key: s.dataset.ost,
        cls: s.getAttribute('class'),
      })),
      touch: getComputedStyle(section.querySelector('.gade-strip')).touchAction,
      pageH: document.documentElement.scrollHeight,
    };
  });

const slicesAndChip = async ({ label }, page, start) => {
  check(`${label}: shell hint hidden while the game runs`, start.hint === 'none', start.hint);
  check(`${label}: slices hang over the street`, start.slices >= 8, start.slices);
  start.lowKey = start.keys.find(k => k.cls.includes('lav'))?.key;
  start.highKey = start.keys.find(k => k.key !== 'gate' && k.cls.includes('hoej'))?.key;
  check(
    `${label}: a low and a high slice exist`,
    Boolean(start.lowKey && start.highKey),
    JSON.stringify(start.keys),
  );
  const onThings = await slicesOnObstacles(page);
  check(
    `${label}: no slice on a door, plate, sign, banner, lamp or figure`,
    onThings.length === 0,
    onThings.join(),
  );
  check(
    `${label}: castle keeps the gate slice and at most two more`,
    start.keys.filter(k => ['g0', 'g1', 'g2'].includes(k.key)).length <= 2,
  );
  check(
    `${label}: some slices high and some low`,
    start.sliceClasses.some(c => c.includes('hoej')) &&
      start.sliceClasses.some(c => c.includes('lav')),
  );
  check(
    `${label}: the script owns the street's panning and keeps pinch-zoom for the visitor`,
    /pinch-zoom/.test(start.touch) && !/pan-/.test(start.touch),
    start.touch,
  );
  check(
    `${label}: chip starts at 0 and counts buildings`,
    (await chipText(page)).startsWith(`0/${start.buildings}`),
    await chipText(page),
  );
};

const chipPlace = async ({ label, phone }, page) => {
  const chipBox = await rects(page, ['.by-chip', ...PROTECT]);
  const others = { ...chipBox };
  delete others['.by-chip'];
  const separate = clearOf(chipBox['.by-chip'], others, 'chip');
  check(`${label}: chip clear of crest, arrows and capsule`, separate.pass, separate.info);
  check(
    `${label}: chip tap target`,
    chipBox['.by-chip'].bottom - chipBox['.by-chip'].top >= (phone ? 30 : 30),
    JSON.stringify(chipBox['.by-chip']),
  );
  return chipBox;
};

const phoneChip = async (label, page) => {
  const compact = await page.evaluate(() => {
    const box = document.querySelector('.by-chip').getBoundingClientRect();
    const cx = box.left + box.width / 2;
    const hit = y => Boolean(document.elementFromPoint(cx, y)?.closest('.by-chip'));
    return {
      height: box.height - 12,
      tap: box.height,
      width: box.width,
      top: box.top,
      left: box.left,
      centre: cx - innerWidth / 2,
      under: box.top - document.querySelector('main .logo .fan').getBoundingClientRect().bottom,
      words: document.querySelector('.by-chip').textContent,
      up: hit(box.top + 2),
      down: hit(box.bottom - 2),
      label: document.querySelector('.by-chip').getAttribute('aria-label'),
    };
  });
  check(
    `${label}: phone chip is compact (about 32 px, no long word)`,
    compact.height <= 34 && !/besøgt/.test(compact.words) && compact.width < 170,
    JSON.stringify(compact),
  );
  check(
    `${label}: phone chip has a 44 px tap area and the full sentence in its label`,
    compact.up && compact.down && compact.tap >= 43.5 && /besøgt/.test(compact.label),
    JSON.stringify(compact),
  );
  check(
    `${label}: phone chip sits centred under the logo and its Fanside label`,
    Math.abs(compact.centre) <= 2 && compact.under >= 4,
    JSON.stringify(compact),
  );
};

const chipClearOfNames = async (label, page, chipBox) => {
  const nameBoxes = await page.evaluate(() =>
    [...document.querySelectorAll('.univers-kort .hus b, .univers-kort .port b')]
      .map(b => b.getBoundingClientRect())
      .filter(r => r.width && r.right > 0 && r.left < innerWidth)
      .map(r => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })),
  );
  check(
    `${label}: chip clear of building names`,
    nameBoxes.every(r => !overlaps(chipBox['.by-chip'], r)),
  );
};

const jumpByKey = async (label, page) => {
  const jump = await sampleJump(page, 'space');
  check(
    `${label}: Space lifts him about his own height`,
    jump.peak > jump.height * 0.55 && jump.peak < jump.height * 1.3,
    JSON.stringify(jump),
  );
  check(
    `${label}: the arc takes about half a second`,
    jump.airtime > 330 && jump.airtime < 720,
    jump.airtime,
  );
  check(
    `${label}: squash on landing, stretch in the air`,
    jump.minSy < 0.9 && jump.maxSy > 1.04,
    JSON.stringify(jump),
  );
  check(`${label}: he lands where he stood`, jump.end === 0 || jump.end < 0.6, jump.end);
  const arrow = await sampleJump(page, 'up');
  check(`${label}: Arrow up jumps`, arrow.peak > arrow.height * 0.55, JSON.stringify(arrow));
  const w = await sampleJump(page, 'w');
  check(`${label}: W jumps`, w.peak > w.height * 0.55, JSON.stringify(w));
};

const jumpBySwipe = async (label, page) => {
  const before = await page.evaluate(() => ({
    left: document.querySelector('.gade-strip').scrollLeft,
    y: scrollY,
  }));
  const flight = page.evaluate(
    () =>
      new Promise(resolve => {
        let peak = 0;
        const end = performance.now() + 1000;
        const tick = () => {
          peak = Math.max(
            peak,
            parseFloat(document.querySelector('.bollenaut').style.getPropertyValue('--hy') || '0'),
          );
          if (performance.now() < end) requestAnimationFrame(tick);
          else resolve(peak);
        };
        tick();
      }),
  );
  await swipe(page, 4, -120);
  const peak = await flight;
  const after = await page.evaluate(() => ({
    left: document.querySelector('.gade-strip').scrollLeft,
    y: scrollY,
    end: document.querySelector('.bollenaut').style.getPropertyValue('--hy'),
  }));
  check(`${label}: a swipe up lifts him`, peak > 40, peak);
  check(
    `${label}: the swipe does not move the page or walk`,
    after.y === before.y && Math.abs(after.left - before.left) < 2,
    JSON.stringify([before, after]),
  );
  check(`${label}: he lands`, after.end === '' || parseFloat(after.end) < 0.6, after.end);
};

const firstSlice = async (label, page) => {
  await wait(page, 500);
  check(
    `${label}: the first jump took the gate slice`,
    (await page.locator('.by-tal').textContent()) === '1',
    await chipText(page),
  );
  check(
    `${label}: storage keeps the gate slice`,
    JSON.stringify(await json(page, 'bmo-by-ost')) === '["gate"]',
    await read(page, 'bmo-by-ost'),
  );

  const idleFrom = await rafCount(page);
  await wait(page, 1000);
  const idleTo = await rafCount(page);
  const looping = await page.evaluate(() =>
    document.querySelector('.gade').classList.contains('spil-loeb'),
  );
  check(
    `${label}: frame loop idle one second after the jump`,
    idleTo === idleFrom && !looping,
    `${idleFrom} ${idleTo} ${looping}`,
  );

  await reload(page);
  await wait(page, 600);
  check(
    `${label}: count survives a reload`,
    (await page.locator('.by-tal').textContent()) === '1' &&
      (await page.locator('.skive[data-ost="gate"]').count()) === 0,
  );
};

const nothingSent = async (label, page) => {
  const requests = [];
  page.on('request', r =>
    requests.push({ url: r.url(), method: r.method(), type: r.resourceType() }),
  );
  await page.evaluate(() =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })),
  );
  await wait(page, 900);
  const sent = requests.filter(
    r =>
      r.method !== 'GET' ||
      !r.url.startsWith(BASE) ||
      ['fetch', 'xhr', 'ping', 'other'].includes(r.type),
  );
  check(
    `${label}: nothing is sent because of the game`,
    sent.length === 0,
    JSON.stringify(sent.slice(0, 3)),
  );

  await page.evaluate(() => {
    localStorage.removeItem('bmo-by-ost');
    localStorage.removeItem('bmo-by-fest');
    localStorage.removeItem('bmo-by-vink');
    localStorage.removeItem('bmo-gade');
    sessionStorage.removeItem('bmo-gade-x');
  });
  await reload(page);
  await wait(page, 500);
};

const firstVisit = async ctx => {
  const { browser, options, label, phone } = ctx;
  const visit = await openTown(browser, BASE, options);
  const { page } = visit;
  const tap = async selector => {
    const target = page.locator(selector);
    if (phone) await target.tap({ force: true });
    else await target.click({ force: true });
  };
  await load(page, BASE);
  const start = await townShape(page);
  await slicesAndChip(ctx, page, start);
  const chipBox = await chipPlace(ctx, page);
  if (phone) await phoneChip(label, page);
  await chipClearOfNames(label, page, chipBox);
  if (phone) await jumpBySwipe(label, page);
  else await jumpByKey(label, page);
  await firstSlice(label, page);
  await nothingSent(label, page);
  await jumpHint(ctx, page);
  await hintFades(ctx, page);
  await walkHint(ctx, page);
  await hintsStayGone(ctx, page);
  await cardLayout(ctx, page, start, tap);
  await cardOpensAndCloses(label, page, tap);
  if (!phone) await cardByKeyboard(label, page);
  await jumpWaitsForDialogue(label, page);
  if (!phone) await spaceOnButton(label, page);
  await jumpWaitsForMap(label, page);
  await clean(visit, label);
  await visit.context.close();
  return start;
};

const cheeseWalk = async ctx => {
  const { browser, options, label, start } = ctx;
  const visit = await openTown(browser, BASE, options, {
    seed: { 'bmo-by-vink': JSON.stringify({ hop: 1, gaa: 1, ind: 1 }) },
  });
  const { page } = visit;
  await load(page, BASE);
  await walkToStop(page, start.stops - 1);
  const passed = await json(page, 'bmo-by-ost');
  const lowKeys = start.keys.filter(k => k.cls.includes('lav')).map(k => k.key);
  const highKeys = start.keys.filter(k => k.cls.includes('hoej')).map(k => k.key);
  check(
    `${label}: walking-height slices are taken by walking past`,
    lowKeys.every(key => passed.includes(key)),
    JSON.stringify([lowKeys, passed]),
  );
  check(
    `${label}: no high slice is taken without a jump`,
    highKeys.every(key => !passed.includes(key)),
    JSON.stringify([highKeys, passed]),
  );
  await walkToStop(page, gapOf(start.highKey));
  await page.evaluate(key => {
    const section = document.querySelector('.gade');
    const slice = document.querySelector(`.skive[data-ost="${key}"]`);
    let done = false;
    section.addEventListener('street:step', () => {
      if (done || !slice) return;
      const walker = document.querySelector('.bollenaut').getBoundingClientRect();
      const box = slice.getBoundingClientRect();
      if (Math.abs(box.left + box.width / 2 - (walker.left + walker.width / 2)) < 70) {
        done = true;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        setTimeout(
          () => window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true })),
          90,
        );
      }
    });
  }, start.highKey);
  await walkToStop(page, gapOf(start.highKey) + 1);
  const jumped = await json(page, 'bmo-by-ost');
  check(
    `${label}: a high slice is taken by a jump at the right moment`,
    jumped.includes(start.highKey),
    JSON.stringify([start.highKey, jumped]),
  );
  await clean(visit, `${label} (cheese)`);
  await visit.context.close();
};

const cheeseCelebration = async ctx => {
  const { browser, options, label, suffix, start } = ctx;
  const visit = await openTown(browser, BASE, options, {
    seed: {
      'bmo-by-ost': JSON.stringify(start.keys.map(k => k.key).filter(key => key !== start.lowKey)),
      'bmo-by-vink': JSON.stringify({ hop: 1, gaa: 1, ind: 1 }),
    },
  });
  const { page } = visit;
  await load(page, BASE);
  check(
    `${label}: chip shows all but one slice`,
    (await chipText(page)).trim().endsWith(String(start.keys.length - 1)),
    await chipText(page),
  );
  await page.evaluate(
    i => document.querySelector(`.by-sted[data-stop="${i}"]`).click(),
    gapOf(start.lowKey) + 1,
  );
  await wait(page, 1500);
  const fest = await page.evaluate(() => ({
    line: document.querySelector('.by-fest').textContent,
    shown: document.querySelector('.by-fest').classList.contains('vist'),
    pieces: document.querySelectorAll('.krymmel.fest').length,
    flags: localStorage.getItem('bmo-by-fest'),
  }));
  check(
    `${label}: celebration line after the last slice`,
    fest.line === 'Al osten spist' && fest.shown,
    JSON.stringify(fest),
  );
  check(`${label}: celebration bursts buns and cheese`, fest.pieces >= 10, fest.pieces);
  await snap(page, `spil-fest-${suffix}.png`);
  await wait(page, 3600);
  const gone = await page.evaluate(() => ({
    pieces: document.querySelectorAll('.krymmel').length,
    line: document.querySelector('.by-fest').textContent,
  }));
  check(
    `${label}: celebration is gone after a few seconds`,
    gone.pieces === 0 && gone.line === '',
    JSON.stringify(gone),
  );
  await reload(page);
  await wait(page, 1200);
  check(
    `${label}: celebration shows only once`,
    (await page.locator('.by-fest.vist').count()) === 0 &&
      (await page.locator('.krymmel').count()) === 0,
  );
  await clean(visit, `${label} (cheese celebration)`);
  await visit.context.close();
};

const townCelebration = async ctx => {
  const { browser, options, label, start } = ctx;
  const visit = await openTown(browser, BASE, options, {
    seed: { 'bmo-by-vink': JSON.stringify({ hop: 1, gaa: 1, ind: 1 }) },
  });
  const { page } = visit;
  await load(page, BASE);
  await page.evaluate(() => {
    const items = [...document.querySelectorAll('.univers-kort > li')];
    const key = stop => stop.getAttribute('href') || stop.dataset.gade;
    const stops = [...document.querySelectorAll('.univers-kort .uk')].filter(
      stop => !stop.closest('.skyggeborg'),
    );
    localStorage.setItem('bmo-gade', JSON.stringify(stops.slice(0, -1).map(key)));
    window.__items = items;
  });
  await reload(page);
  await wait(page, 800);
  const nine = await chipText(page);
  check(
    `${label}: chip counts visited buildings`,
    nine.startsWith(`${start.buildings - 1}/${start.buildings}`),
    nine,
  );
  await page.evaluate(() =>
    document.querySelector('.univers-kort > li.kiosk').classList.add('besoegt'),
  );
  await wait(page, 600);
  const town = await page.evaluate(() => ({
    line: document.querySelector('.by-fest').textContent,
    text: document.querySelector('.by-chip').textContent,
  }));
  check(
    `${label}: celebration when every stop is visited`,
    town.line === 'Hele byen set' && town.text.startsWith(`${start.buildings}/${start.buildings}`),
    JSON.stringify(town),
  );
  await clean(visit, `${label} (town celebration)`);
  await visit.context.close();
};

const darkPictures = async ctx => {
  const { browser, options, label, phone, suffix } = ctx;
  const visit = await openTown(browser, BASE, options, { dark: true });
  const { page } = visit;
  await load(page, BASE);
  const tap = selector => page.locator(selector)[phone ? 'tap' : 'click']({ force: true });
  await midJumpShot(page, 'space', `spil-hop-natt-${suffix}.png`);
  await page.waitForTimeout(900);
  await snap(page, `spil-vink-natt-${suffix}.png`);
  await tap('.by-chip');
  await wait(page, 300);
  await snap(page, `spil-kort-natt-${suffix}.png`);
  await clean(visit, `${label} dark`);
  await visit.context.close();
};

const midJumpPicture = async ctx => {
  const { browser, options, label, suffix } = ctx;
  const visit = await openTown(browser, BASE, options);
  const { page } = visit;
  await load(page, BASE);
  const caught = await midJumpShot(page, 'space', `spil-hop-${suffix}.png`);
  check(`${label}: a screen of him mid jump`, caught);
  await page.waitForTimeout(600);
  await page.evaluate(() =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })),
  );
  await visit.context.close();
};

const reducedMotion = async ctx => {
  const { browser, options, label } = ctx;
  const visit = await openTown(browser, BASE, options, {
    context: { reducedMotion: 'reduce' },
  });
  const { page } = visit;
  await load(page, BASE);
  const calm = await sampleJump(page, 'space');
  check(
    `${label}: reduced motion: the jump key does nothing`,
    calm.peak < 1 && calm.maxSy < 1.01,
    JSON.stringify(calm),
  );
  await wait(page, 2600);
  const calmHint = await page.evaluate(
    () => document.querySelector('.by-vink.vist')?.textContent || null,
  );
  check(
    `${label}: reduced motion: no jump hint`,
    calmHint === null || !/hop|hoppe/.test(calmHint),
    calmHint,
  );
  const calmSlices = await page.evaluate(() =>
    [...document.querySelectorAll('.spil-ost .skive')].map(s => s.getAttribute('class')),
  );
  check(
    `${label}: reduced motion: slices at walking height only`,
    calmSlices.length >= 8 && calmSlices.every(c => c.includes('lav')),
    calmSlices.join('|'),
  );
  await page.evaluate(() => document.querySelector('.gade-pil.hoejre').click());
  await wait(page, 600);
  const calmTaken = await json(page, 'bmo-by-ost');
  check(
    `${label}: reduced motion: slices still count`,
    Array.isArray(calmTaken) && calmTaken.length >= 1,
    JSON.stringify(calmTaken),
  );
  check(
    `${label}: reduced motion: no pop animation`,
    (await page.locator('.skive.pop').count()) === 0,
  );
  await clean(visit, `${label} reduced motion`);
  await visit.context.close();
};

const narrowScreen = async ctx => {
  const { browser, options, label, phone, suffix } = ctx;
  const visit = await openTown(browser, BASE, options, {
    context: { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2 },
  });
  const { page } = visit;
  await load(page, BASE);
  const tap = selector => page.locator(selector)[phone ? 'tap' : 'click']({ force: true });
  await wait(page, 2000);
  const narrow = await page.evaluate(() => ({
    wide: document.documentElement.scrollWidth > innerWidth,
    chip: document.querySelector('.by-chip').getBoundingClientRect().toJSON(),
    hint: document.querySelector('.by-vink')?.getBoundingClientRect().toJSON(),
  }));
  check(
    `${label}: 320 wide: no sideways page, chip and hint inside`,
    !narrow.wide &&
      narrow.chip.left >= 0 &&
      narrow.chip.right <= 320 &&
      (!narrow.hint || (narrow.hint.left >= 0 && narrow.hint.right <= 320)),
    JSON.stringify(narrow),
  );
  check(
    `${label}: 320 wide: no word alone on a line`,
    (await singleLine(page, '.by-steder, .by-fest')).length === 0 &&
      (await oneRow(page, '.by-vink')),
  );
  await tap('.by-chip');
  await wait(page, 300);
  const narrowCard = await page.evaluate(() =>
    document.querySelector('.by-kort').getBoundingClientRect().toJSON(),
  );
  check(
    `${label}: 320 wide: card inside the screen`,
    narrowCard.left >= 0 && narrowCard.right <= 320 && narrowCard.bottom <= 640,
    JSON.stringify(narrowCard),
  );
  await snap(page, `spil-320-${suffix}.png`);
  await clean(visit, `${label} 320`);
  await visit.context.close();
};

const realTouch = async ctx => {
  const { label } = ctx;
  const browser = await chromium.launch();
  const touch = await openTown(browser, BASE, devices['iPhone 13']);
  await load(touch.page, BASE);
  const real = await touch.page.evaluate(() => ({
    y: scrollY,
    left: document.querySelector('.gade-strip').scrollLeft,
  }));
  await realSwipe(touch.context, touch.page, 3, -150);
  await wait(touch.page, 250);
  const lifted = await touch.page.evaluate(() => ({
    y: scrollY,
    left: document.querySelector('.gade-strip').scrollLeft,
    chip: document.querySelector('.by-tal').textContent,
    vv: window.visualViewport.offsetTop,
  }));
  await wait(touch.page, 800);
  check(
    `${label}: real touch swipe up jumps, takes the gate slice, page stays`,
    lifted.chip === '1' &&
      lifted.y === real.y &&
      Math.abs(lifted.left - real.left) < 2 &&
      lifted.vv === 0,
    JSON.stringify([real, lifted]),
  );
  const first = await touch.page.evaluate(() => document.querySelector('.gade-strip').scrollLeft);
  await realSwipe(touch.context, touch.page, -170, 6);
  await wait(touch.page, 1400);
  const second = await touch.page.evaluate(() => document.querySelector('.gade-strip').scrollLeft);
  check(
    `${label}: real touch swipe sideways still walks`,
    second > first + 30,
    `${first} ${second}`,
  );
  await clean(touch, `${label} real touch`);
  await touch.context.close();
  await browser.close();
};

const run = async (label, engine, options, phone, suffix) => {
  const browser = await engine.launch();
  const ctx = { browser, options, label, phone, suffix };
  ctx.start = await firstVisit(ctx);
  await cheeseWalk(ctx);
  await cheeseCelebration(ctx);
  await townCelebration(ctx);
  await darkPictures(ctx);
  await midJumpPicture(ctx);
  await reducedMotion(ctx);
  await narrowScreen(ctx);
  if (phone) await realTouch(ctx);
  await browser.close();
};

if (wanted('chromium desktop'))
  await run(
    'chromium desktop',
    chromium,
    { viewport: { width: 1440, height: 900 } },
    false,
    'desk',
  );
if (wanted('webkit iPhone'))
  await run('webkit iPhone', webkit, devices['iPhone 13'], true, 'iphone');
finish();
