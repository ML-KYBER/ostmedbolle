import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8866').replace(/\/$/, '');
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition|Transition was skipped/;
let ok = 0;
let fail = 0;
let step = 'start';
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', `[${step}]`, name, info);
  }
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const IDS = ['fest', 'bager', 'nisse', 'viking', 'ost', 'krone'];

const fresh = async (browser, options, extra = {}) => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(
    ({ seed, dark, dusk }) => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
      );
      localStorage.setItem('bmo-rum', '1');
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-holger-hej', '1');
      localStorage.setItem('bmo-lulu', '1');
      localStorage.setItem('bmo-vogter', '1');
      localStorage.setItem('bmo-herold', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      if (dark) localStorage.setItem('bmo-mode', 'dark');
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
      if (dusk)
        document.addEventListener('DOMContentLoaded', () =>
          document.documentElement.classList.add('dusk'),
        );
    },
    { seed: extra.seed || {}, dark: !!extra.dark, dusk: !!extra.dusk },
  );
  const page = await context.newPage();
  page.errors = [];
  page.requests = [];
  page.bank = (extra.seed || {})['bmo-ostebank'];
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text())) page.errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !TEARDOWN.test(e.message) && page.errors.push(e.message.slice(0, 200)));
  page.on('request', r => r.frame() === page.mainFrame() && page.requests.push(r.url()));
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await sleep(1500);
  return { context, page };
};

const stand = page =>
  page
    .evaluate(() => {
      const stops = [...document.querySelectorAll('.univers-kort .uk')];
      const index = stops.indexOf(document.querySelector('.h-kiosk'));
      return import('/assets/js/street/street.js').then(module => module.walkTo(index));
    })
    .then(() =>
      page.evaluate(
        () =>
          new Promise(resolve => {
            let quiet = performance.now();
            const t = setInterval(() => {
              if (document.querySelector('.bollenaut').matches('.gaar, .loeber'))
                quiet = performance.now();
              if (performance.now() - quiet > 900) {
                clearInterval(t);
                resolve();
              }
            }, 50);
          }),
      ),
    );

const resetBank = page =>
  page.bank === undefined
    ? null
    : page.evaluate(bank => localStorage.setItem('bmo-ostebank', bank), page.bank);

const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
const openCard = async page => {
  await resetBank(page);
  await page.evaluate(() => document.querySelector('.h-kiosk').click());
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  await sleep(850);
};

const escape = async page => {
  await page.keyboard.press('Escape');
  await sleep(100);
  await filmOver(page);
};

const closeCard = async page => {
  await page.click('#kiosk .shut');
  await sleep(100);
  await filmOver(page);
  await sleep(500);
};

const ui = page =>
  page.evaluate(() => {
    const text = selector => document.querySelector(selector)?.textContent.trim() ?? null;
    const knap = document.querySelector('.kiosk-knap');
    const hats = {};
    for (const b of document.querySelectorAll('.kiosk-hat'))
      hats[b.dataset.hat] = {
        label: b.getAttribute('aria-label'),
        stand: b.querySelector('.kiosk-stand').textContent.trim(),
        picked: b.getAttribute('aria-pressed'),
      };
    return {
      bank: text('.kiosk-ost'),
      knap: knap.textContent.trim(),
      off: knap.disabled,
      vej: [...document.querySelectorAll('.kiosk-vej span')].map(s => s.textContent),
      sagt: text('.kiosk-sagt'),
      hats,
      worn: localStorage.getItem('bmo-hat'),
      owned: localStorage.getItem('bmo-hatte'),
      cheese: localStorage.getItem('bmo-ostebank'),
      streetHat: document.querySelector('.bollenaut .krop .hat')?.getAttribute('href') ?? null,
      focus: document.activeElement.className || document.activeElement.tagName,
    };
  });

const pick = (page, id) => page.click(`.kiosk-hat[data-hat="${id}"]`);

const states = async (browser, options, tag) => {
  step = `states ${tag}`;
  const cases = [
    [0, 'fest', 'Du mangler 10 oste', true, 'Næste hat: Festhat. Du mangler 10 oste.', true],
    [9, 'fest', 'Du mangler 1 ost', true, 'Næste hat: Festhat. Du mangler 1 ost.', true],
    [10, 'fest', 'Køb for 10 oste', false, 'Næste hat: Festhat. Du har ost nok.', false],
    [39, 'bager', 'Du mangler 1 ost', true, 'Næste hat: Festhat. Du har ost nok.', false],
    [40, 'bager', 'Køb for 40 oste', false, 'Næste hat: Festhat. Du har ost nok.', false],
    [2000, 'krone', 'Køb for 500 oste', false, 'Næste hat: Festhat. Du har ost nok.', false],
  ];
  for (const [bank, hat, knap, off, vej, quiet] of cases) {
    const { context, page } = await fresh(browser, options, {
      seed: { 'bmo-ostebank': String(bank) },
    });
    await stand(page);
    await sleep(2200);
    await openCard(page);
    let s = await ui(page);
    check(`${tag} ${bank}: heading line`, s.bank === `Din ost: ${bank}`, s.bank);
    check(`${tag} ${bank}: opens with the cheapest unowned picked`, s.hats.fest.picked === 'true');
    if (hat !== 'fest') {
      await pick(page, hat);
      s = await ui(page);
    }
    check(`${tag} ${bank}: button ${knap}`, s.knap === knap && s.off === off, `${s.knap} ${s.off}`);
    check(`${tag} ${bank}: line`, s.vej[0] === vej, s.vej.join('|'));
    check(
      `${tag} ${bank}: quiet second line`,
      quiet ? s.vej[1] === 'Ost finder du på gaden og i Bolleflugten.' : s.vej.length === 1,
      s.vej.join('|'),
    );
    check(
      `${tag} ${bank}: fest label`,
      s.hats.fest.label === 'Festhat, 10 oste',
      s.hats.fest.label,
    );
    check(`${tag} ${bank}: nothing stored by looking`, s.owned === null && s.worn === null);
    check(
      `${tag} ${bank}: no errors or csp`,
      page.errors.length === 0 && (await page.evaluate(() => window.__csp.length)) === 0,
      page.errors.join('|'),
    );
    await context.close();
  }
  const seeds = [
    [
      { 'bmo-ostebank': '12', 'bmo-hatte': '["fest"]', 'bmo-hat': 'fest' },
      'Næste hat: Bagerhue. Du mangler 28 oste.',
      'fest',
    ],
    [
      { 'bmo-ostebank': '3', 'bmo-hatte': JSON.stringify(IDS), 'bmo-hat': 'ost' },
      'Du har alle seks hatte. Nede i havnen er der mere at bruge ost på.',
      'ost',
    ],
  ];
  for (const [seed, vej, pickedId] of seeds) {
    const { context, page } = await fresh(browser, options, { seed });
    await stand(page);
    await sleep(2200);
    await openCard(page);
    const s = await ui(page);
    check(
      `${tag}: ${vej}`,
      s.vej[0] === vej && (s.vej.length === 1) === vej.startsWith('Du har'),
      s.vej.join('|'),
    );
    check(
      `${tag}: worn is picked on open`,
      s.hats[pickedId].picked === 'true' && s.knap === 'Tag af',
      s.knap,
    );
    check(
      `${tag}: worn label and owned label`,
      s.hats[pickedId].label.endsWith(', på') && s.hats[pickedId].stand === 'På',
    );
    if (vej.startsWith('Du har')) {
      check(
        `${tag}: all owned say Din`,
        s.hats.fest.stand === 'Din' && s.hats.fest.label === 'Festhat, din',
      );
      await pick(page, 'krone');
      check(`${tag}: owned unworn says Tag på`, (await ui(page)).knap === 'Tag på');
    }
    await context.close();
  }
};

const buying = async (browser, options, tag, phone) => {
  step = `buying ${tag}`;
  const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': '100' } });
  await stand(page);
  await sleep(2200);
  await resetBank(page);
  const before = page.requests.length;
  if (phone) {
    await page.locator('.h-kiosk').tap();
    await page.waitForSelector('#kiosk:not([hidden])');
  } else await page.locator('.h-kiosk').click();
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  await sleep(900);
  const fetched = page.requests.slice(before);
  check(
    `${tag} no new file on open (gade.svg from cache only)`,
    fetched.every(u => /\/assets\/gade\.svg\?v=\d+$/.test(u)),
    fetched.join(','),
  );
  check(
    `${tag} opened by pointer: no ring`,
    (await page.evaluate(() => document.querySelector(':focus-visible'))) === null,
  );
  let s = await ui(page);
  const street = await rects(page);
  if (phone) await page.locator('.kiosk-knap').tap();
  else await page.click('.kiosk-knap');
  await sleep(900);
  s = await ui(page);
  check(
    `${tag} bought fest`,
    s.owned === '["fest"]' && s.worn === 'fest' && s.cheese === '90',
    `${s.owned} ${s.worn} ${s.cheese}`,
  );
  check(`${tag} count shown`, s.bank === 'Din ost: 90', s.bank);
  check(`${tag} shelf On and button Tag af`, s.hats.fest.stand === 'På' && s.knap === 'Tag af');
  check(`${tag} live region`, s.sagt === 'Festhat er din.', s.sagt);
  if (!/webkit/.test(tag) || (phone === false && false))
    check(`${tag} focus stays on the button`, s.focus.includes('kiosk-knap'), s.focus);
  check(
    `${tag} the walker wears it`,
    s.streetHat !== null && s.streetHat.endsWith('#hat-fest'),
    s.streetHat,
  );
  const chip = await page.evaluate(() => document.querySelector('.by-tal')?.textContent);
  check(`${tag} chip follows`, chip === '90', chip);
  await pick(page, 'bager');
  await page.click('.kiosk-knap');
  await sleep(900);
  s = await ui(page);
  check(
    `${tag} bought bager, worn`,
    s.owned === '["fest","bager"]' &&
      s.worn === 'bager' &&
      s.cheese === '50' &&
      s.hats.fest.stand === 'Din',
    `${s.owned} ${s.worn} ${s.cheese}`,
  );
  await pick(page, 'fest');
  check(`${tag} owned unworn: Tag på`, (await ui(page)).knap === 'Tag på');
  await page.click('.kiosk-knap');
  s = await ui(page);
  check(
    `${tag} wear another`,
    s.worn === 'fest' && s.streetHat.endsWith('#hat-fest') && s.cheese === '50',
  );
  await page.click('.kiosk-knap');
  s = await ui(page);
  check(
    `${tag} take off`,
    s.worn === null && s.streetHat === null && s.cheese === '50',
    `${s.worn} ${s.streetHat}`,
  );
  await pick(page, 'viking');
  s = await ui(page);
  check(`${tag} cannot afford viking`, s.off && s.knap === 'Du mangler 100 oste', s.knap);
  await pick(page, 'bager');
  await page.click('.kiosk-knap');
  await page.evaluate(() => document.querySelector('#kiosk .shut').click());
  await sleep(600);
  await page.reload();
  await page.waitForSelector('.gade .uk');
  await sleep(1500);
  check(
    `${tag} reload keeps the hat on the walker`,
    (await ui(page)).streetHat?.endsWith('#hat-bager'),
  );
  await stand(page);
  await sleep(2000);
  await openCard(page);
  s = await ui(page);
  check(
    `${tag} reload keeps owned and picks the worn`,
    s.hats.bager.picked === 'true' && s.hats.bager.stand === 'På' && s.hats.fest.stand === 'Din',
  );
  check(
    `${tag} no errors or csp`,
    page.errors.length === 0 && (await page.evaluate(() => window.__csp.length)) === 0,
    page.errors.join('|'),
  );
  void street;
  await context.close();
};

const rects = page =>
  page.evaluate(() => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = 0;
    }
    const out = [];
    for (const el of document.querySelectorAll(
      '.gade .uk, .gade .lag, .bollenaut, .bollenaut .ben, .by-chip, .gade-pynt > *, .gade-forgrund > *, .gade-skyline > *',
    )) {
      const r = el.getBoundingClientRect();
      out.push(
        [
          el.className.baseVal ?? el.className,
          Math.round(r.x * 10),
          Math.round(r.y * 10),
          Math.round(r.width * 10),
          Math.round(r.height * 10),
        ].join(','),
      );
    }
    const krop = document.querySelector('.bollenaut .krop').getBoundingClientRect();
    out.push(['krop', krop.x, krop.y, krop.width, krop.height].join(','));
    out.push(`sw ${document.documentElement.scrollWidth} ${document.documentElement.scrollHeight}`);
    return out;
  });

const walkerMoves = async (browser, options, tag) => {
  step = `walker ${tag}`;
  const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': '0' } });
  await stand(page);
  await sleep(2600);
  const plain = await rects(page);
  for (const id of IDS) {
    await page.evaluate(id => {
      localStorage.setItem(
        'bmo-hatte',
        JSON.stringify(['fest', 'bager', 'nisse', 'viking', 'ost', 'krone']),
      );
      localStorage.setItem('bmo-hat', id);
      window.dispatchEvent(new StorageEvent('storage', { key: 'bmo-hat' }));
    }, id);
    await sleep(250);
    const worn = await rects(page);
    const href = await page.evaluate(() =>
      document.querySelector('.bollenaut .krop .hat')?.getAttribute('href'),
    );
    check(`${tag} ${id}: hat on the walker`, href?.endsWith(`#hat-${id}`), href);
    check(
      `${tag} ${id}: nothing else moves`,
      JSON.stringify(plain) === JSON.stringify(worn),
      plain
        .filter((r, i) => r !== worn[i])
        .slice(0, 3)
        .join(' / '),
    );
  }
  await page.evaluate(() => {
    localStorage.removeItem('bmo-hat');
    window.dispatchEvent(new StorageEvent('storage', { key: 'bmo-hat' }));
  });
  await sleep(250);
  const gone = await rects(page);
  check(`${tag} hat gone: street as before`, JSON.stringify(plain) === JSON.stringify(gone));
  check(
    `${tag} hat element gone`,
    (await page.evaluate(() => document.querySelectorAll('.bollenaut .hat').length)) === 0,
  );
  const clip = await page.evaluate(
    () => getComputedStyle(document.querySelector('.bollenaut .krop')).overflow,
  );
  check(`${tag} krop overflow visible`, clip === 'visible', clip);
  await context.close();
};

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
  step = `layout ${tag}`;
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
  check(
    `${tag}: no errors or csp`,
    page.errors.length === 0 && (await page.evaluate(() => window.__csp.length)) === 0,
    page.errors.join('|'),
  );
  await context.close();
  return m;
};

const keys = async (browser, options, tag) => {
  step = `keys ${tag}`;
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
  step = `news ${tag}`;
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

const hostile = async (browser, options, tag) => {
  step = `hostile ${tag}`;
  const nonsense = [
    ['{"a":1}', 'fest'],
    ['["nope","fest"]', 'fest'],
    ['<img src=x onerror=alert(1)>', '<img src=x>'],
    ['null', 'bager'],
    ['["fest"]', 'krone'],
  ];
  for (const [list, worn] of nonsense) {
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

const twoTabs = async (browser, options, tag) => {
  step = `tabs ${tag}`;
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
  step = `reduced ${tag}`;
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

const steady = async (browser, options, tag) => {
  step = `steady ${tag}`;
  const { context, page } = await fresh(browser, options, {
    seed: { 'bmo-ostebank': '33', 'bmo-hatte': '["fest"]', 'bmo-hat': 'fest' },
  });
  await stand(page);
  await openCard(page);
  await page.evaluate(() => {
    window.__icons = [...document.querySelectorAll('#kiosk svg')];
  });
  const before = page.requests.length;
  for (const id of ['krone', 'nisse', 'fest', 'viking']) await pick(page, id);
  await page.evaluate(() => {
    localStorage.setItem('bmo-ostebank', '34');
    document.dispatchEvent(new CustomEvent('ost:skift', { detail: { antal: 34 } }));
  });
  await page
    .waitForFunction(
      () => document.querySelector('.kiosk-ost').textContent.trim() === 'Din ost: 34',
      null,
      { timeout: 3000 },
    )
    .catch(() => {});
  const after = await page.evaluate(() => {
    const now = [...document.querySelectorAll('#kiosk svg')];
    return {
      count: document.querySelector('.kiosk-ost').textContent.trim(),
      same: now.length === window.__icons.length && now.every((el, n) => el === window.__icons[n]),
      shown: [...document.querySelectorAll('.kiosk-bolle .hat')]
        .filter(el => getComputedStyle(el).visibility === 'visible')
        .map(el => el.getAttribute('href').split('#')[1])
        .join(),
    };
  });
  const asked = page.requests.slice(before).filter(url => /\.svg/.test(url)).length;
  check(`${tag} the count follows`, after.count === 'Din ost: 34', after.count);
  check(
    `${tag} picking hats and a new count redraw no icon`,
    after.same && !asked,
    `same ${after.same}, asked ${asked}`,
  );
  check(
    `${tag} the Bollenaut tries on the picked hat alone`,
    after.shown === 'hat-viking',
    after.shown,
  );
  check(`${tag} no errors`, !page.errors.length, page.errors.join(' | '));
  await context.close();
};

const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const want = name => !only || only.includes(name);

(async () => {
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
  for (const [engineName, launcher] of [
    ['chromium', chromium],
    ['webkit', webkit],
  ]) {
    const browser = await launcher.launch();
    const base = engineName === 'chromium' ? desktop : desktop;
    const tag = `${engineName} 1440`;
    if (want('states')) await states(browser, base, tag);
    if (want('buying')) await buying(browser, base, tag, false);
    if (want('steady')) await steady(browser, base, tag);
    if (want('walker')) await walkerMoves(browser, base, tag);
    if (want('keys')) await keys(browser, base, tag);
    if (want('news')) await pointerNewsletter(browser, base, tag, false);
    if (want('hostile')) await hostile(browser, base, tag);
    if (want('tabs')) await twoTabs(browser, base, tag);
    if (want('reduced')) await reduced(browser, base, tag);
    if (want('layout')) {
      for (const [name, options] of sizes) {
        for (const [theme, extra] of [
          ['day', {}],
          ['dusk', { dusk: true }],
          ['dark', { dark: true }],
        ]) {
          if (theme !== 'day' && !['390', '1440'].includes(name)) continue;
          const opts = engineName === 'webkit' && name === '390' ? { ...phone } : options;
          await layout(browser, opts, `${engineName} ${name} ${theme}`, extra);
        }
      }
    }
    if (want('phone')) {
      const mobile = engineName === 'webkit' ? phone : { ...devices['Pixel 7'] };
      await buying(browser, mobile, `${engineName} phone`, true);
      await pointerNewsletter(browser, mobile, `${engineName} phone`, true);
      await walkerMoves(browser, mobile, `${engineName} phone`);
      await steady(browser, mobile, `${engineName} phone`);
    }
    await browser.close();
  }
  console.log(`hatte_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
