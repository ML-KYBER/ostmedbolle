import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8796').replace(/\/+$/, '');
const SHOTS = path.join(RESULTS, 'natbyg');
const MORNING = new Date('2026-12-10T10:30:00+01:00');
const ROUTE = '#rute/rondo+meyers+hart';
let ok = 0,
  fail = 0;
const check = (name, pass, detail = '') => {
  if (pass) ok++;
  else {
    fail++;
    console.log('FAIL', name, detail);
  }
};

const newPage = async (browser, options, tempo) => {
  const context = await browser.newContext(options);
  await context.addInitScript(
    ({ t, tid }) => {
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid }));
      if (t) localStorage.setItem('bmo-flyv-tempo', String(t));
      document.addEventListener('securitypolicyviolation', e =>
        console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`),
      );
    },
    { t: tempo, tid: MORNING.getTime() },
  );
  const page = await context.newPage();
  page.problems = [];
  page.on('console', m => {
    if (m.type() === 'error' && !page.shooting) page.problems.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => page.problems.push(e.message.slice(0, 200)));
  await page.clock.setFixedTime(MORNING);
  return page;
};

const open = async (page, hash) => {
  await page.goto(`${BASE}/kort/${hash}`);
  await page.waitForSelector('html.klar', { timeout: 30000 });
  await page
    .getByRole('button', { name: 'Nej tak' })
    .click({ timeout: 2500 })
    .catch(() => {});
  await page.waitForSelector('.rute .rute-stop, .rute-kort .rute-sted', {
    state: 'attached',
    timeout: 30000,
  });
};

const flyButton = page => page.locator('.rute-flyv:visible').first();

const title = page => page.locator('.flyv-bar .flyv-tekst b').textContent();

const waitTitle = (page, text, timeout = 10000) =>
  page.waitForFunction(
    t => document.querySelector('.flyv-bar .flyv-tekst b')?.textContent.startsWith(t),
    text,
    { timeout },
  );

const camera = page =>
  page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    const centre = map.getCenter();
    return {
      pitch: map.getPitch(),
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      lon: centre.lng,
      lat: centre.lat,
      maxPitch: map.getMaxPitch(),
      buildings: Boolean(map.getLayer('flyv-huse')) && Boolean(map.getLayer('flyv-huskant')),
      line: map.getSource('rute').serialize().data.geometry?.coordinates?.length ?? 0,
    };
  });

const tapMap = (page, phone) =>
  phone
    ? page.touchscreen.tap(page.viewportSize().width / 2, page.viewportSize().height / 3)
    : page.mouse.click(page.viewportSize().width / 2, page.viewportSize().height / 3);

const routeBack = async (page, phone) => {
  await page.waitForSelector('.flyv-bar', { state: 'detached', timeout: 5000 });
  await page.waitForSelector(phone ? '.rute-kort .rute-sted' : '.rute .rute-stop', {
    state: 'visible',
    timeout: 5000,
  });
};

const flow = async (label, browser, options) => {
  const phone = label.includes('iPhone');
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  const single = await newPage(browser, options, 20);
  await open(single, '#rute/rondo');
  await wait(600);
  check(
    `${label}: one stop has no flight button`,
    (await single.locator('.rute-flyv').count()) === 0,
  );
  await single.context().close();

  const page = await newPage(browser, options, 20);
  await open(page, ROUTE);
  await flyButton(page).waitFor({ timeout: 20000 });
  check(
    `${label}: route card offers Flyv ruten`,
    (await flyButton(page).textContent()).trim() === 'Flyv ruten',
  );
  if (!phone)
    check(
      `${label}: full card shows it too`,
      (await page.locator('.rute .rute-knapper .rute-flyv').count()) === 1,
    );
  await flyButton(page).click();
  await page.waitForSelector('.flyv-bar');
  check(
    `${label}: bar starts at Stop 1 af 3`,
    (await title(page)).startsWith('Stop 1 af 3: '),
    await title(page),
  );
  check(
    `${label}: bar has the plan time line`,
    /^kl\./.test((await page.locator('.flyv-bar small').textContent()).trim()),
  );
  check(
    `${label}: bar has Næste and Stop`,
    (await page.locator('.flyv-bar button:visible').allTextContents()).join() === 'Næste,Stop',
  );
  await page.waitForFunction(() => document.querySelector('#sted').hidden, null, { timeout: 3000 });
  check(`${label}: the panel folded away`, true);
  check(
    `${label}: dock hidden during flight`,
    await page.locator('.knapper').evaluate(el => getComputedStyle(el).visibility === 'hidden'),
  );
  await page.waitForTimeout(2200);
  const first = await camera(page);
  check(`${label}: camera tilts to about 58`, Math.abs(first.pitch - 58) < 3, first.pitch);
  check(`${label}: camera zooms to about 16.5`, Math.abs(first.zoom - 16.5) < 0.3, first.zoom);
  check(`${label}: building layer in the tiles is drawn`, first.buildings);
  check(`${label}: route line stays drawn`, first.line > 10, first.line);
  await page.evaluate(() => document.querySelector('.maplibregl-canvas').focus());
  for (const key of ['Equal', 'ArrowLeft', 'ArrowUp', 'Minus']) await page.keyboard.press(key);
  await page.waitForTimeout(150);
  const keyed = await camera(page);
  check(
    `${label}: map keys do nothing during a flight`,
    keyed.zoom === first.zoom && keyed.lon === first.lon && keyed.lat === first.lat,
    JSON.stringify([first.zoom, keyed.zoom, first.lon, keyed.lon]),
  );
  await waitTitle(page, 'Stop 2 af 3');
  check(`${label}: within ten seconds Stop 2 af 3`, true);
  await page.waitForTimeout(600);
  const second = await camera(page);
  check(
    `${label}: camera has moved`,
    Math.hypot(second.lon - first.lon, second.lat - first.lat) > 0.0003,
  );
  await tapMap(page, phone);
  await page.waitForTimeout(300);
  check(
    `${label}: a tap on the map does not end the flight`,
    (await page.locator('.flyv-bar').count()) === 1,
  );
  await page.keyboard.press('Escape');
  await routeBack(page, phone);
  await page.waitForTimeout(1200);
  const after = await camera(page);
  check(
    `${label}: Escape returns the camera flat`,
    after.pitch < 1 && after.maxPitch === 0,
    `${after.pitch} ${after.maxPitch}`,
  );
  check(`${label}: building layers removed`, !after.buildings);
  check(`${label}: route line still shown`, after.line > 10);
  check(
    `${label}: route card is back with its stops`,
    (
      await page.locator(phone ? '.rute-kort .rute-sted b' : '.rute .rute-sted b').allTextContents()
    ).join() === 'Rondo,Meyers,Hart',
  );
  check(
    `${label}: dock back`,
    await page.locator('.knapper').evaluate(el => getComputedStyle(el).visibility === 'visible'),
  );
  check(
    `${label}: address names the route`,
    (await page.evaluate(() => location.hash)) ===
      ROUTE.replace('rondo+meyers+hart', 'rondo+meyers+hart'),
  );

  await flyButton(page).click();
  await page.waitForSelector('.flyv-bar');
  await waitTitle(page, 'Ruten er fløjet', 60000);
  check(`${label}: a full run ends in Ruten er fløjet`, true);
  check(
    `${label}: end offers Igen and Luk`,
    (await page.locator('.flyv-bar button:visible').allTextContents()).join() === 'Igen,Luk',
  );
  await page.getByRole('button', { name: 'Igen' }).click();
  await waitTitle(page, 'Stop 1 af 3');
  check(`${label}: Igen starts over`, true);
  await waitTitle(page, 'Ruten er fløjet', 60000);
  await page.getByRole('button', { name: 'Luk' }).click();
  await routeBack(page, phone);
  check(`${label}: Luk returns to the route card`, true);

  await flyButton(page).click();
  await page.waitForSelector('.flyv-bar');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await routeBack(page, phone);
  check(`${label}: Stop returns to the route card`, true);
  check(`${label}: no console errors`, page.problems.length === 0, page.problems.join(' | '));
  await page.context().close();

  const slow = await newPage(browser, options);
  await open(slow, ROUTE);
  await flyButton(slow).click();
  await slow.waitForSelector('.flyv-bar');
  check(`${label}: slow start at Stop 1`, (await title(slow)).startsWith('Stop 1 af 3'));
  await slow.getByRole('button', { name: 'Næste' }).click();
  await waitTitle(slow, 'Mod stop 2 af 3', 2000);
  check(`${label}: Næste leaves stop 1, the bar says Mod stop 2 af 3`, true);
  await slow.waitForTimeout(1500);
  await slow.getByRole('button', { name: 'Næste' }).click();
  await slow.waitForTimeout(300);
  check(`${label}: Næste mid-leg arrives at stop 2`, (await title(slow)).startsWith('Stop 2 af 3'));
  await slow.getByRole('button', { name: 'Næste' }).click();
  await waitTitle(slow, 'Mod stop 3 af 3', 2000);
  check(`${label}: Næste advances to stop 3`, true);
  await slow.getByRole('button', { name: 'Næste' }).click();
  await slow.waitForTimeout(300);
  await slow.getByRole('button', { name: 'Næste' }).click();
  await waitTitle(slow, 'Ruten er fløjet', 2000);
  check(`${label}: Næste at the last stop ends the flight`, true);
  await slow.getByRole('button', { name: 'Igen' }).click();
  await waitTitle(slow, 'Stop 1 af 3');
  await slow.waitForTimeout(4200);
  await waitTitle(slow, 'Mod stop 2 af 3', 15000);
  await slow.waitForTimeout(6000);
  slow.shooting = true;
  await slow.screenshot({ path: path.join(SHOTS, `flyv-${phone ? 'iphone' : 'desk'}.png`) });
  slow.shooting = false;
  const small = await slow.evaluate(() => {
    const bar = document.querySelector('.flyv-bar').getBoundingClientRect();
    return { left: bar.left, right: bar.right, width: innerWidth };
  });
  check(
    `${label}: bar fits the screen`,
    small.left >= 0 && small.right <= small.width,
    JSON.stringify(small),
  );
  check(
    `${label}: slow run has no console errors`,
    slow.problems.length === 0,
    slow.problems.join(' | '),
  );
  await slow.keyboard.press('Escape');
  await slow.context().close();

  const still = await newPage(browser, { ...options, reducedMotion: 'reduce' });
  await open(still, ROUTE);
  await flyButton(still).click();
  await still.waitForSelector('.flyv-bar');
  check(
    `${label}: reduced motion starts at Stop 1`,
    (await title(still)).startsWith('Stop 1 af 3'),
  );
  const flat = await camera(still);
  check(
    `${label}: reduced motion stays flat and has no buildings`,
    flat.pitch < 1 && !flat.buildings,
    `${flat.pitch}`,
  );
  await waitTitle(still, 'Stop 2 af 3', 4000);
  check(`${label}: reduced motion steps to Stop 2 af 3`, true);
  await waitTitle(still, 'Stop 3 af 3', 4000);
  await waitTitle(still, 'Ruten er fløjet', 4500);
  check(`${label}: reduced motion ends in Ruten er fløjet`, true);
  await still.getByRole('button', { name: 'Luk' }).click();
  await routeBack(still, phone);
  check(`${label}: reduced motion Luk returns to the route card`, true);
  check(
    `${label}: reduced motion has no console errors`,
    still.problems.length === 0,
    still.problems.join(' | '),
  );
  await still.context().close();
};

(async () => {
  for (const [label, engine, options] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
    ['webkit iPhone', webkit, devices['iPhone 13']],
  ]) {
    const browser = await engine.launch();
    try {
      await flow(label, browser, options);
    } catch (error) {
      fail++;
      console.log('FAIL', label, error.message.split('\n').slice(0, 6).join(' / '));
    }
    await browser.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
