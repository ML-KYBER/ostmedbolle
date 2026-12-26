import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { buying, states, steady, walkerMoves } from './hats-shop.mjs';
import { filmOver } from '../../support/street-walk.mjs';
import {
  BASE,
  check,
  begin,
  finish,
  IDS,
  fresh,
  stand,
  spotless,
  resetBank,
  openCard,
  escape,
  ui,
  pick,
} from './hats-lib.mjs';

const orphans = (page, selector) =>
  page.evaluate(selector => {
    const bad = [];
    for (const el of document.querySelectorAll(selector)) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const words = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const re = /\S+/g;
        let m;
        while ((m = re.exec(n.textContent))) {
          const range = document.createRange();
          range.setStart(n, m.index);
          range.setEnd(n, m.index + m[0].length);
          const r = range.getClientRects()[0];
          if (r) words.push(Math.round(r.top));
        }
      }
      const tops = [...new Set(words)];
      if (
        tops.length > 1 &&
        words.filter(t => t === tops[tops.length - 1]).length === 1 &&
        words.length > 2
      )
        bad.push(el.textContent.trim());
    }
    return bad;
  }, selector);

const layout = async (browser, options, tag, extra = {}) => {
  begin(`layout ${tag}`);
  const { context, page } = await fresh(browser, options, {
    seed: { 'bmo-ostebank': '12', 'bmo-hatte': '["fest"]', 'bmo-hat': 'fest' },
    ...extra,
  });
  await stand(page);
  await sleep(2200);
  await openCard(page);
  await page.evaluate(() => {
    document.querySelector('#kiosk .card').style.transform = 'none';
  });
  const m = await page.evaluate(() => {
    const vw = innerWidth;
    const vh = innerHeight;
    const card = document.querySelector('#kiosk .card');
    const cr = card.getBoundingClientRect();
    const small = [...document.querySelectorAll('.kiosk-hat, .kiosk-knap, #kiosk .shut')].map(b => {
      const r = b.getBoundingClientRect();
      return [b.className, Math.round(r.width), Math.round(r.height)];
    });
    const hats = [...document.querySelectorAll('.kiosk-hat')].map(b => b.getBoundingClientRect());
    let overlap = 0;
    for (let i = 0; i < hats.length; i++)
      for (let j = i + 1; j < hats.length; j++) {
        const a = hats[i];
        const b = hats[j];
        if (
          a.left < b.right - 0.5 &&
          b.left < a.right - 0.5 &&
          a.top < b.bottom - 0.5 &&
          b.top < a.bottom - 0.5
        )
          overlap++;
      }
    const wide = [...card.querySelectorAll('*')]
      .filter(
        e =>
          e.scrollWidth > e.clientWidth + 1 &&
          getComputedStyle(e).overflow === 'visible' &&
          e.clientWidth > 0 &&
          e.tagName !== 'svg' &&
          !(e instanceof SVGElement),
      )
      .map(e => e.className);
    const knap = document.querySelector('.kiosk-knap').getBoundingClientRect();
    return {
      sideways: document.documentElement.scrollWidth > vw,
      inView: cr.left >= -1 && cr.right <= vw + 1 && cr.top >= -1 && cr.bottom <= vh + 1,
      cardRect: [cr.left, cr.top, cr.right, cr.bottom].map(Math.round),
      small: small.filter(([, w, h]) => h < 43.5 || w < 43.5),
      overlap,
      cols: new Set(hats.map(h => Math.round(h.left))).size,
      rows: new Set(hats.map(h => Math.round(h.top))).size,
      cardScrollW: card.scrollWidth - card.clientWidth,
      wide,
      scrolls: card.scrollHeight > card.clientHeight + 1,
      knapBox: [Math.round(knap.left), Math.round(knap.right)],
      vw,
    };
  });
  check(`${tag}: no sideways scroll`, !m.sideways);
  check(`${tag}: card inside the viewport`, m.inView, JSON.stringify(m.cardRect));
  check(`${tag}: buttons at least 44 px`, m.small.length === 0, JSON.stringify(m.small));
  check(`${tag}: shelf hats do not overlap`, m.overlap === 0);
  check(
    `${tag}: card does not scroll sideways`,
    m.cardScrollW <= 0 && m.wide.length === 0,
    `${m.cardScrollW} ${m.wide}`,
  );
  check(
    `${tag}: six hats, three by two on a phone`,
    m.vw > 600 || (m.cols === 3 && m.rows === 2),
    `${m.cols}x${m.rows}`,
  );
  const bad = await orphans(page, '#kiosk h2, .kiosk-knap, .kiosk-vej span, .kiosk-navn');
  check(`${tag}: no word alone on a line`, bad.length === 0, bad.join('|'));
  if (m.scrolls) {
    const reach = await page.evaluate(() => {
      const card = document.querySelector('#kiosk .card');
      card.scrollTop = card.scrollHeight;
      const last = document.querySelector('.kiosk-vej').getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      return last.bottom <= cr.bottom + 1 && last.top >= cr.top - 1;
    });
    check(`${tag}: the card scrolls to its last line`, reach);
  }
  await spotless(`${tag}: no errors or csp`, page);
  await context.close();
  return m;
};

const keys = async (browser, options, tag) => {
  begin(`keys ${tag}`);
  const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': '100' } });
  await stand(page);
  await sleep(2200);
  await resetBank(page);
  await page.locator('.h-kiosk').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  await sleep(900);
  let s = await ui(page);
  check(
    `${tag} opened by Enter, focus in the card`,
    await page.evaluate(() => document.querySelector('#kiosk').contains(document.activeElement)),
    s.focus,
  );
  const order = [];
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(() => document.activeElement.className.split(' ')[0]));
  }
  const expected = [
    'kiosk-hat',
    'kiosk-hat',
    'kiosk-hat',
    'kiosk-hat',
    'kiosk-hat',
    'kiosk-hat',
    'btn',
    'shut',
  ];
  if (!/webkit/.test(tag))
    check(
      `${tag} tab order follows the card`,
      JSON.stringify(order.slice(0, expected.length)) === JSON.stringify(expected),
      order.join(','),
    );
  await page.locator('.kiosk-hat[data-hat="fest"]').focus();
  await page.keyboard.press('ArrowRight');
  check(
    `${tag} arrows move along the shelf`,
    await page.evaluate(() => document.activeElement.dataset.hat === 'bager'),
  );
  await page.keyboard.press('Space');
  s = await ui(page);
  check(`${tag} Space picks`, s.hats.bager.picked === 'true');
  await page.keyboard.press('Enter');
  check(`${tag} Enter on the shelf picks`, (await ui(page)).hats.bager.picked === 'true');
  await page.locator('.kiosk-knap').focus();
  await page.keyboard.press('Enter');
  await sleep(900);
  s = await ui(page);
  check(
    `${tag} Enter buys, focus stays`,
    s.owned === '["bager"]' && s.focus.includes('kiosk-knap'),
    `${s.owned} ${s.focus}`,
  );
  await escape(page);
  await sleep(700);
  s = await ui(page);
  check(
    `${tag} Escape closes and returns to the stop`,
    (await page.evaluate(() => document.querySelector('#kiosk').hidden)) &&
      s.focus.includes('h-kiosk'),
    s.focus,
  );
  await page.keyboard.press('Enter');
  await page.waitForSelector('#kiosk:not([hidden])');
  await sleep(700);
  check(
    `${tag} the card is only a store`,
    await page.evaluate(
      () => !/nyhedsbrev|indbakken/i.test(document.querySelector('#kiosk').textContent),
    ),
  );
  await context.close();
};

const pointerNewsletter = async (browser, options, tag, phone) => {
  begin(`news ${tag}`);
  const { context, page } = await fresh(browser, options, {});
  await stand(page);
  await sleep(2200);
  await openCard(page);
  await escape(page);
  await sleep(600);
  if (phone) await page.locator('.brev').tap();
  else await page.click('.brev');
  await page.waitForSelector('#nyhed:not([hidden])');
  await sleep(800);
  check(
    `${tag} the envelope opens the newsletter, kiosk closed`,
    await page.evaluate(() => document.querySelector('#kiosk').hidden),
  );
  await page.fill('#nyhed-fornavn', 'Test A').catch(() => {});
  await page.click('#nyhed .shut');
  await sleep(600);
  check(
    `${tag} newsletter closed by x: no ring`,
    (await page.evaluate(() => document.querySelector(':focus-visible'))) === null,
  );
  await page.evaluate(() => document.querySelector('.brev').click());
  await sleep(700);
  check(
    `${tag} the envelope still opens the newsletter`,
    await page.evaluate(() => !document.querySelector('#nyhed').hidden),
  );
  await page.evaluate(() => document.querySelector('#nyhed .shut').click());
  await sleep(500);
  await openCard(page);
  await escape(page);
  await sleep(600);
  check(
    `${tag} Escape closes the card`,
    await page.evaluate(() => document.querySelector('#kiosk').hidden),
  );
  await openCard(page);
  await page.mouse.click(3, 3).catch(() => {});
  await sleep(600);
  check(
    `${tag} newsletter popup not blocked by errors`,
    page.errors.length === 0,
    page.errors.join('|'),
  );
  await context.close();
};

const NONSENSE = [
  ['{"a":1}', 'fest'],
  ['["nope","fest"]', 'fest'],
  ['<img src=x onerror=alert(1)>', '<img src=x>'],
  ['null', 'bager'],
  ['["fest"]', 'krone'],
];

const nonsenseInStorage = async (browser, options, tag) => {
  for (const [list, worn] of NONSENSE) {
    const { context, page } = await fresh(browser, options, {
      seed: { 'bmo-ostebank': '20', 'bmo-hatte': list, 'bmo-hat': worn },
    });
    await stand(page);
    await sleep(2000);
    await openCard(page);
    const s = await ui(page);
    const expectOwned = list === '["fest"]' ? ['fest'] : [];
    const have = IDS.filter(id => s.hats[id].stand === 'Din' || s.hats[id].stand === 'På');
    check(
      `${tag} nonsense ${list.slice(0, 12)}: reads as ${expectOwned.length} owned`,
      JSON.stringify(have) === JSON.stringify(expectOwned),
      have.join(),
    );
    check(
      `${tag} nonsense: no hat on the walker unless owned and worn`,
      s.streetHat === null,
      s.streetHat,
    );
    const markup = await page.evaluate(
      () => document.querySelectorAll('#kiosk img, #kiosk script, .bollenaut img').length,
    );
    check(`${tag} nonsense: no injected markup`, markup === 0);
    check(`${tag} nonsense: no errors`, page.errors.length === 0, page.errors.join('|'));
    await context.close();
  }
};

const storageRefuses = async (browser, options, tag) => {
  for (const refuse of ['all', 'bmo-hatte', 'bmo-ostebank', 'bmo-hat']) {
    const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': '100' } });
    await stand(page);
    await sleep(2000);
    await openCard(page);
    await page.evaluate(refuse => {
      const real = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (refuse === 'all' || key === refuse)
          throw new DOMException('full', 'QuotaExceededError');
        return real.call(this, key, value);
      };
    }, refuse);
    await page.click('.kiosk-knap');
    await sleep(800);
    const s = await ui(page);
    const cheeseKept = s.cheese === '100';
    const hatKept = s.owned === null || s.owned === '[]';
    if (refuse === 'bmo-hat') {
      check(
        `${tag} refuse ${refuse}: either whole or nothing`,
        (s.owned === '["fest"]' && s.cheese === '90') || (hatKept && cheeseKept),
        `${s.owned} ${s.cheese}`,
      );
    } else
      check(
        `${tag} refuse ${refuse}: nothing changes`,
        hatKept && cheeseKept,
        `${s.owned} ${s.cheese} ${s.worn}`,
      );
    if (refuse !== 'bmo-hat')
      check(
        `${tag} refuse ${refuse}: no hat on the walker`,
        s.streetHat === null && s.knap === 'Køb for 10 oste',
        `${s.streetHat} ${s.knap}`,
      );
    check(`${tag} refuse ${refuse}: no errors`, page.errors.length === 0, page.errors.join('|'));
    await context.close();
  }
};

const hostile = async (browser, options, tag) => {
  begin(`hostile ${tag}`);
  await nonsenseInStorage(browser, options, tag);
  await storageRefuses(browser, options, tag);
};

const twoTabs = async (browser, options, tag) => {
  begin(`tabs ${tag}`);
  const a = await fresh(browser, options, { seed: { 'bmo-ostebank': '20' } });
  const b = await a.context.newPage();
  await b.goto(`${BASE}/`);
  await b.waitForSelector('.gade .uk');
  await sleep(1500);
  b.bank = '20';
  for (const page of [a.page, b]) {
    await stand(page);
    await sleep(1800);
    await openCard(page);
  }
  await a.page.bringToFront();
  await a.page.click('.kiosk-knap');
  await sleep(500);
  await b.bringToFront();
  const stale = await b.evaluate(() => document.querySelector('.kiosk-knap').textContent);
  await b.click('.kiosk-knap').catch(() => {});
  await sleep(500);
  const s = await ui(b);
  const t = await ui(a.page);
  check(
    `${tag} one purchase of fest with 20 cheese`,
    t.owned === '["fest"]' && t.cheese === '10',
    `${t.owned} ${t.cheese} stale="${stale}"`,
  );
  check(
    `${tag} the other tab did not buy again`,
    s.owned === '["fest"]' && s.cheese === '10',
    `${s.owned} ${s.cheese}`,
  );
  check(`${tag} the other tab shows the truth`, s.bank === 'Din ost: 10', s.bank);
  await pick(b, 'bager');
  await b.click('.kiosk-knap', { force: true }).catch(() => {});
  const u = await ui(b);
  check(`${tag} short on cheese: no second hat`, u.owned === '["fest"]' && u.cheese === '10');
  check(`${tag} no errors`, a.page.errors.length === 0 && b.isClosed() === false);
  await a.context.close();
};

const reduced = async (browser, options, tag) => {
  begin(`reduced ${tag}`);
  const { context, page } = await fresh(
    browser,
    { ...options, reducedMotion: 'reduce' },
    { seed: { 'bmo-ostebank': '50' } },
  );
  await stand(page);
  await sleep(2000);
  await openCard(page);
  await page.click('.kiosk-knap');
  await sleep(120);
  const s = await ui(page);
  check(
    `${tag} reduced motion: count and hat at once`,
    s.bank === 'Din ost: 40' && s.streetHat !== null && s.sagt === 'Festhat er din.',
    `${s.bank} ${s.sagt}`,
  );
  const anim = await page.evaluate(
    () => document.getAnimations().filter(a => /kiosk/.test(a.animationName || '')).length,
  );
  check(`${tag} reduced motion: no kiosk animation`, anim === 0, String(anim));
  await page.click('#kiosk .shut');
  await sleep(80);
  check(
    `${tag} reduced motion: closes at once`,
    await page.evaluate(() => document.querySelector('#kiosk').hidden),
  );
  await context.close();
};
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const want = name => !only || only.includes(name);

const phone = { ...devices['iPhone 13'] };
const desktop = { viewport: { width: 1440, height: 900 } };
const sizes = [
  ['320', { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
  ['430', { viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true }],
  ['844x390', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }],
  ['768', { viewport: { width: 768, height: 1024 } }],
  ['1024', { viewport: { width: 1024, height: 768 } }],
  ['1440', desktop],
];
const THEMES = [
  ['day', {}],
  ['dusk', { dusk: true }],
  ['dark', { dark: true }],
];
const layouts = async (browser, engineName) => {
  for (const [name, options] of sizes) {
    for (const [theme, extra] of THEMES) {
      if (theme !== 'day' && !['390', '1440'].includes(name)) continue;
      const opts = engineName === 'webkit' && name === '390' ? { ...phone } : options;
      await layout(browser, opts, `${engineName} ${name} ${theme}`, extra);
    }
  }
};

for (const [engineName, launcher] of [
  ['chromium', chromium],
  ['webkit', webkit],
]) {
  const browser = await launcher.launch();
  const tag = `${engineName} 1440`;
  if (want('states')) await states(browser, desktop, tag);
  if (want('buying')) await buying(browser, desktop, tag, false);
  if (want('steady')) await steady(browser, desktop, tag);
  if (want('walker')) await walkerMoves(browser, desktop, tag);
  if (want('keys')) await keys(browser, desktop, tag);
  if (want('news')) await pointerNewsletter(browser, desktop, tag, false);
  if (want('hostile')) await hostile(browser, desktop, tag);
  if (want('tabs')) await twoTabs(browser, desktop, tag);
  if (want('reduced')) await reduced(browser, desktop, tag);
  if (want('layout')) await layouts(browser, engineName);
  if (want('phone')) {
    const mobile = engineName === 'webkit' ? phone : { ...devices['Pixel 7'] };
    await buying(browser, mobile, `${engineName} phone`, true);
    await pointerNewsletter(browser, mobile, `${engineName} phone`, true);
    await walkerMoves(browser, mobile, `${engineName} phone`);
    await steady(browser, mobile, `${engineName} phone`);
  }
  await browser.close();
}
finish();
