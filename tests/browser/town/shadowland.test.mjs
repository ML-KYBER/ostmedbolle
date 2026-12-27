import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import { currentStop, standStill, walkTo, welcomeOver } from '../../support/town/walk.mjs';
import { createSuite, wanted } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'skygge/suite');
const STUDIO = 'https://studio.ostmedbolle.dk';

const { check, finish } = createSuite();

const STUDIO_STAND_IN = '<!doctype html><title>BMO Studio</title><p>Studio</p>';

const open = async (browser, options, { dark = false, calm = false, now } = {}) => {
  const visitor = await openVisitor(browser, BASE, {
    device: { ...options, reducedMotion: calm ? 'reduce' : 'no-preference' },
    dark,
    now,
  });
  await visitor.context.route(/\/api\/(stat|samtykke)\.php/, route =>
    route.fulfill({ status: 204, body: '' }),
  );
  await visitor.context.route(/^https:\/\/studio\.ostmedbolle\.dk\//, route =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: STUDIO_STAND_IN,
    }),
  );
  return visitor;
};

const load = async page => {
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .hus');
  await welcomeOver(page);
  await page.waitForTimeout(1200);
};

const look = page =>
  page.evaluate(() => {
    const box = selector => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      return r ? { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null;
    };
    const running = selector =>
      [...document.querySelectorAll(selector)].filter(svg =>
        svg.getAnimations().some(a => a.playState === 'running'),
      ).length;
    return {
      dusk: +getComputedStyle(document.querySelector('.skumring')).opacity,
      skyline: +getComputedStyle(document.querySelector('.gade-skyline')).opacity,
      gate: box('.skygge-port'),
      tag: box('.skygge-port b'),
      label: box('.skygge-port span'),
      walker: box('.bollenaut'),
      guard: box('.vogter'),
      post: box('.vejskilt'),
      board: box('.vejskilt b'),
      word: document.querySelector('.vejskilt b').scrollWidth,
      castle: running('.skyggeborg .tp'),
      land: running('.skygge .tp'),
      vw: innerWidth,
      vh: innerHeight,
    };
  });

const sample = (page, ms) =>
  page.evaluate(
    ms =>
      new Promise(done => {
        const out = [];
        const start = performance.now();
        const dusk = document.querySelector('.skumring');
        const tick = () => {
          const t = performance.now() - start;
          out.push([Math.round(t), +getComputedStyle(dusk).opacity]);
          if (t < ms) requestAnimationFrame(tick);
          else done(out);
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );

const crossing = (points, from, to) => {
  const moving = points.filter(([, v]) => Math.abs(v - from) > 0.01);
  const arrived = points.find(([, v]) => Math.abs(v - to) <= 0.01);
  const steady = points.every(
    ([, v], i) => !i || (to > from ? v >= points[i - 1][1] - 0.01 : v <= points[i - 1][1] + 0.01),
  );
  return {
    steady,
    arrived: Boolean(arrived),
    span: moving.length && arrived ? arrived[0] - moving[0][0] : -1,
  };
};

const townShape = page =>
  page.evaluate(() => {
    const rect = el => {
      const r = el.getBoundingClientRect();
      return [r.width, r.height, r.bottom];
    };
    const stops = [...document.querySelectorAll('.univers-kort .uk')];
    const land = document.querySelector('.univers-kort > li.skygge');
    return {
      last: stops.at(-1)?.matches('.skygge-port') ? stops.at(-1).href : '',
      count: stops.length,
      landStops: land.querySelectorAll('.uk').length,
      landHidden: land.querySelector('.lag').getAttribute('aria-hidden'),
      guard: land.querySelector('.vogter')?.getAttribute('aria-label') || '',
      borg: rect(document.querySelector('.univers-kort > li.borg')),
      shadow: rect(document.querySelector('.univers-kort > li.skyggeborg')),
      land: rect(land),
      kiosk: rect(document.querySelector('.univers-kort > li.kiosk')),
      dock: document.querySelectorAll('footer .mini > *').length,
      studioInFooter: document.querySelectorAll(`footer a[href*="studio.ostmedbolle.dk"]`).length,
      chip: document.querySelector('.by-chip .by-n')?.textContent || '',
      list: [...document.querySelectorAll('.by-sted .by-navn')].map(n => n.textContent),
      name: document.querySelector('.skygge-port')?.textContent.trim(),
    };
  });

const landAndCastle = async (page, { label }) => {
  const shape = await townShape(page);
  check(
    `${label}: the last stop is the Skyggeborgen gate to the studio`,
    shape.last === `${STUDIO}/`,
    shape.last,
  );
  check(`${label}: 17 stops`, shape.count === 17, shape.count);
  check(
    `${label}: Skyggelandet has no stop, and screen readers meet only Vogteren there`,
    shape.landStops === 0 && shape.landHidden === 'true' && shape.guard === 'Snak med Vogteren',
  );
  check(
    `${label}: Skyggeborgen is as big as Bolleborgen`,
    Math.abs(shape.shadow[0] - shape.borg[0]) <= 1 &&
      Math.abs(shape.shadow[1] - shape.borg[1]) <= 1,
    JSON.stringify([shape.borg, shape.shadow]),
  );
  check(
    `${label}: Skyggelandet keeps its drawing's shape`,
    Math.abs(shape.land[0] / shape.land[1] - 900 / 420) < 0.03,
    JSON.stringify(shape.land),
  );
  check(
    `${label}: land, castle and kiosk stand on one ground line`,
    Math.abs(shape.land[2] - shape.kiosk[2]) <= 2 &&
      Math.abs(shape.shadow[2] - shape.kiosk[2]) <= 2,
    JSON.stringify([shape.kiosk, shape.land, shape.shadow]),
  );
  check(
    `${label}: the dock has three buttons and no studio key`,
    shape.dock === 3 && shape.studioInFooter === 0,
    `${shape.dock} ${shape.studioInFooter}`,
  );
  check(`${label}: the chip still counts 12 places`, /^\d+\/12$/.test(shape.chip), shape.chip);
  check(
    `${label}: the place list ends with Skyggeborgen and Bollehavet`,
    shape.list.slice(-2).join() === 'Skyggeborgen,Bollehavet',
    shape.list.join(),
  );
  check(
    `${label}: the gate reads Skyggeborgen and BMO Studio`,
    /Skyggeborgen\s*BMO Studio/.test(shape.name || ''),
    shape.name,
  );
};

const atTheGate = async (page, { label, calm }) => {
  await page.keyboard.press('End');
  await page.waitForTimeout(calm ? 900 : 3000);
  const at = await look(page);
  check(
    `${label}: End walks to the gate`,
    (await currentStop(page)) === 16,
    await currentStop(page),
  );
  check(
    `${label}: dusk has fallen at the gate`,
    at.dusk >= 0.8 && at.skyline <= 0.2,
    JSON.stringify([at.dusk, at.skyline]),
  );
  check(
    `${label}: the gate is at least 44 px`,
    at.gate.w >= 44 && at.gate.h >= 44,
    JSON.stringify(at.gate),
  );
  check(
    `${label}: name and label are on screen and apart`,
    [at.tag, at.label].every(b => b.l >= 0 && b.r <= at.vw && b.t >= 0 && b.b <= at.vh) &&
      at.tag.b <= at.label.t,
    JSON.stringify([at.tag, at.label]),
  );
  const middle = at.walker.l + at.walker.w / 2;
  check(
    `${label}: the Bollenaut stands at the gate`,
    middle >= at.gate.l && middle <= at.gate.r,
    JSON.stringify([middle, at.gate]),
  );
  check(
    `${label}: a signpost past the gate points on to Bolleflugten`,
    at.post.l >= at.gate.r && at.post.r <= at.vw && at.word <= at.board.w + 1,
    JSON.stringify([at.gate, at.post, at.word, at.board.w, at.vw]),
  );
  check(
    `${label}: the signpost leaves Vogteren and the name of the castle free`,
    at.guard.r <= at.post.l && at.tag.b <= at.post.t + at.post.h * 0.16,
    JSON.stringify([at.guard, at.tag, at.post]),
  );
  if (calm)
    check(
      `${label}: nothing moves with reduced motion`,
      at.castle === 0 && at.land === 0,
      JSON.stringify([at.castle, at.land]),
    );
  else
    check(
      `${label}: the castle and the land come alive at the gate`,
      at.castle >= 8 && at.land >= 8,
      JSON.stringify([at.castle, at.land]),
    );
  const widths = [];
  for (let k = 0; k < 6; k++) {
    widths.push(await page.evaluate(() => document.querySelector('.gade-strip').scrollWidth));
    await page.waitForTimeout(250);
  }
  check(
    `${label}: the street keeps its width while the castle moves`,
    Math.max(...widths) - Math.min(...widths) <= 1,
    widths.join(),
  );
  await page.screenshot({ path: path.join(SHOTS, `${label.replace(/\W+/g, '-')}-gate.png`) });
  return at.dusk;
};

const outAndInAgain = async (page, { label, calm }, dusk) => {
  let watching = sample(page, 2600);
  await page.keyboard.press('ArrowLeft');
  const back = crossing(await watching, dusk, 0);
  const lit = await look(page);
  check(
    `${label}: one step back is Kiosken`,
    (await currentStop(page)) === 15,
    await currentStop(page),
  );
  check(
    `${label}: the light comes back at Kiosken`,
    lit.dusk <= 0.01 && lit.skyline >= 0.99,
    JSON.stringify([lit.dusk, lit.skyline]),
  );
  check(`${label}: dusk lifts steadily`, back.steady && back.arrived, JSON.stringify(back));
  if (calm)
    check(`${label}: with reduced motion the change is at once`, back.span <= 120, back.span);
  else
    check(
      `${label}: the walk out of the land is slow`,
      back.span >= 700 && back.span <= 2400,
      back.span,
    );

  watching = sample(page, 2600);
  await page.keyboard.press('ArrowRight');
  const into = crossing(await watching, 0, 0.82);
  check(
    `${label}: dusk falls steadily on the way in`,
    into.steady && into.arrived,
    JSON.stringify(into),
  );
  if (!calm)
    check(
      `${label}: the walk into the land is slow`,
      into.span >= 700 && into.span <= 2400,
      into.span,
    );
  await page.waitForTimeout(400);
  check(`${label}: back at the gate`, (await currentStop(page)) === 16, await currentStop(page));
};

const intoTheStudio = async (page, { label, calm, phone, dark }) => {
  const before = page.url();
  await page[phone ? 'tap' : 'click']('.skygge-port');
  if (!calm) {
    const dive = await page
      .waitForFunction(() => document.documentElement.classList.contains('ost-ud'), null, {
        timeout: 800,
      })
      .then(() => true)
      .catch(() => false);
    check(`${label}: the gate dives into the cheese`, dive);
  }
  const arrived = await page
    .waitForURL(/studio\.ostmedbolle\.dk/, { timeout: 6000 })
    .then(() => true)
    .catch(() => false);
  const target = new URL(page.url());
  check(`${label}: the gate opens BMO Studio`, arrived && target.origin === STUDIO, page.url());
  check(
    `${label}: the studio gets the theme`,
    target.searchParams.get('tema') === (dark ? 'dark' : 'light'),
    page.url(),
  );
  check(
    `${label}: the studio is told about the dive only when it ran`,
    (target.searchParams.get('fra') === 'ost') === !calm,
    page.url(),
  );
  if (arrived) {
    await page.goBack();
    await page.waitForSelector('.gade .uk');
    await page.waitForTimeout(1800);
    const at = await look(page);
    check(
      `${label}: back from the studio at the gate in dusk`,
      (await currentStop(page)) === 16 && at.dusk >= 0.8,
      JSON.stringify([await currentStop(page), at.dusk, before]),
    );
  }
};

const run = async (browser, label, options, { dark = false, calm = false, phone = false } = {}) => {
  const view = { label, dark, calm, phone };
  const { context, page, troubles, violations } = await open(browser, options, { dark, calm });
  await load(page);
  await landAndCastle(page, view);
  const dusk = await atTheGate(page, view);
  await outAndInAgain(page, view, dusk);
  await intoTheStudio(page, view);
  const broken = await violations();
  check(
    `${label}: no errors`,
    !troubles.length && broken.length === 0,
    troubles.concat(broken).join(' | '),
  );
  await context.close();
};

const snowfall = page =>
  page.evaluate(() => {
    const layer = document.querySelector('.gade-snefald');
    const box = layer.getBoundingClientRect();
    const flakes = [...layer.children].filter(flake => {
      const { display, opacity } = getComputedStyle(flake);
      return display !== 'none' && opacity > 0;
    });
    return {
      layers: flakes.length,
      light: +getComputedStyle(layer).opacity,
      right: box.right,
      land: document.querySelector('.univers-kort > li.skygge').getBoundingClientRect().left,
      vw: innerWidth,
      writes: window.__snowWrites,
    };
  });

const winter = async (browser, label, options) => {
  const now = new Date('2026-12-12T12:00:00');
  const { context, page } = await open(browser, options, { now });
  await load(page);
  await walkTo(page, 0, true);
  await page.waitForTimeout(1200);
  const falls = at => at.layers === 2 && at.light === 1 && Math.abs(at.right - at.vw) <= 1;
  const home = await snowfall(page);
  check(`${label}: snow falls at Bolleborgen in December`, falls(home), JSON.stringify(home));

  await page.evaluate(() => {
    window.__snowWrites = 0;
    new MutationObserver(list => {
      window.__snowWrites += list.length;
    }).observe(document.querySelector('.gade-snefald'), { attributeFilter: ['style'] });
  });
  await walkTo(page, 3);
  await standStill(page);
  const walked = await snowfall(page);
  check(
    `${label}: a walk in the town writes nothing to the snow`,
    falls(walked) && walked.writes === 0,
    JSON.stringify(walked),
  );

  await walkTo(page, 15, true);
  await page.waitForTimeout(600);
  const kiosk = await snowfall(page);
  check(
    `${label}: at Kiosken the snow stops where Skyggelandet begins`,
    kiosk.light === 1 && kiosk.land < kiosk.vw && Math.abs(kiosk.right - kiosk.land) <= 1,
    JSON.stringify(kiosk),
  );

  await page.keyboard.press('End');
  await standStill(page);
  const gate = await snowfall(page);
  check(`${label}: no snow at Skyggeborgen`, gate.light === 0, JSON.stringify(gate));

  await page.keyboard.press('Home');
  await standStill(page, { limit: 20_000 });
  const back = await snowfall(page);
  check(`${label}: the snow is back at Bolleborgen`, falls(back), JSON.stringify(back));
  await context.close();
};

const lyingDown = async browser => {
  for (const [width, height] of [
    [667, 375],
    [844, 390],
    [932, 430],
  ]) {
    const size = { width, height };
    const { context, page } = await open(browser, {
      ...devices['iPhone 13'],
      viewport: size,
      screen: size,
    });
    await load(page);
    await walkTo(page, 16, true);
    await page.waitForTimeout(900);
    const at = await page.evaluate(() => {
      const words = selector => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(selector));
        return range.getBoundingClientRect();
      };
      return {
        post: document.querySelector('.vejskilt').getBoundingClientRect().left,
        name: words('.skygge-port b').right,
        studio: words('.skygge-port span').right,
        word: words('.vejskilt b').right,
        edge: innerWidth,
      };
    });
    check(
      `phone lying down ${width}x${height}: the signpost leaves both names of the castle to be read`,
      at.name <= at.post + 6 && at.studio <= at.post + 6 && at.word <= at.edge,
      JSON.stringify(at),
    );
    await context.close();
  }
};

const chrome = await chromium.launch();
const safari = await webkit.launch();

const pick = (browser, label, options, setup) =>
  wanted(label) ? run(browser, label, options, setup) : null;

await pick(chrome, 'desk 1440', { viewport: { width: 1440, height: 900 } });
await pick(
  chrome,
  'desk 1280x720 dark',
  { viewport: { width: 1280, height: 720 } },
  { dark: true },
);
await pick(chrome, 'desk calm', { viewport: { width: 1440, height: 900 } }, { calm: true });
await pick(safari, 'iPhone 13', devices['iPhone 13'], { phone: true });
await pick(safari, 'iPhone SE dark', devices['iPhone SE (3rd gen)'], { phone: true, dark: true });
await pick(safari, 'iPhone calm', devices['iPhone 13'], { phone: true, calm: true });
if (wanted('winter desk'))
  await winter(chrome, 'winter desk', { viewport: { width: 1440, height: 900 } });
if (wanted('winter iPhone')) await winter(safari, 'winter iPhone', devices['iPhone 13']);
if (wanted('phone lying down')) await lyingDown(safari);
await chrome.close();
await safari.close();
finish();
