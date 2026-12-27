import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { roundArrows } from './arrows.mjs';
import { ground } from './ground.mjs';
import { walksOn } from './left-behind.mjs';
import {
  check,
  finish,
  open,
  pressOn,
  load,
  toStreet,
  state,
  settled,
  atDoor,
  shot,
  lonelyWords,
  HREFS,
  LAST,
} from './common.mjs';

const shapeOfTheStreet = async (view, page) => {
  const { label, phone } = view;
  const structure = await page.evaluate(() => {
    const section = document.querySelector('section.gade');
    const strip = section.querySelector('.gade-strip');
    const stops = [...section.querySelectorAll('.univers-kort .uk')];
    const links = [...section.querySelectorAll('.univers-kort .hus')];
    return {
      sections: document.querySelectorAll('section.gade').length,
      height: Math.round(section.getBoundingClientRect().height),
      vh: innerHeight,
      hrefs: stops.map(a => a.getAttribute('href') || a.dataset.gade),
      facades: [...section.querySelectorAll('.univers-kort > li')].filter(li =>
        li.querySelector('svg.facade use[href*="gade.svg"]'),
      ).length,
      buns: links.filter(a => a.querySelector('img[src^="assets/bun-"]')).length,
      doors: links.filter(a => a.querySelector('.doerblad .doer')).length,
      sideways: document.documentElement.scrollWidth > innerWidth,
      strip: strip.scrollWidth > strip.clientWidth,
      stripTab: strip.getAttribute('tabindex'),
      arrows: [...section.querySelectorAll('.gade-pil')].map(b => b.getAttribute('aria-label')),
      hint: getComputedStyle(section.querySelector('.gade > p .rul')).display !== 'none',
      swipe: getComputedStyle(section.querySelector('.gade > p .swipe')).display !== 'none',
      snap: getComputedStyle(strip).scrollSnapType,
      bottoms: [...section.querySelectorAll('.univers-kort > li')].map(li =>
        Math.round(li.getBoundingClientRect().bottom),
      ),
    };
  });
  check(label + ' one street section', structure.sections === 1);
  check(
    label + ' the street is exactly one screen tall',
    Math.abs(structure.height - structure.vh) <= 1,
    `${structure.height} vs ${structure.vh}`,
  );
  check(
    label + ' the stops in order',
    JSON.stringify(structure.hrefs) === JSON.stringify(HREFS),
    structure.hrefs.join(),
  );
  check(
    label + ' every building has a facade, every shop a bun and a door',
    structure.facades === 15 && structure.buns === 10 && structure.doors === 10,
    JSON.stringify([structure.facades, structure.buns, structure.doors]),
  );
  check(
    label + ' the strip scrolls sideways, the page does not',
    structure.strip && !structure.sideways && structure.stripTab === '-1',
  );
  check(
    label + ' houses stand on one pavement',
    Math.max(...structure.bottoms) - Math.min(...structure.bottoms) <= 2,
    structure.bottoms.join(),
  );
  check(
    label + ' arrows are labelled',
    JSON.stringify(structure.arrows) === JSON.stringify(['Gå til Havnen', 'Næste hus']),
    structure.arrows.join(),
  );
  check(
    label + ' hint names the gesture',
    phone ? structure.swipe && !structure.hint : structure.hint && !structure.swipe,
    JSON.stringify([structure.hint, structure.swipe]),
  );
  check(
    label + ' no snapping: the free walk is driven by the script',
    structure.snap === 'none',
    structure.snap,
  );
  check(label + ' no word alone on a line', (await lonelyWords(page)).length === 0);
};

const firstHouse = async (view, page, troubles) => {
  const { label, suffix } = view;
  await toStreet(page);
  const s = await state(page);
  check(
    label + ' start: first house lit, walker at its door',
    s.cur === 0 && atDoor(s),
    JSON.stringify(s),
  );
  check(
    label + ' start: both arrows there, next arrow waving',
    !s.prevHidden && !s.nextHidden && s.vink,
  );
  const hit = await page.evaluate(() => {
    const r = document.querySelector('.gade-pil.hoejre').getBoundingClientRect();
    const bar = document.querySelector('footer .mini')?.getBoundingClientRect();
    const door = (
      document.querySelector('.taendt .doerblad') || document.querySelector('.taendt.uk')
    ).getBoundingClientRect();
    const board = (
      document.querySelector('.taendt .hus span') || document.querySelector('.borg-banner')
    ).getBoundingClientRect();
    const meets = (a, b) =>
      a &&
      b &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0 &&
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0;
    return {
      arrow: Math.min(r.width, r.height),
      barOverDoor: meets(bar, door),
      barOverBoard: meets(bar, board),
    };
  });
  check(label + ' arrows are at least 44px', hit.arrow >= 44, hit.arrow);
  check(
    label + ' the capsule bar covers neither door nor board',
    !hit.barOverDoor && !hit.barOverBoard,
  );
  await shot(page, troubles, label, `test-${suffix}-start.png`);
};

const arrowsWalk = async (view, page) => {
  const { label, press } = view;
  const pageY = (await state(page)).pageY;
  let s;
  await press('.gade-pil.hoejre');
  await page.waitForTimeout(300);
  const mid = await state(page);
  await settled(page, 900);
  s = await state(page);
  check(
    label + ' next arrow: second house lit, walker at its door',
    s.cur === 1 && atDoor(s),
    JSON.stringify(s),
  );
  check(
    label + ' next arrow: the street moves, it does not jump',
    mid.sl > 0 && mid.sl < s.sl,
    `${mid.sl} -> ${s.sl}`,
  );
  check(
    label + ' next arrow: the walker walks while moving, stands still after',
    mid.gaar && !s.gaar,
  );
  check(label + ' next arrow: the waving stops, the page stays', !s.vink && s.pageY === pageY);
  await press('.gade-pil.hoejre');
  await settled(page, 900);
  await press('.gade-pil.venstre');
  await page.waitForTimeout(150);
  const backMid = await state(page);
  await settled(page, 900);
  s = await state(page);
  check(
    label + ' back arrow: one house back, facing left on the way',
    s.cur === 1 && atDoor(s) && backMid.back,
    JSON.stringify([s.cur, backMid.back]),
  );
};

const keysWalk = async (view, page, troubles) => {
  const { label, suffix, options } = view;
  let s;
  await page.keyboard.press('ArrowRight');
  await settled(page, 900);
  s = await state(page);
  check(label + ' ArrowRight steps a house', s.cur === 2 && atDoor(s), JSON.stringify(s));
  await page.keyboard.press('ArrowLeft');
  await settled(page, 900);
  s = await state(page);
  check(label + ' ArrowLeft steps back', s.cur === 1 && atDoor(s), s.cur);
  const timing = page.evaluate(
    () =>
      new Promise(resolve => {
        const gaps = [];
        const start = performance.now();
        let last = start;
        const tick = now => {
          gaps.push(now - last);
          last = now;
          if (now - start < 700) requestAnimationFrame(tick);
          else resolve(gaps);
        };
        requestAnimationFrame(tick);
      }),
  );
  await page.keyboard.press('End');
  const gaps = await timing;
  await settled(page, 1200);
  s = await state(page);
  check(
    label + ' End: last house lit, walker at its door, next arrow stays (Gå videre)',
    s.cur === LAST && atDoor(s) && !s.nextHidden && !s.prevHidden,
    JSON.stringify(s),
  );
  check(
    label + ' End: the street stops at its edge and the walker walks on',
    s.sl === s.town && s.walkerX > options.viewport.width * 0.5,
    `${s.sl}/${s.town} walker ${s.walkerX}`,
  );
  check(
    label + ' End: smooth frames during the walk',
    gaps.length >= 25 && Math.max(...gaps.slice(1)) < 120,
    `${gaps.length} frames, max gap ${Math.round(Math.max(...gaps.slice(1)))}`,
  );
  await shot(page, troubles, label, `test-${suffix}-end.png`);
  await page.keyboard.press('Home');
  await settled(page, 1400);
  s = await state(page);
  check(
    label + ' Home: first house again',
    s.cur === 0 && atDoor(s) && !s.prevHidden,
    JSON.stringify(s),
  );
};

const wheelWalks = async (view, page) => {
  const { label } = view;
  const pageY = (await state(page)).pageY;
  let s;
  await page.mouse.move(720, 500);
  await page.mouse.wheel(0, 120);
  await settled(page, 900);
  s = await state(page);
  check(
    label + ' a wheel notch walks one house and keeps the page in place',
    s.cur === 1 && atDoor(s) && s.pageY === pageY,
    JSON.stringify(s),
  );
  await page.mouse.wheel(0, 120);
  await settled(page, 900);
  s = await state(page);
  check(label + ' a second notch walks on', s.cur === 2 && atDoor(s), s.cur);
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, 25);
    await page.waitForTimeout(40);
  }
  await settled(page, 900);
  s = await state(page);
  check(
    label + ' a trackpad scroll carries the street on and keeps the page in place',
    s.cur >= 3 && s.lit === 1 && s.pageY === pageY,
    JSON.stringify(s),
  );
  await page.mouse.wheel(400, 0);
  await settled(page, 1000);
  s = await state(page);
  check(
    label + ' a sideways scroll carries the street on too',
    s.lit === 1 && s.cur >= 3,
    JSON.stringify(s),
  );
  await page.keyboard.press('Home');
  await settled(page, 1400);
  await page.mouse.wheel(0, -120);
  await settled(page, 1600);
  s = await state(page);
  check(
    label + ' wheel up at the first house walks to the barrier and keeps the page in place',
    s.cur === 0 && s.walkerX < s.doorX - 100 && s.pageY === pageY,
    JSON.stringify(s),
  );
  await page.keyboard.press('Home');
  await settled(page, 1400);
  s = await state(page);
  check(
    label + ' back on the street: first house, walker at the door',
    s.cur === 0 && atDoor(s),
    JSON.stringify(s),
  );
};

const tabWalks = async (view, page) => {
  const { label } = view;
  let focusedHouse = -1;
  for (let i = 0; i < 40 && focusedHouse < 0; i++) {
    await page.keyboard.press('Tab');
    focusedHouse = await page.evaluate(() =>
      [...document.querySelectorAll('.univers-kort .uk')].indexOf(document.activeElement),
    );
  }
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await settled(page, 900);
  const s = await state(page);
  const focused = await page.evaluate(() => ({
    index: [...document.querySelectorAll('.univers-kort .uk')].indexOf(document.activeElement),
    visible: (() => {
      const r = document.activeElement.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth;
    })(),
    ring: document.activeElement.matches(':focus-visible'),
  }));
  check(
    label + ' Tab walks the street: the focused house is lit, at the door and visible',
    focusedHouse === 0 &&
      focused.index === 3 &&
      s.cur === 3 &&
      atDoor(s) &&
      focused.visible &&
      focused.ring,
    JSON.stringify([focusedHouse, focused, s.cur]),
  );
  await page.keyboard.press('Home');
  await settled(page, 1400);
};

const swipeWalks = async (view, page, troubles) => {
  const { label, suffix } = view;
  let s;
  await page.evaluate(() => {
    const strip = document.querySelector('.gade-strip');
    strip.scrollLeft = strip.scrollLeft + 640;
  });
  await settled(page, 1200);
  s = await state(page);
  check(label + ' a swipe lights the nearest house', s.cur >= 2 && s.lit === 1, JSON.stringify(s));
  await page.evaluate(() => {
    const strip = document.querySelector('.gade-strip');
    strip.scrollLeft = strip.scrollWidth;
  });
  await settled(page, 1200);
  s = await state(page);
  check(
    label + ' swiped to the end: the last house is lit and the next arrow stays (Gå videre)',
    s.sl === s.max && s.cur === LAST && s.lit === 1 && !s.nextHidden,
    JSON.stringify(s),
  );
  s = await state(page);
  check(
    label + ' at the end the last house stays lit and the next arrow stays',
    s.cur === LAST && s.lit === 1 && !s.nextHidden,
    JSON.stringify(s),
  );
  await shot(page, troubles, label, `test-${suffix}-end.png`);
  await page.evaluate(() => {
    document.querySelector('.gade-strip').scrollLeft = 0;
  });
  await settled(page, 1200);
  s = await state(page);
  check(
    label + ' swiped home: first house lit, back arrow stays',
    s.cur === 0 && s.lit === 1 && !s.prevHidden,
    JSON.stringify(s),
  );
};

const houseAndBack = async (view, page, troubles) => {
  const { label, suffix, press } = view;
  await press('.univers-kort a.h-galaksen');
  await page.waitForTimeout(80);
  const opening = await page.evaluate(() =>
    document.documentElement.classList.contains('husintro'),
  );
  await page.waitForURL(/galaksen\/$/, { timeout: 6000 }).catch(() => {});
  check(
    label + ' a click starts the film and then the page',
    opening && /galaksen\/$/.test(page.url()),
    `${opening} ${page.url()}`,
  );
  await page.goBack();
  await page.waitForSelector('.gade .hus');
  await settled(page, 1200);
  const s = await state(page);
  const stamp = await page.evaluate(() => {
    const li = document.querySelector('.univers-kort a.h-galaksen').parentElement;
    return {
      besoegt: li.classList.contains('besoegt'),
      text: getComputedStyle(li.querySelector('.hus'), '::after').content,
      others: document.querySelectorAll('.univers-kort > li.besoegt').length,
      ind: document.querySelectorAll('.univers-kort > li.ind').length,
    };
  });
  check(
    label + ' back: the street remembers the house',
    s.cur === 7 && atDoor(s),
    JSON.stringify(s),
  );
  check(
    label + ' back: the visited house wears its stamp, door shut',
    stamp.besoegt && /Besøgt/.test(stamp.text) && stamp.others === 1 && stamp.ind === 0,
    JSON.stringify(stamp),
  );
  await shot(page, troubles, label, `test-${suffix}-besoegt.png`);
};

const mapHouseAndBack = async (view, page) => {
  const { label, press } = view;
  await press('.gade-pil.hoejre');
  await settled(page, 900);
  await press('.gade-pil.hoejre');
  await settled(page, 900);
  await press('.univers-kort .sal.s1');
  await page.waitForTimeout(1800);
  const map = await page.evaluate(() => ({
    inert: document.querySelector('main').inert,
    url: location.pathname + location.hash,
    ind: document.querySelectorAll('.univers-kort > li.ind').length,
  }));
  check(
    label + ' a map house opens the map layer instead',
    map.inert && map.url.startsWith('/kort/') && map.ind === 0,
    JSON.stringify(map),
  );
  await page.goBack();
  await page.waitForTimeout(3600);
  const s = await state(page);
  const afterMap = await page.evaluate(() => document.querySelector('main').inert);
  check(
    label + ' back from the map: the street is live again at the same house',
    !afterMap && s.cur === 2 && atDoor(s),
    JSON.stringify([afterMap, s.cur]),
  );
};

const foreground = async view => {
  const { label, phone, browser, options } = view;
  const props = await open(browser, options, new Date('2026-12-12T10:00:00+01:00'));
  await load(props.page);
  await toStreet(props.page);
  const rests = [];
  for (let i = 0; i <= LAST; i++) {
    rests.push(
      await props.page.evaluate(() => {
        const cap = document.querySelector('footer .mini').getBoundingClientRect();
        const motto = document.querySelector('footer .motto').getBoundingClientRect();
        const arrows = [...document.querySelectorAll('.gade-pil')]
          .map(e => e.getBoundingClientRect())
          .filter(r => r.width);
        const walker = document.querySelector('.bollenaut').getBoundingClientRect();
        const houses = [...document.querySelectorAll('.univers-kort .uk')].map(stop =>
          stop.classList.contains('hus') ? stop.parentElement : stop,
        );
        const clash = (r, z, m) => r.left < z.right + m && r.right > z.left - m;
        const hits = [...document.querySelectorAll('.gade-forgrund .pynt')]
          .map(e => ({ name: e.classList[2], r: e.getBoundingClientRect() }))
          .filter(({ r }) => r.width && r.right > 0 && r.left < innerWidth)
          .filter(
            ({ r }) =>
              clash(r, cap, 96) ||
              clash(r, motto, 96) ||
              clash(r, walker, 0) ||
              arrows.some(a => clash(r, a, 0)),
          )
          .map(({ name }) => name);
        return { cur: houses.findIndex(h => h.classList.contains('taendt')), hits };
      }),
    );
    await props.page.evaluate(() => document.querySelector('.gade-pil.hoejre').click());
    await props.page.waitForTimeout(1100);
  }
  const shown = await props.page.evaluate(
    () =>
      [...document.querySelectorAll('.gade-forgrund .pynt')].filter(
        e => getComputedStyle(e).display !== 'none',
      ).length,
  );
  check(
    label +
      ' foreground: nothing rests by the capsule, the motto, the arrows or the Bollenaut, at every stop',
    rests.map(r => r.cur).join() === [...Array(LAST + 1).keys()].join() &&
      rests.every(r => !r.hits.length),
    JSON.stringify(rests.filter(r => r.hits.length)),
  );
  check(
    label + ' foreground: props make way for the corner arrows, some stay on computers',
    phone || shown >= 1,
    String(shown),
  );
  check(label + ' foreground: no errors', props.troubles.length === 0, props.troubles.join(' | '));
  await props.context.close();
};

const skies = async view => {
  const { label, suffix, browser, options } = view;
  for (const [name, time, dark, want] of [
    ['light morning', '2026-12-12T08:30:00+01:00', false, { phase: 'dag', season: 'vinter,jul' }],
    ['light evening', '2026-12-12T15:40:00+01:00', false, { phase: 'dag', season: 'vinter,jul' }],
    ['light night', '2026-12-12T21:00:00+01:00', false, { phase: 'dag', season: 'vinter,jul' }],
    ['july', '2026-07-12T12:00:00+02:00', false, { phase: 'dag', season: '' }],
    ['february', '2027-02-10T12:00:00+01:00', false, { phase: 'dag', season: 'vinter' }],
    ['dark morning', '2026-12-12T10:00:00+01:00', true, { phase: 'nat', season: 'vinter,jul' }],
    ['night', '2026-12-12T21:00:00+01:00', true, { phase: 'nat', season: 'vinter,jul' }],
  ]) {
    const run = await open(browser, options, new Date(time), dark);
    await load(run.page);
    await toStreet(run.page);
    const got = await state(run.page);
    const sky = await run.page.evaluate(() => ({
      sun: +getComputedStyle(document.querySelector('.gade-himmel .sol')).opacity,
      moon: +getComputedStyle(document.querySelector('.gade-himmel .maane')).opacity,
      snow: getComputedStyle(document.querySelector('.gade-sne')).display,
      lights: getComputedStyle(document.querySelector('.gade'))
        .getPropertyValue('--jul-lys')
        .trim(),
    }));
    check(
      label + ' ' + name + ': phase and season',
      got.phase.join() === want.phase && got.season.join() === want.season && atDoor(got),
      JSON.stringify([got.phase, got.season, got.cur]),
    );
    check(
      label + ' ' + name + ': sun by day, moon by night',
      want.phase === 'nat' ? sky.moon === 1 && sky.sun === 0 : sky.sun === 1 && sky.moon === 0,
      JSON.stringify(sky),
    );
    check(
      label + ' ' + name + ': snow in winter only',
      (sky.snow !== 'none') === want.season.includes('vinter'),
      sky.snow,
    );
    if (name === 'night') await shot(run.page, run.troubles, label, `test-${suffix}-nat.png`);
    check(label + ' ' + name + ': no errors', run.troubles.length === 0, run.troubles.join(' | '));
    await run.context.close();
  }
};

const reducedMotion = async view => {
  const { label, phone, browser, options } = view;
  const calm = await open(
    browser,
    { ...options, reducedMotion: 'reduce' },
    new Date('2026-12-12T10:00:00+01:00'),
  );
  await load(calm.page);
  await toStreet(calm.page);
  await calm.page.waitForTimeout(600);
  const calmState = await state(calm.page);
  const running = await calm.page.evaluate(() => ({
    anims: document
      .querySelector('.gade')
      .getAnimations({ subtree: true })
      .filter(a => a.playState === 'running').length,
    snow: getComputedStyle(document.querySelector('.gade-sne')).display,
    skyline: document.querySelector('.gade-skyline').style.transform,
  }));
  check(
    label + ' reduced motion: nothing animates, no snow, no parallax',
    running.anims === 0 && running.snow === 'none' && !running.skyline,
    JSON.stringify(running),
  );
  const pressCalm = async selector => {
    const target = calm.page.locator(selector);
    if (phone) await target.tap({ force: true });
    else await target.click({ force: true });
  };
  await pressCalm('.gade-pil.hoejre');
  await calm.page.waitForTimeout(150);
  const calmAfter = await state(calm.page);
  check(
    label + ' reduced motion: the arrow still moves the street, at once',
    calmState.cur === 0 && calmAfter.cur === 1 && atDoor(calmAfter) && !calmAfter.gaar,
    JSON.stringify(calmAfter),
  );
  check(
    label + ' reduced motion: no errors',
    calm.troubles.length === 0,
    calm.troubles.join(' | '),
  );
  await calm.context.close();
};

const tinyScreen = async view => {
  const { label, browser, options } = view;
  const small = await open(
    browser,
    { ...options, viewport: { width: 320, height: 568 } },
    new Date('2026-12-12T10:00:00+01:00'),
  );
  await load(small.page);
  await toStreet(small.page);
  const tiny = await state(small.page);
  const fit = await small.page.evaluate(() => {
    const hint = document.querySelector('.gade > p').getBoundingClientRect();
    const tops = [...document.querySelectorAll('.hus')].map(h => h.getBoundingClientRect().top);
    const sign = document.querySelector('.skilt').getBoundingClientRect();
    return {
      hintClear: !hint.height || hint.bottom <= Math.min(...tops),
      signClear: sign.left >= 0 && sign.right <= innerWidth,
      sideways: document.documentElement.scrollWidth > innerWidth,
    };
  });
  check(
    label + ' 320 wide: street fits, hint and sign clear, walker at the door',
    atDoor(tiny) && fit.hintClear && fit.signClear && !fit.sideways,
    JSON.stringify([tiny.cur, fit]),
  );
  check(label + ' 320 wide: no word alone on a line', (await lonelyWords(small.page)).length === 0);
  await shot(small.page, small.troubles, label, 'test-320.png');
};

const lowLaptop = async view => {
  const { label, browser } = view;
  const laptop = await open(
    browser,
    { viewport: { width: 1280, height: 680 } },
    new Date('2026-12-12T10:00:00+01:00'),
  );
  await load(laptop.page);
  await toStreet(laptop.page);
  const low = await state(laptop.page);
  const fit = await laptop.page.evaluate(() => {
    const hint = document.querySelector('.gade > p').getBoundingClientRect();
    const tops = [...document.querySelectorAll('.hus')].map(h => h.getBoundingClientRect().top);
    return {
      hintClear: !hint.height || hint.bottom <= Math.min(...tops),
      sideways: document.documentElement.scrollWidth > innerWidth,
    };
  });
  check(
    label + ' 680 tall: street fits under the hint',
    atDoor(low) && fit.hintClear && !fit.sideways,
    JSON.stringify([low.cur, fit]),
  );
  check(
    label + ' 680 tall: no word alone on a line',
    (await lonelyWords(laptop.page)).length === 0,
  );
  await laptop.context.close();
};

const walkThroughTheStreet = async view => {
  const { label, phone, browser, options } = view;
  const { context, page, troubles } = await open(
    browser,
    options,
    new Date('2026-12-12T10:00:00+01:00'),
  );
  const press = pressOn(page, phone);
  const here = { ...view, press };
  await load(page);
  await shapeOfTheStreet(here, page);
  await firstHouse(here, page, troubles);
  await arrowsWalk(here, page);
  if (phone) await swipeWalks(here, page, troubles);
  else {
    await keysWalk(here, page, troubles);
    await wheelWalks(here, page);
    await tabWalks(here, page);
  }
  await houseAndBack(here, page, troubles);
  await mapHouseAndBack(here, page);
  check(
    label + ' no errors or violations in the walk',
    troubles.length === 0 && (await page.evaluate(() => window.__violations.length)) === 0,
    troubles.join(' | '),
  );
  await context.close();
};

for (const [label, engine, options] of [
  ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
  ['webkit iPhone', webkit, devices['iPhone 13']],
]) {
  const phone = label.includes('iPhone');
  const suffix = phone ? 'iphone' : 'desk';
  const browser = await engine.launch();
  const view = { label, phone, suffix, browser, options };
  await walkThroughTheStreet(view);
  await foreground(view);
  await skies(view);
  await reducedMotion(view);
  if (phone) await tinyScreen(view);
  else await lowLaptop(view);
  await ground(view);
  await roundArrows(view);
  await walksOn(view);
  await browser.close();
}
finish();
