const { chromium, webkit, devices } = require('playwright');
const path = require('path');
const BASE = (process.argv[2] || 'http://127.0.0.1:8795').replace(/\/$/, '');
const SHOTS = path.join(__dirname, '..', 'previews', 'natbyg');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};

const open = async (browser, options, init) => {
  const context = await browser.newContext(options);
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  });
  if (init) await context.addInitScript(init);
  await context.route(/\/bag\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': POLICY },
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/')) errors.push(r.status() + ' ' + r.url());
  });
  return { context, page, errors };
};

const ready = async (page, hash = '') => {
  await page.goto(`${BASE}/bag/${hash}`);
  await page.waitForFunction(() => document.querySelector('#bag')?.dataset.lage, null, {
    timeout: 30000,
  });
  return page.locator('#bag').getAttribute('data-lage');
};

const scores = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-score]')].map(n => n.textContent).join('|'),
  );

const goStep = async (page, title) => {
  const dot = page.locator(`.prik[aria-label="${title}"]`);
  if (await dot.isVisible()) await dot.click();
};

const chip = async (page, title, field, value) => {
  await goStep(page, title);
  await page.click(`.chip[data-field="${field}"][data-value="${value}"]`);
};

const slide = async (page, title, field, value) => {
  await goStep(page, title);
  await page.evaluate(
    ([field, value]) => {
      const input = document.querySelector(`input[data-field="${field}"]`);
      input.value = String(value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    [field, value],
  );
};

const noViolations = async (page, errors, label) => {
  check(label + ' 0 violations', (await page.evaluate(() => window.__csp)).length === 0);
  check(label + ' 0 errors', errors.length === 0, errors.join(' / '));
};

const loopOf = page => page.locator('#bag').getAttribute('data-loop');

const idleAfter = async (page, label, timeout) => {
  await page.waitForFunction(() => document.querySelector('#bag').dataset.loop === 'idle', null, {
    timeout,
  });
  await page.waitForTimeout(2200);
  check(label + ' loop idle after two quiet seconds', (await loopOf(page)) === 'idle');
};

const suite = async (browser, label, options) => {
  const main = await open(browser, options);
  const { page } = main;
  const mode = await ready(page);
  check(label + ' draws in 3D', mode === 'webgl', mode);
  check(label + ' canvas visible', await page.locator('#laerred').isVisible());
  const box = await page.locator('#scene').boundingBox();
  check(
    label + ' scene is square',
    Math.abs(box.width - box.height) < 2,
    `${box.width}x${box.height}`,
  );
  check(
    label + ' canvas has a label',
    ((await page.locator('#laerred').getAttribute('aria-label')) || '').startsWith('Bolle:'),
  );
  check(label + ' loop attribute is set', ['running', 'idle'].includes(await loopOf(page)));
  const first = await scores(page);

  await chip(page, 'Dej', 'dough', 2);
  const afterDough = await scores(page);
  check(label + ' dough chip changes scores', afterDough !== first, `${first} ${afterDough}`);
  check(
    label + ' chip is pressed',
    (await page
      .locator('.chip[data-field="dough"][data-value="2"]')
      .getAttribute('aria-pressed')) === 'true',
  );
  await chip(page, 'Smør', 'butter', 3);
  await chip(page, 'Ost', 'cheese', 1);
  await chip(page, 'Topping', 'topping', 3);
  await chip(page, 'Skæring', 'cut', 2);
  const afterChips = await scores(page);
  check(label + ' more chips change scores', afterChips !== afterDough);
  await slide(page, 'Hævning', 'proof', 7);
  const afterProof = await scores(page);
  await slide(page, 'Ost', 'thickness', 6);
  const afterThickness = await scores(page);
  check(label + ' thickness slider changes scores', afterProof !== afterThickness);
  await slide(page, 'Ovn', 'temp', 215);
  await slide(page, 'Ovn', 'minutes', 14);
  const good = await scores(page);
  await slide(page, 'Ovn', 'temp', 260);
  await slide(page, 'Ovn', 'minutes', 40);
  const burnt = await scores(page);
  check(label + ' oven sliders change scores', burnt !== good, `${good} ${burnt}`);
  check(
    label + ' burnt gets a verdict',
    (await page.locator('#dom').textContent()).includes('brændt'),
  );
  await slide(page, 'Ovn', 'temp', 215);
  await slide(page, 'Ovn', 'minutes', 14);
  check(label + ' scores come back', (await scores(page)) === good);

  const hash = await page.evaluate(() => location.hash);
  check(label + ' seed in the hash', hash === '#d=2&h=7&o=215-14&s=2&b=3&c=1&m=6&t=3', hash);
  const seeded = await open(browser, options);
  await ready(seeded.page, hash);
  check(label + ' seed restores the scores', (await scores(seeded.page)) === good);
  const pressed = await seeded.page.evaluate(() =>
    [...document.querySelectorAll('.chip[aria-pressed="true"]')]
      .map(n => n.dataset.field + n.dataset.value)
      .join(','),
  );
  check(
    label + ' seed restores the chips',
    pressed === 'dough2,cut2,butter3,cheese1,topping3',
    pressed,
  );
  check(
    label + ' seed restores the sliders',
    (await seeded.page.evaluate(
      () => document.querySelector('input[data-field="thickness"]').value,
    )) === '6',
  );
  check(
    label + ' seeded bun is described',
    (await seeded.page.locator('#laerred').getAttribute('aria-label')).includes('surdej'),
  );
  await noViolations(seeded.page, seeded.errors, label + ' seeded');
  await seeded.context.close();

  await page.click('#sammenlign');
  await page.waitForSelector('#ligner-liste a');
  const links = await page.$$eval('#ligner-liste a', nodes =>
    nodes.map(n => n.getAttribute('href')),
  );
  check(label + ' three comparison links', links.length === 3, links.join());
  check(
    label + ' links point to the map',
    links.every(href => /^\/kort\/#[a-z0-9-]+$/.test(href)),
  );
  const shown = (await scores(page)).split('|').map(v => Number(v.replace(',', '.')));
  const { closestPlaces } = await import('../site/bag/bake-compare.js');
  const { steder } = await import('../site/kort/steder.js');
  const expected = closestPlaces({ bolle: shown[0], smor: shown[1], ost: shown[2] }, steder).map(
    p => `/kort/#${p.slug}`,
  );
  check(label + ' links are the closest places', expected.join() === links.join(), expected.join());
  await chip(page, 'Ost', 'cheese', 4);
  await page.waitForTimeout(300);
  check(label + ' links follow the bun', (await page.$$('#ligner-liste a')).length === 3);

  await page.click('#del');
  await page.waitForFunction(() => document.querySelector('#besked').textContent.length > 0, null, {
    timeout: 5000,
  });
  check(label + ' share gives a message', (await page.locator('#besked').textContent()).length > 3);

  await page.click('#bag-igen');
  check(
    label + ' bag igen restores the defaults',
    (await page.evaluate(() => location.hash)) === '#d=0&h=3&o=200-15&s=1&b=0&c=0&m=4&t=0',
  );
  check(
    label + ' bag igen clears the message',
    (await page.locator('#besked').textContent()) === '',
  );
  await noViolations(page, main.errors, label);
  await main.context.close();
};

const focusSuite = async (browser, label, options) => {
  const { page, context, errors } = await open(browser, options);
  await ready(page);
  const titles = await page.$$eval('.prik', dots => dots.map(d => d.getAttribute('aria-label')));
  let covered = 0;
  let total = 0;
  for (let i = 0; i < titles.length; i++) {
    if (i > 0) await page.click('#trin-naeste');
    await page.waitForTimeout(80);
    const note = await page.locator('.laeser-tekst').textContent();
    check(
      label + ' live region names step ' + titles[i],
      i === 0 || note.startsWith(titles[i]),
      note,
    );
    const controls = page.locator(
      '.trin.aktiv button, .trin.aktiv input, #trin-tilbage, #trin-naeste, .prik',
    );
    const count = await controls.count();
    for (let n = 0; n < count; n++) {
      const control = controls.nth(n);
      if (!(await control.isVisible())) continue;
      await control.focus();
      await page.waitForTimeout(150);
      total++;
      const hidden = await control.evaluate(el => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !(top === el || el.contains(top));
      });
      if (hidden) covered++;
    }
  }
  check(label + ' no focused control is covered', covered === 0, `${covered} of ${total}`);
  const block = await page.evaluate(() => {
    const el = document.querySelector('.venstre');
    return {
      sticky: getComputedStyle(el).position === 'sticky',
      height: el.getBoundingClientRect().height,
      view: innerHeight,
    };
  });
  check(
    label + ' sticky block stays under 40 percent of the screen',
    !block.sticky || block.height <= block.view * 0.4 + 2,
    JSON.stringify(block),
  );
  await noViolations(page, errors, label + ' focus');
  await context.close();
};

const shareSuite = async (browser, label, options) => {
  const withShare = await open(browser, options, () => {
    window.__shared = null;
    navigator.share = async data => {
      window.__shared = data;
    };
  });
  await ready(withShare.page);
  await withShare.page.click('#del');
  await withShare.page.waitForTimeout(300);
  const shared = await withShare.page.evaluate(() => window.__shared);
  check(
    label + ' Web Share gets the link once, in the text',
    Boolean(shared?.text?.includes('Bollesimulatoren') && shared.text.includes('/bag/')) &&
      shared.url === undefined &&
      shared.text.split('/bag/').length === 2,
    JSON.stringify(shared),
  );
  check(
    label + ' Web Share message',
    (await withShare.page.locator('#besked').textContent()) === 'Delt.',
  );
  await withShare.context.close();

  const noShare = await open(browser, options, () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    window.__copied = null;
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => (window.__copied = text) },
      configurable: true,
    });
  });
  await ready(noShare.page);
  await noShare.page.click('#del');
  await noShare.page.waitForTimeout(300);
  const copied = await noShare.page.evaluate(() => window.__copied);
  check(
    label + ' copy fallback has text and link',
    Boolean(copied?.includes('Bollesimulatoren') && copied.includes('/bag/')),
    copied,
  );
  check(
    label + ' copy message',
    (await noShare.page.locator('#besked').textContent()).includes('kopieret'),
  );
  await noShare.context.close();
};

const motionSuite = async (browser, label, options) => {
  const still = await open(browser, { ...options, reducedMotion: 'reduce' });
  await ready(still.page);
  await idleAfter(still.page, label + ' reduced motion', 5000);
  await chip(still.page, 'Dej', 'dough', 3);
  await idleAfter(still.page, label + ' reduced motion after a chip', 5000);
  await noViolations(still.page, still.errors, label + ' reduced');
  await still.context.close();

  const live = await open(browser, options);
  await ready(live.page);
  check(label + ' orbit runs at first', (await loopOf(live.page)) === 'running');
  await idleAfter(live.page, label + ' orbit', 25000);
  const box = await live.page.locator('#laerred').boundingBox();
  if (options.hasTouch) {
    await live.page.evaluate(() =>
      document
        .querySelector('#laerred')
        .dispatchEvent(new WheelEvent('wheel', { deltaY: 200, cancelable: true })),
    );
  } else {
    await live.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await live.page.mouse.down();
    await live.page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 6 });
    await live.page.mouse.up();
  }
  await live.page.waitForTimeout(150);
  check(label + ' drag or wheel wakes the loop', (await loopOf(live.page)) === 'running');
  await idleAfter(live.page, label + ' orbit again', 25000);
  await live.page.focus('#laerred');
  await live.page.keyboard.press('ArrowRight');
  await live.page.waitForTimeout(150);
  check(label + ' arrow key wakes the loop', (await loopOf(live.page)) === 'running');
  await noViolations(live.page, live.errors, label + ' live');
  await live.context.close();
};

const fallbackSuite = async (browser, label, options) => {
  const none = await open(browser, options, () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (/webgl/.test(type)) return null;
      return original.call(this, type, ...rest);
    };
  });
  const { page } = none;
  const mode = await ready(page);
  check(label + ' without WebGL the mode is svg', mode === 'svg', mode);
  check(label + ' svg bun is present', (await page.locator('.bolle-svg').count()) === 1);
  check(label + ' canvas is hidden', !(await page.locator('#laerred').isVisible()));
  const before = await page.locator('.bolle-svg').evaluate(n => n.outerHTML);
  const scoresBefore = await scores(page);
  await chip(page, 'Ost', 'cheese', 3);
  await chip(page, 'Topping', 'topping', 2);
  await slide(page, 'Ost', 'thickness', 8);
  const after = await page.locator('.bolle-svg').evaluate(n => n.outerHTML);
  check(label + ' svg changes with the steps', before !== after);
  check(label + ' scores still change', (await scores(page)) !== scoresBefore);
  await chip(page, 'Skæring', 'cut', 0);
  check(
    label + ' svg changes for a whole bun',
    (await page.locator('.bolle-svg').evaluate(n => n.outerHTML)) !== after,
  );
  await page.click('#sammenlign');
  await page.waitForSelector('#ligner-liste a');
  check(label + ' svg mode compares', (await page.$$('#ligner-liste a')).length === 3);
  await noViolations(page, none.errors, label + ' svg');
  await none.context.close();
};

const phoneSuite = async (browser, label, options) => {
  const { page, context, errors } = await open(browser, options);
  await ready(page);
  const visible = await page.$$eval(
    '.trin',
    nodes => nodes.filter(n => getComputedStyle(n).display !== 'none').length,
  );
  check(label + ' one step open at a time', visible === 1, String(visible));
  check(label + ' stepper is visible', await page.locator('#stepper').isVisible());
  const canvasBox = await page.locator('#scene').boundingBox();
  check(
    label + ' canvas square at the top',
    Math.abs(canvasBox.width - canvasBox.height) < 2 && canvasBox.y < 300,
    JSON.stringify(canvasBox),
  );
  await page.click('#trin-naeste');
  check(
    label + ' Næste opens Hævning',
    (await page.locator('.trin.aktiv').getAttribute('data-trin')) === 'haevning',
  );
  await page.click('#trin-tilbage');
  check(
    label + ' Tilbage opens Dej',
    (await page.locator('.trin.aktiv').getAttribute('data-trin')) === 'dej',
  );
  await page.click('.prik[aria-label="Ost"]');
  const chips = await page.locator('.trin.aktiv .chips').evaluate(n => ({
    scroll: n.scrollWidth,
    client: n.clientWidth,
    overflow: getComputedStyle(n).overflowX,
  }));
  check(
    label + ' chips scroll sideways',
    chips.overflow === 'auto' && chips.scroll > chips.client,
    JSON.stringify(chips),
  );
  for (const title of ['Dej', 'Hævning', 'Ovn', 'Skæring', 'Smør', 'Ost', 'Topping']) {
    await page.click(`.prik[aria-label="${title}"]`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(label + ' no sideways page scroll at ' + title, wide <= 0, String(wide));
  }
  check(
    label + ' last step offers the verdict',
    (await page.locator('#trin-naeste').textContent()) === 'Se dommen',
  );
  await page.click('#trin-naeste');
  await page.waitForTimeout(400);
  check(label + ' verdict is reachable', await page.locator('#dom').isVisible());
  const tight = await page.evaluate(
    () =>
      [...document.querySelectorAll('h1, .knap, .scorer dt, .trin h2')].filter(n => {
        const r = n.getBoundingClientRect();
        return r.width > 0 && r.right > innerWidth + 1;
      }).length,
  );
  check(label + ' nothing runs off the screen', tight === 0, String(tight));
  await noViolations(page, errors, label);
  await context.close();
};

const shots = async (browser, options, name) => {
  const { page, context } = await open(browser, options);
  await ready(page);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(SHOTS, `bag-${name}.png`) });
  if (name === 'desk') {
    await chip(page, 'Dej', 'dough', 2);
    await chip(page, 'Smør', 'butter', 3);
    await chip(page, 'Ost', 'cheese', 3);
    await chip(page, 'Topping', 'topping', 3);
    await chip(page, 'Skæring', 'cut', 2);
    await slide(page, 'Hævning', 'proof', 7);
    await slide(page, 'Ovn', 'temp', 215);
    await slide(page, 'Ovn', 'minutes', 14);
    await slide(page, 'Ost', 'thickness', 3);
    await page.click('#sammenlign');
    await page.waitForSelector('#ligner-liste a');
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, 'bag-result-desk.png') });
  }
  await context.close();
};

(async () => {
  const small = {
    ...devices['iPhone SE'],
    viewport: { width: 320, height: 640 },
    screen: { width: 320, height: 640 },
  };
  const runs = [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }, 'desk', false],
    ['webkit iPhone', webkit, devices['iPhone 13'], 'iphone', true],
  ];
  for (const [label, engine, options, name, phone] of runs) {
    const browser = await engine.launch();
    await suite(browser, label, options);
    await shareSuite(browser, label, options);
    await motionSuite(browser, label, options);
    await fallbackSuite(browser, label, options);
    if (phone) await phoneSuite(browser, label, options);
    if (phone) await focusSuite(browser, label, options);
    await shots(browser, options, name);
    if (phone) {
      await phoneSuite(browser, label + ' 320', small);
      await focusSuite(browser, label + ' 320', small);
      await shots(browser, small, '320');
    }
    if (name === 'desk')
      await focusSuite(browser, 'chromium zoom 200', {
        viewport: { width: 720, height: 450 },
      });
    await browser.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
