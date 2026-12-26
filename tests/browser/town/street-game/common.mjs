import path from 'node:path';
import { RESULTS } from '../../../support/paths.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

const SHOTS = path.join(RESULTS, 'natbyg3');
export const { check, finish } = createSuite();

export const wait = (page, ms) => page.waitForTimeout(ms);

/** A request for a frame that comes from the street's game is counted. */
const countFrames = () => {
  window.__raf = 0;
  const original = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => {
    if (new Error().stack.includes('street/game.js')) window.__raf++;
    return original(callback);
  };
};

export const openTown = async (browser, address, options, extra = {}) => {
  const { seed = {}, dark = false, context = {} } = extra;
  const visitor = await openVisitor(browser, address, {
    device: { ...options, ...context },
    store: seed,
    dark,
  });
  await visitor.context.addInitScript(countFrames);
  // Every fourth load fetches the 3D model, which is not in the repository.
  await visitor.context.addInitScript(() => localStorage.setItem('bmo-rum', '1'));
  return visitor;
};

const ready = page => page.waitForSelector('.gade.spil .by-chip', { timeout: 8000 });

export const reload = async page => {
  await page.reload();
  await ready(page);
};

export const load = async (page, address) => {
  await page.goto(`${address}/`);
  await ready(page);
  await wait(page, 700);
};

export const read = (page, key) => page.evaluate(k => localStorage.getItem(k), key);
export const json = async (page, key) => JSON.parse((await read(page, key)) || 'null');
export const chipText = page => page.locator('.by-chip').textContent();

export const stop = page =>
  page.evaluate(() => {
    const stops = [...document.querySelectorAll('.univers-kort .uk')];
    return stops.findIndex(
      item =>
        item.classList.contains('taendt') ||
        (!item.parentElement.classList.contains('borg') &&
          item.parentElement.classList.contains('taendt')),
    );
  });

export const rafCount = page => page.evaluate(() => window.__raf);

export const sampleJump = async (page, trigger, real = false) => {
  const run = page.evaluate(
    async trigger => {
      const walker = document.querySelector('.bollenaut');
      const samples = [];
      const start = performance.now();
      if (trigger === 'space')
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      if (trigger === 'up')
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      if (trigger === 'w')
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', bubbles: true }));
      window.setTimeout(() => {
        window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', bubbles: true }));
      }, 90);
      await new Promise(resolve => {
        const tick = () => {
          const hy = parseFloat(walker.style.getPropertyValue('--hy') || '0');
          const sy = parseFloat(walker.style.getPropertyValue('--sy') || '1');
          samples.push({ t: performance.now() - start, hy, sy });
          if (performance.now() - start < 1100) requestAnimationFrame(tick);
          else resolve();
        };
        tick();
      });
      const air = samples.filter(s => s.hy > 0.5);
      return {
        peak: Math.max(...samples.map(s => s.hy)),
        airtime: air.length ? air.at(-1).t - air[0].t : 0,
        minSy: Math.min(...samples.map(s => s.sy)),
        maxSy: Math.max(...samples.map(s => s.sy)),
        end: samples.at(-1).hy,
        height: walker.offsetHeight,
      };
    },
    real ? 'none' : trigger,
  );
  if (real) {
    const key = { space: 'Space', up: 'ArrowUp', w: 'w' }[trigger];
    await wait(page, 30);
    await page.keyboard.down(key);
    await wait(page, 90);
    await page.keyboard.up(key);
  }
  return run;
};

export const swipe = (page, dx, dy) =>
  page.evaluate(
    async ({ dx, dy }) => {
      const x = innerWidth * 0.5;
      const y = innerHeight * 0.55;
      const target = document.elementFromPoint(x, y) || document.body;
      const fire = (type, ex, ey) =>
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 7,
            pointerType: 'touch',
            isPrimary: true,
            clientX: ex,
            clientY: ey,
            bubbles: true,
            cancelable: true,
          }),
        );
      fire('pointerdown', x, y);
      for (let i = 1; i <= 6; i++) {
        await new Promise(r => setTimeout(r, 16));
        fire('pointermove', x + (dx * i) / 6, y + (dy * i) / 6);
      }
      fire('pointerup', x + dx, y + dy);
    },
    { dx, dy },
  );

export const realSwipe = async (context, page, dx, dy) => {
  const cdp = await context.newCDPSession(page);
  const x = 195;
  const y = 400;
  const point = (px, py) => [{ x: px, y: py, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(x, y) });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: point(x + (dx * i) / 8, y + (dy * i) / 8),
    });
    await wait(page, 16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};

export const rects = (page, selectors) =>
  page.evaluate(list => {
    const out = {};
    for (const selector of list) {
      const el = document.querySelector(selector);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.height)
        out[selector] = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }
    return out;
  }, selectors);

export const overlap = (a, b) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export const clearOf = (box, others, name) => {
  const hit = Object.entries(others)
    .filter(([, other]) => overlap(box, other))
    .map(([k]) => k);
  return { pass: hit.length === 0, info: `${name} overlaps ${hit.join(',')}` };
};

export const PROTECT = [
  'main > .logo',
  'main > .slot',
  '.gade-pil.venstre',
  '.gade-pil.hoejre',
  'footer .mini',
];

export const singleLine = (page, selector) =>
  page.evaluate(selector => {
    const bad = [];
    for (const node of document.querySelectorAll(selector)) {
      const box = node.getBoundingClientRect();
      if (!box.height) continue;
      const style = getComputedStyle(node);
      const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.3;
      const inner = box.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      if (inner > line * 1.6) bad.push(node.textContent.trim().slice(0, 30));
    }
    return bad;
  }, selector);

export const oneRow = (page, selector) =>
  page.evaluate(selector => {
    return [...document.querySelectorAll(selector)].every(node => {
      const tops = [...node.children].map(child => child.getBoundingClientRect().top);
      return !tops.length || Math.max(...tops) - Math.min(...tops) < 10;
    });
  }, selector);

export const snap = (page, name) => page.screenshot({ path: path.join(SHOTS, name) });

export const midJumpShot = async (page, trigger, name) => {
  for (let attempt = 0; attempt < 8; attempt++) {
    await wait(page, 900);
    await page.evaluate(() =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })),
    );
    await page
      .waitForFunction(
        () =>
          parseFloat(document.querySelector('.bollenaut').style.getPropertyValue('--hy') || '0') >
          45,
        null,
        { timeout: 1500 },
      )
      .catch(() => {});
    const before = await page.evaluate(() =>
      parseFloat(document.querySelector('.bollenaut').style.getPropertyValue('--hy') || '0'),
    );
    await snap(page, name);
    const after = await page.evaluate(() =>
      parseFloat(document.querySelector('.bollenaut').style.getPropertyValue('--hy') || '0'),
    );
    await page.evaluate(() =>
      window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true })),
    );
    if (before > 35 && after > 20) return true;
  }
  return false;
};

export const gapOf = key => (key === 'g1' ? 2 : Number(key.slice(1)));

export const walkToStop = async (page, index) => {
  await page.evaluate(i => document.querySelector(`.by-sted[data-stop="${i}"]`).click(), index);
  await wait(page, 2600);
};

export const OBSTACLES =
  '.univers-kort .uk b, .univers-kort .uk span, .univers-kort .uk .doerblad, .univers-kort .borg-banner, .univers-kort .port-lys, .gade-pynt .lygte, .gade-pynt .gadeskilt, .by-figurer > *';

export const slicesOnObstacles = page =>
  page.evaluate(selector => {
    const boxes = [...document.querySelectorAll(selector)]
      .map(el => el.getBoundingClientRect())
      .filter(b => b.width > 1 && b.height > 1);
    const bad = [];
    for (const slice of document.querySelectorAll('.spil-ost .skive')) {
      const r = slice.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const core = {
        l: cx - r.width * 0.3,
        r: cx + r.width * 0.3,
        t: cy - r.height * 0.3,
        b: cy + r.height * 0.3,
      };
      if (
        boxes.some(b => core.l < b.right && core.r > b.left && core.t < b.bottom && core.b > b.top)
      )
        bad.push(slice.dataset.ost);
    }
    return bad;
  }, OBSTACLES);

export const clean = async ({ violations, troubles }, label) => {
  const broken = await violations();
  check(`${label}: no content policy violations`, broken.length === 0, broken.join(' | '));
  check(`${label}: no page errors`, troubles.length === 0, troubles.join(' | '));
};
