import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  DESK,
  loadStreet,
  openStreet,
  settle,
  walkAndSettle,
  where,
} from '../../../support/flugt/street.mjs';

const BASE = await siteAddress();
const STOPS = 17;
const GATE = STOPS - 1;

// Where the walker stands: [left, top, width, height] on the screen, on every stop and at the gate.
// On a phone the first stop has its own place, left of the others.
const SIZES = [
  {
    name: '1440',
    engine: chromium,
    device: DESK,
    walker: { top: 712.1, size: [88.3, 94.6], first: 387.9, town: 387.9, gate: 921.9 },
  },
  {
    name: '1024',
    engine: chromium,
    device: { viewport: { width: 1024, height: 768 } },
    walker: { top: 596.3, size: [72, 77.1], first: 271.2, town: 271.2, gate: 623.2 },
  },
  {
    name: '390',
    engine: webkit,
    device: devices['iPhone 13'],
    walker: { top: 507.3, size: [59.6, 63.8], first: 165.2, town: 212, gate: 212 },
  },
  {
    name: '320',
    engine: chromium,
    device: { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true },
    walker: { top: 486.7, size: [56.1, 60.1], first: 131.9, town: 170.3, gate: 170.3 },
  },
];
const FOREGROUND = [1, 2, 3, 4, 5, 6].map(n => {
  const kind = { 2: 'baenk', 4: 'cykel' }[n] ?? 'pullert';
  return `pynt ${kind} f${n}`;
});

const { check, begin, finish } = createSuite();

const snapshot = page =>
  page.evaluate(() => {
    const round = value => Math.round(value * 10) / 10;
    const box = element => {
      const r = element.getBoundingClientRect();
      return [round(r.left), round(r.top), round(r.width), round(r.height)];
    };
    return {
      stop: document.querySelector('.gade').dataset.stop,
      scroll: round(document.querySelector('.gade-strip').scrollLeft),
      walker: box(document.querySelector('.bollenaut')),
      dusk: getComputedStyle(document.querySelector('.skumring')).opacity,
      skyline: getComputedStyle(document.querySelector('.gade-skyline')).opacity,
      props: [...document.querySelectorAll('.gade-forgrund > *')].map(prop =>
        prop.getAttribute('class'),
      ),
      cheese: [...document.querySelectorAll('.spil-ost .skive')].map(slice => slice.dataset.ost),
      prev: document.querySelector('.gade-pil.venstre').className,
      next: document.querySelector('.gade-pil.hoejre').className,
    };
  });

const promised = (size, stop) => {
  const { walker } = size;
  const left = { 0: walker.first, [GATE]: walker.gate }[stop] ?? walker.town;
  return {
    stop: String(stop),
    walker: [left, walker.top, ...walker.size],
    dusk: stop === GATE ? '0.82' : '0',
    skyline: stop === GATE ? '0.15' : '1',
    prev: stop === 0 ? 'gade-pil venstre skjult' : 'gade-pil venstre',
    // The first stop waves at the visitor. At the gate the arrow has a check of its own.
    next: stop === 0 ? 'gade-pil hoejre vink' : 'gade-pil hoejre',
  };
};

const same = (name, expected, actual) =>
  name === 'walker'
    ? expected.every((value, index) => Math.abs(value - actual[index]) <= 0.5)
    : expected === actual;

const checkStop = (size, stop, seen, earlier) => {
  const at = `stop ${stop}`;
  const expected = promised(size, stop);
  if (stop === GATE) {
    check(`the right arrow stays at the gate`, !seen.next.includes('skjult'), seen.next);
    expected.next = seen.next;
  }
  check(
    `${at}: the same props, sideways free`,
    seen.props.join() === FOREGROUND.join(),
    seen.props,
  );
  check(
    `${at}: the cheese left only gets less, the gate's stays`,
    seen.cheese.includes('gate') &&
      (!earlier.length || seen.cheese.every(id => earlier.includes(id))),
    { before: earlier, now: seen.cheese },
  );
  for (const [name, value] of Object.entries(expected))
    check(`${at}: ${name} as written`, same(name, value, seen[name]), {
      expected: value,
      seen: seen[name],
    });
};

const checkBarricade = async page => {
  const bar = await page.evaluate(() => {
    const barricade = document.querySelector('.gade-sperre').getBoundingClientRect();
    const walker = document.querySelector('.bollenaut').getBoundingClientRect();
    return { left: barricade.left, right: barricade.right, walker: walker.left };
  });
  check('stop 0: the barricade stands left of him', bar.right <= bar.walker + 2, bar);
};

const checkGateByKey = async page => {
  await page.keyboard.press('End');
  await settle(page);
  const end = await where(page);
  check('End walks to the gate', end.stop === '16' && Math.abs(end.walker - end.gate) < 2, end);
};

const road = async (browser, size, dark) => {
  begin(`the road ${size.name} ${dark ? 'night' : 'day'}`);
  const { page, troubles, violations, close } = await openStreet(browser, BASE, size.device, {
    dark,
  });
  await loadStreet(page, BASE);
  const scrolls = [];
  let cheese = [];
  for (let stop = 0; stop < STOPS; stop++) {
    await walkAndSettle(page, stop);
    const seen = await snapshot(page);
    checkStop(size, stop, seen, cheese);
    cheese = seen.cheese;
    scrolls.push(seen.scroll);
    if (stop === 0) await checkBarricade(page);
  }
  check(
    "stop 0 scrolls the barricade's room and every stop goes further",
    scrolls[0] > 0 && scrolls.every((value, i) => i === 0 || value > scrolls[i - 1]),
    scrolls,
  );
  await checkGateByKey(page);
  const chip = await page.evaluate(() => document.querySelector('.by-n')?.textContent || '');
  check('the chip still counts 12 places', /\/12$/.test(chip), chip);
  check('no page errors', troubles.length === 0, troubles);
  const refused = await violations();
  check('no violations', refused.length === 0, refused);
  await close();
};

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  for (const size of SIZES.filter(size => size.engine === engine))
    for (const dark of [false, true]) await road(browser, size, dark);
  await browser.close();
}
finish();
