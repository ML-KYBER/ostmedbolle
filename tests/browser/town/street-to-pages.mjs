import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8911').replace(/\/$/, '');
const SAMPLES = 52;
const CUT_OFF = 0.55;
const LIT_AT_ONCE = `.gade .univers-kort > li .hus { transition: none !important; }`;
const FLAT = `.gade .univers-kort > li .lag, .gade .univers-kort > li .lag > * { will-change: auto !important; }`;
const DEVICES = {
  iphone: [webkit, { ...devices['iPhone 13'], deviceScaleFactor: 1 }],
  safari: [webkit, { viewport: { width: 1440, height: 900 } }],
  chrome: [chromium, { viewport: { width: 1440, height: 900 } }],
};
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};

const freeze = page =>
  page.evaluate(() => {
    const queue = new Map(),
      seen = new Map();
    let id = 1e6,
      now = performance.now();
    performance.now = () => now;
    window.requestAnimationFrame = work => (queue.set(++id, work), id);
    window.cancelAnimationFrame = n => void queue.delete(n);
    window.__step = ms => {
      now += ms;
      const work = [...queue.values()];
      queue.clear();
      for (const step of work) step(now);
      for (const animation of document.getAnimations()) {
        const at = seen.has(animation) ? seen.get(animation) + ms : +animation.currentTime || 0;
        if (!seen.has(animation)) animation.pause();
        seen.set(animation, at);
        if (at < animation.effect.getComputedTiming().endTime) animation.currentTime = at;
        else animation.finish();
      }
    };
  });

const walkThrough = async (browser, options, dark, redrawn) => {
  const context = await browser.newContext({ ...options, bypassCSP: true });
  await context.addInitScript(
    ([css, dark]) => {
      for (const key of ['bmo-rum', 'bmo-by', 'bmo-holger-hej', 'bmo-lulu', 'bmo-vogter'])
        localStorage.setItem(key, '1');
      if (dark) localStorage.setItem('bmo-mode', 'dark');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = css;
        document.head.append(style);
      });
    },
    [redrawn ? LIT_AT_ONCE + FLAT : LIT_AT_ONCE, dark],
  );
  const page = await context.newPage();
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade.spil .by-chip');
  await page.waitForTimeout(1200);
  await freeze(page);
  await page.evaluate(() => {
    __step(16);
    import('/assets/js/street/street.js').then(m => m.walkTo(14));
  });
  await page.waitForTimeout(150);
  const shots = [];
  for (let i = 0; i < SAMPLES; i++) {
    await page.evaluate(() => {
      for (let k = 0; k < 5; k++) __step(50);
    });
    if (redrawn)
      await page.evaluate(() => {
        const strip = document.querySelector('.gade-strip');
        strip.style.display = 'none';
        strip.offsetHeight;
        strip.style.display = '';
      });
    await page.waitForTimeout(40);
    const houses = await page.evaluate(() =>
      [...document.querySelectorAll('.univers-kort > li > .hus')]
        .map(house => {
          const { left, top, width, height } = house.getBoundingClientRect();
          const wings = parseFloat(getComputedStyle(house).getPropertyValue('--floej')) || 0;
          return { name: house.querySelector('b').textContent, left, top, width, height, wings };
        })
        .filter(({ left, width, wings }) => wings && left + width > 0 && left < innerWidth),
    );
    shots.push({
      png: (await page.screenshot({ animations: 'allow' })).toString('base64'),
      houses,
    });
  }
  await context.close();
  return shots;
};

const compare = (page, shown, whole) =>
  page.evaluate(
    async ([shown, whole, houses]) => {
      const read = async png => {
        const image = new Image();
        image.src = `data:image/png;base64,${png}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height),
          pen = canvas.getContext('2d', { willReadFrequently: true });
        pen.drawImage(image, 0, 0);
        return pen;
      };
      const [a, b] = await Promise.all([read(shown), read(whole)]);
      return houses.flatMap(({ name, left, top, width, height }) =>
        ['left', 'right'].flatMap(side => {
          const unit = width / 320,
            from = Math.round(side === 'left' ? left - 52 * unit : left + width + 6 * unit),
            wide = Math.round(46 * unit),
            y = Math.max(0, Math.round(top + height * 0.3)),
            high = Math.round(height * 0.42);
          if (from < 0 || from + wide > a.canvas.width) return [];
          const one = a.getImageData(from, y, wide, high).data,
            two = b.getImageData(from, y, wide, high).data;
          let other = 0;
          for (let i = 0; i < one.length; i += 4)
            if (
              Math.abs(one[i] - two[i]) +
                Math.abs(one[i + 1] - two[i + 1]) +
                Math.abs(one[i + 2] - two[i + 2]) >
              90
            )
              other++;
          return [{ side: `${name}, ${side}`, other: other / (one.length / 4) }];
        }),
      );
    },
    [shown.png, whole.png, shown.houses],
  );

const sides = async (kind, dark) => {
  const [engine, options] = DEVICES[kind],
    label = `${kind} ${dark ? 'night' : 'day'}`,
    browser = await engine.launch(),
    [shown, whole] = await Promise.all([
      walkThrough(browser, options, dark, false),
      walkThrough(browser, options, dark, true),
    ]),
    helper = await chromium.launch(),
    page = await helper.newPage();
  const cut = {},
    met = new Set();
  let looked = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const together = shown[i].houses.every(
      ({ left }, n) => Math.abs(left - (whole[i].houses[n]?.left ?? Infinity)) < 0.6,
    );
    if (!together) continue;
    for (const { side, other } of await compare(page, shown[i], whole[i])) {
      looked++;
      met.add(side);
      if (other > CUT_OFF) cut[side] = (cut[side] || 0) + 1;
    }
  }
  check(`${label}: the walk passes the sides of the houses`, looked >= 40, looked);
  check(`${label}: both sides of most houses came by`, met.size >= 10, [...met].join('; '));
  check(
    `${label}: no house loses a side while you walk past`,
    !Object.keys(cut).length,
    JSON.stringify(cut),
  );
  await helper.close();
  await browser.close();
};

(async () => {
  await Promise.all(Object.keys(DEVICES).map(kind => sides(kind, false)));
  await Promise.all(Object.keys(DEVICES).map(kind => sides(kind, true)));
  console.log(`gade_sider: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
