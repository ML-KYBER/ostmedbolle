import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8866').replace(/\/$/, '');
const ONLY = process.argv[3] || '';
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition|Transition was skipped/;
const FIRST = 'Ost bliver til hatte i Kiosken.';
const ENOUGH = 'Du har ost nok til en festhat i Kiosken.';
const HELLO = 'Goddag. Alt er håndsyet. Og spiseligt.';
const KING = 'Deres Majestæt.';
let ok = 0;
let fail = 0;
let step = 'start';
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', `[${step}]`, name, typeof info === 'string' ? info : JSON.stringify(info));
  }
};
const until = async (page, test, arg, limit = 12000) => {
  const end = Date.now() + limit;
  for (;;) {
    const value = await page.evaluate(test, arg).catch(() => null);
    if (value) return value;
    if (Date.now() > end) return null;
    await page.waitForTimeout(50);
  }
};

const fresh = async (browser, options, { seed = {}, dark = false } = {}) => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(
    ({ seed, dark }) => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
      );
      window.__said = [];
      const last = new Map();
      const note = (where, el) => {
        const text = el?.classList.contains('vist') ? el.textContent.replace(/\u00a0/g, ' ') : '';
        if (text === (last.get(where) || '')) return;
        last.set(where, text);
        if (text) window.__said.push([where, text]);
      };
      const look = () => {
        note('linje', document.querySelector('.by-fest'));
        note('boble', document.querySelector('.hattemager-boble'));
        window.__krymmel = Math.max(
          window.__krymmel || 0,
          document.querySelectorAll('.krymmel.fest').length,
        );
      };
      addEventListener('DOMContentLoaded', () =>
        new MutationObserver(look).observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['class'],
        }),
      );
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      for (const key of [
        'bmo-rum',
        'bmo-by',
        'bmo-holger-hej',
        'bmo-lulu',
        'bmo-vogter',
        'bmo-herold',
      ])
        localStorage.setItem(key, '1');
      localStorage.setItem('bmo-by-vink', '{"hop":1,"gaa":1,"ind":1}');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      localStorage.setItem(
        'bmo-by-ost',
        JSON.stringify(['gate', ...Array.from({ length: 20 }, (_, n) => `g${n}`)]),
      );
      localStorage.setItem('bmo-by-fest', '{"ost":1}');
      localStorage.setItem('bmo-ostebank', '0');
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      if (dark) localStorage.setItem('bmo-mode', 'dark');
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
    },
    { seed, dark },
  );
  const page = await context.newPage();
  page.errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text())) page.errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !TEARDOWN.test(e.message) && page.errors.push(e.message.slice(0, 200)));
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade.spil .by-chip');
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  return { context, page };
};

const cheese = (page, count) =>
  page.evaluate(async count => {
    const { addCheese } = await import('/assets/js/cheese/bank.js');
    addCheese(count, 'gade');
  }, count);
const said = page => page.evaluate(() => window.__said);
const hears = (page, text) => until(page, text => window.__said.some(s => s[1] === text), text);
const quiet = page =>
  until(page, () => !document.querySelector('.by-fest').textContent, null, 9000);
const stopOf = selector =>
  [...document.querySelectorAll('.univers-kort .uk')].indexOf(document.querySelector(selector));
const atKiosk = page =>
  until(
    page,
    () => {
      const stops = [...document.querySelectorAll('.univers-kort .uk')];
      const here = +document.querySelector('.gade').dataset.stop;
      const still = !document.querySelector('.bollenaut').matches('.gaar, .loeber');
      return still && stops[here]?.matches('.h-kiosk');
    },
    null,
    9000,
  );
const walk = async (page, selector) => {
  await page.evaluate(
    async index => {
      const { walkTo } = await import('/assets/js/street/street.js');
      walkTo(index);
    },
    await page.evaluate(stopOf, selector),
  );
  await until(
    page,
    selector => {
      const stops = [...document.querySelectorAll('.univers-kort .uk')];
      const here = +document.querySelector('.gade').dataset.stop;
      return (
        stops[here] === document.querySelector(selector) &&
        !document.querySelector('.bollenaut').matches('.gaar, .loeber')
      );
    },
    selector,
  );
};
const loneWords = (page, selector) =>
  page.evaluate(selector => {
    const bad = [];
    for (const el of document.querySelectorAll(selector)) {
      const node = el.firstChild;
      if (!node || node.nodeType !== 3) continue;
      const tops = [...node.textContent.matchAll(/\S+/g)].map(m => {
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        return Math.round(range.getBoundingClientRect().top);
      });
      const lines = [...new Set(tops)];
      if (lines.length > 1 && tops.filter(top => top === lines.at(-1)).length === 1)
        bad.push(el.textContent);
    }
    return bad;
  }, selector);
const clean = async (page, tag) =>
  check(
    `${tag}: no errors or csp`,
    !page.errors.length && !(await page.evaluate(() => window.__csp.length)),
    page.errors.join(' | '),
  );

const firstVisit = async (browser, options, tag, { phone = false, calm = false } = {}) => {
  step = `first visit ${tag}`;
  const press = async selector =>
    phone ? page.locator(selector).tap() : page.locator(selector).click();
  const { context, page } = await fresh(browser, {
    ...options,
    ...(calm ? { reducedMotion: 'reduce' } : {}),
  });
  await page.waitForTimeout(900);
  check('nothing is said before the first cheese', (await said(page)).length === 0);
  await cheese(page, 1);
  check('the first cheese says what it is for', await hears(page, FIRST), await said(page));
  check('no word alone in the first line', !(await loneWords(page, '.by-fest')).length);
  await quiet(page);
  for (let n = 0; n < 8; n++) await cheese(page, 1);
  await page.waitForTimeout(500);
  check('nothing new at nine cheeses', (await said(page)).length === 1, await said(page));
  check('no hat on the cheese yet', !(await page.locator('.by-hat').count()));
  await cheese(page, 1);
  check('ten cheeses: the chip tells about Festhat', await hears(page, ENOUGH), await said(page));
  check(
    'the cheese wears the hat',
    (await page.locator('.by-hat use').getAttribute('href')).endsWith('#hat-fest'),
  );
  check(
    'the chip label says it too',
    (await page.getAttribute('.by-chip', 'aria-label')).endsWith('10 oste, nok til en festhat'),
    await page.getAttribute('.by-chip', 'aria-label'),
  );
  check('no confetti for a hat line', !(await page.evaluate(() => window.__krymmel)));
  await quiet(page);
  await cheese(page, 2);
  await press('.by-chip');
  await until(page, () => document.querySelector('.by-din-ost').textContent === 'Din ost: 12');
  const card = await page.evaluate(() => {
    const box = s => document.querySelector(s).getBoundingClientRect();
    const [block, list, shell] = ['.by-maal', '.by-liste', '.by-kort'].map(box);
    const button = box('.by-til-kiosk');
    return {
      words: [...document.querySelectorAll('.by-maal p')].map(p => p.textContent.trim()),
      onTop: block.bottom <= list.top + 1 && block.top >= shell.top - 1,
      tap: [button.width, button.height].map(Math.round),
      wide: document.querySelector('.by-kort').scrollWidth <= shell.width,
    };
  });
  check(
    'the card opens with the cheese and the next hat on top',
    card.words.join('|') === 'Din ost: 12|Næste hat: Festhat. Du har ost nok.' && card.onTop,
    card,
  );
  check(
    'the button is easy to hit, nothing runs out of the card',
    card.tap[1] >= 44 && card.wide,
    card,
  );
  await press('.by-til-kiosk');
  check('the button walks to Kiosken', await atKiosk(page));
  check('the card is closed again', await page.locator('.by-kort').isHidden());
  check('Kiosken stays shut until it is opened', await page.locator('#kiosk').isHidden());
  check('Jørgen says good day', await hears(page, HELLO), await said(page));
  const bubble = await page.evaluate(() => {
    const r = s => document.querySelector(s).getBoundingClientRect();
    const box = r('.hattemager-boble');
    const hits = other =>
      box.left < other.right &&
      box.right > other.left &&
      box.top < other.bottom &&
      box.bottom > other.top;
    const house = r('.h-kiosk');
    const part = (l, t, rr, b) => ({
      left: house.left + (house.width * l) / 240,
      right: house.left + (house.width * rr) / 240,
      top: house.top + (house.height * t) / 420,
      bottom: house.top + (house.height * b) / 420,
    });
    return {
      inside: box.left >= 0 && box.right <= innerWidth && box.top >= 0,
      clear:
        !hits(r('.h-kiosk b')) && !hits(part(24, 206, 150, 350)) && !hits(part(172, 246, 218, 300)),
      walker: !hits(r('.bollenaut .krop')),
      hidden: document.querySelector('.hattemager-boble').getAttribute('aria-hidden'),
    };
  });
  check('his bubble is on the screen', bubble.inside, bubble);
  check(
    'his bubble covers neither the sign, the hats, himself nor the Bollenaut',
    bubble.clear && bubble.walker,
    bubble,
  );
  check('no word alone in his bubble', !(await loneWords(page, '.hattemager-boble')).length);
  await press('.h-kiosk');
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  check(
    'the bubble goes when the card opens',
    await until(page, () => !document.querySelector('.hattemager-boble.vist')),
  );
  const shop = await page.evaluate(() => [
    document.querySelector('.kiosk-knap').textContent,
    document.querySelector('.kiosk-hat[aria-pressed="true"]').dataset.hat,
    document.querySelectorAll('.by-hat').length,
  ]);
  check('the card opens on Festhat, ready to buy', shop.join() === 'Køb for 10 oste,fest,0', shop);
  await page.waitForTimeout(calm ? 100 : 700);
  await press('.kiosk-knap');
  await until(page, () => localStorage.getItem('bmo-hat') === 'fest');
  await press('#kiosk .shut');
  check(
    'out again: the next hat',
    await hears(page, 'Næste hat: Bagerhue. Du mangler 38 oste.'),
    await said(page),
  );
  check('no word alone in the next line', !(await loneWords(page, '.by-fest, .by-naeste')).length);
  check(
    'the Bollenaut wears it',
    (await page.locator('.bollenaut .krop .hat').getAttribute('href')).endsWith('#hat-fest'),
  );
  await walk(page, '.h-horoskop');
  await walk(page, '.h-kiosk');
  check(
    'back with a hat on: the proverb',
    await until(page, () =>
      window.__said.some(s => /^Kronen\? Der er forskel på kong Salomon og/.test(s[1])),
    ),
    await said(page),
  );
  check('no word alone in the proverb', !(await loneWords(page, '.hattemager-boble')).length);
  await walk(page, '.h-horoskop');
  await walk(page, '.h-kiosk');
  await page.waitForTimeout(1500);
  const lines = await said(page);
  check('every line came once', lines.length === 5 && new Set(lines.map(String)).size === 5, lines);
  await clean(page, 'visit');
  await page.reload();
  await page.waitForSelector('.gade.spil .by-chip');
  await page.waitForTimeout(1500);
  await cheese(page, 1);
  await page.waitForTimeout(600);
  check('the next visit repeats nothing', (await said(page)).length === 0, await said(page));
  await clean(page, 'second visit');
  await context.close();
};

const keyboard = async (browser, options, tag) => {
  step = `keyboard ${tag}`;
  const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': '12' } });
  await hears(page, ENOUGH);
  await page.focus('.by-chip');
  await page.keyboard.press('Enter');
  const first = await page.evaluate(() => document.activeElement.className);
  check('the list has the focus', first.includes('by-sted'), first);
  await page.keyboard.press('Shift+Tab');
  const button = await page.evaluate(() => {
    const el = document.activeElement;
    return [el.textContent, el.matches(':focus-visible')];
  });
  check(
    'one step back is the button, with a ring',
    button.join() === 'Gå til Kiosken,true',
    button,
  );
  await page.keyboard.press('Enter');
  check('Enter walks there', await atKiosk(page));
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Enter');
  await page.waitForSelector('#kiosk:not([hidden])', { timeout: 4000 }).catch(() => {});
  check('Enter at the door opens Kiosken', await page.locator('#kiosk').isVisible());
  await page.locator('.kiosk-knap').focus();
  await page.keyboard.press('Enter');
  await until(page, () => localStorage.getItem('bmo-hat') === 'fest');
  await page.keyboard.press('Escape');
  check(
    'bought and out with the keys alone',
    await hears(page, 'Næste hat: Bagerhue. Du mangler 38 oste.'),
  );
  await page.focus('.by-chip');
  await page.keyboard.press('Enter');
  check(
    'at Kiosken the card offers no walk to Kiosken',
    await page.locator('.by-til-kiosk').isHidden(),
  );
  await clean(page, 'keyboard');
  await context.close();
};

const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
const crown = async (browser, options, tag) => {
  step = `crown ${tag}`;
  const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': '520' } });
  await hears(page, ENOUGH);
  await walk(page, '.h-kiosk');
  await hears(page, HELLO);
  await page.locator('.h-kiosk').click();
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  await page.waitForTimeout(700);
  await page.click('.kiosk-hat[data-hat="krone"]');
  await page.click('.kiosk-knap');
  await until(page, () => localStorage.getItem('bmo-hat') === 'krone');
  await page.click('#kiosk .shut');
  check('the crown on: he bows', await hears(page, KING), await said(page));
  check('his greeting stays on one line', !(await loneWords(page, '.hattemager-boble')).length);
  check(
    'and the chip leads on to the cheapest hat left',
    await hears(page, 'Næste hat: Festhat. Du har ost nok.'),
    await said(page),
  );
  await page.waitForTimeout(800);
  check('no hat on the cheese right after a visit', !(await page.locator('.by-hat').count()));
  await clean(page, 'crown');
  await context.close();
};

const chase = async (browser, options, tag) => {
  step = `chase ${tag}`;
  const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': '12' } });
  await hears(page, ENOUGH);
  await quiet(page);
  await walk(page, '.h-kiosk');
  await page.locator('.h-kiosk').click();
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  await page.waitForTimeout(700);
  await page.click('.kiosk-knap');
  await until(page, () => localStorage.getItem('bmo-hat') === 'fest');
  await page.click('.kiosk-hat[data-hat="krone"]');
  const before = (await said(page)).length;
  await page.click('.kiosk-stjael');
  await until(page, () => document.documentElement.classList.contains('jagt'));
  await page.evaluate(async () => {
    const { walkTo } = await import('/assets/js/street/street.js');
    walkTo(4);
  });
  await page.waitForTimeout(900);
  await page.click('.by-chip');
  await page.click('.by-til-kiosk');
  await page.waitForTimeout(1600);
  check(
    'the button never opens the door during the chase',
    await page.locator('#kiosk').isHidden(),
  );
  check(
    'no hat lines and no Jørgen while the police are out',
    (await said(page)).length === before,
    await said(page),
  );
  await clean(page, 'chase');
  await context.close();
};

const enough = async (browser, options, tag) => {
  step = `lines ${tag}`;
  for (const [bank, owned, line] of [
    ['44', '["fest"]', 'Du har ost nok til en bagerhue i Kiosken.'],
    ['900', '["fest","bager","nisse","viking","ost"]', 'Du har ost nok til kronen i Kiosken.'],
    ['900', '["fest","bager","nisse","viking","ost","krone"]', null],
  ]) {
    const { context, page } = await fresh(browser, options, {
      seed: { 'bmo-ostebank': bank, 'bmo-hatte': owned },
    });
    if (line) check(line, await hears(page, line), await said(page));
    else {
      await page.waitForTimeout(1500);
      check('all six hats: nothing to say', !(await said(page)).length, await said(page));
      await page.click('.by-chip');
      check(
        'all six hats: the card says so',
        (await page.textContent('.by-naeste')) ===
          'Du har alle seks hatte. Nede i havnen er der mere at bruge ost på.',
      );
    }
    await clean(page, 'lines');
    await context.close();
  }
};

(async () => {
  const desk = { viewport: { width: 1440, height: 900 } };
  const small = { ...devices['iPhone SE'], viewport: { width: 320, height: 568 } };
  const engines = {};
  const engine = async type => (engines[type.name()] ||= await type.launch());
  const jobs = [
    ['besøg computer', async () => firstVisit(await engine(chromium), desk, 'computer')],
    [
      'besøg iphone',
      async () => firstVisit(await engine(webkit), devices['iPhone 13'], 'iPhone', { phone: true }),
    ],
    ['besøg lille', async () => firstVisit(await engine(webkit), small, '320', { phone: true })],
    [
      'besøg rolig',
      async () => firstVisit(await engine(chromium), desk, 'reduced motion', { calm: true }),
    ],
    ['tastatur', async () => keyboard(await engine(chromium), desk, 'computer')],
    ['krone', async () => crown(await engine(chromium), desk, 'computer')],
    ['krone 320', async () => crown(await engine(webkit), small, '320')],
    [
      'krone 360',
      async () =>
        crown(
          await engine(chromium),
          { ...devices['Pixel 7'], viewport: { width: 360, height: 780 } },
          '360',
        ),
    ],
    ['jagt', async () => chase(await engine(chromium), desk, 'computer')],
    ['linjer', async () => enough(await engine(webkit), devices['iPhone 13'], 'iPhone')],
  ];
  for (const [name, run] of jobs) {
    if (ONLY && !name.includes(ONLY)) continue;
    try {
      await run();
    } catch (error) {
      check(`${name}: ran to the end`, false, String(error).split('\n')[0]);
    }
  }
  for (const browser of Object.values(engines)) await browser.close();
  console.log(`kiosk_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
