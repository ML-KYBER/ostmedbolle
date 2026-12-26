import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { comesTrue } from '../../support/comes-true.mjs';
import { faultsOf, openMap } from '../../support/map/visit.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';

const address = await siteAddress();
const SHOTS = path.join(RESULTS, 'route-flight');
const MORNING = new Date('2026-12-10T10:30:00+01:00');
const ROUTE = '#rute/rondo+meyers+hart';

const { check, part, finish } = createSuite();

const open = async (browser, device, hash, tempo) => {
  const visitor = await openMap(browser, address, {
    hash,
    device,
    now: MORNING,
    store: tempo ? { 'bmo-flyv-tempo': tempo } : {},
  });
  await visitor.page.waitForSelector('.rute .rute-stop, .rute-kort .rute-sted', {
    state: 'attached',
    timeout: 30_000,
  });
  return visitor;
};

const flyButton = page => page.locator('.rute-flyv:visible').first();

const title = page => page.locator('.flyv-bar .flyv-tekst b').textContent();

const buttons = async page =>
  (await page.locator('.flyv-bar button:visible').allTextContents()).join();

const waitTitle = (page, text, timeout = 10_000) =>
  page.waitForFunction(
    start => document.querySelector('.flyv-bar .flyv-tekst b')?.textContent.startsWith(start),
    text,
    { timeout },
  );

const startFlight = async page => {
  await flyButton(page).click();
  await page.waitForSelector('.flyv-bar');
};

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

const tapMap = (page, phone) => {
  const { width, height } = page.viewportSize();
  return phone
    ? page.touchscreen.tap(width / 2, height / 3)
    : page.mouse.click(width / 2, height / 3);
};

const routeBack = async (page, phone) => {
  await page.waitForSelector('.flyv-bar', { state: 'detached', timeout: 5000 });
  await page.waitForSelector(phone ? '.rute-kort .rute-sted' : '.rute .rute-stop', {
    state: 'visible',
    timeout: 5000,
  });
};

const dockBecomes = (page, visibility) =>
  comesTrue(
    page.waitForFunction(
      wanted => getComputedStyle(document.querySelector('.knapper')).visibility === wanted,
      visibility,
      { timeout: 5000 },
    ),
  );

const oneStop = async (browser, { check: say, device }) => {
  const visitor = await open(browser, device, '#rute/rondo', 20);
  // Nothing to wait for: a button would have to turn up after the card.
  await visitor.page.waitForTimeout(600);
  say('one stop has no flight button', (await visitor.page.locator('.rute-flyv').count()) === 0);
  await visitor.close();
};

const takeOff = async (page, { check: say, phone }) => {
  await flyButton(page).waitFor({ timeout: 20_000 });
  say(
    'route card offers Flyv ruten',
    (await flyButton(page).textContent()).trim() === 'Flyv ruten',
  );
  if (!phone)
    say(
      'full card shows it too',
      (await page.locator('.rute .rute-knapper .rute-flyv').count()) === 1,
    );
  await startFlight(page);
  const first = await title(page);
  say('bar starts at Stop 1 af 3', first.startsWith('Stop 1 af 3: '), first);
  const time = (await page.locator('.flyv-bar small').textContent()).trim();
  say('bar has the plan time line', /^kl\./.test(time), time);
  say('bar has Næste and Stop', (await buttons(page)) === 'Næste,Stop');
  const folded = page.waitForFunction(() => document.querySelector('#sted').hidden, null, {
    timeout: 3000,
  });
  say('the panel folded away', await comesTrue(folded));
  say('dock hidden during flight', await dockBecomes(page, 'hidden'));
};

const inTheAir = async (page, { check: say, phone }) => {
  // The camera eases in for two seconds before it can be measured.
  await page.waitForTimeout(2200);
  const first = await camera(page);
  say('camera tilts to about 58', Math.abs(first.pitch - 58) < 3, first.pitch);
  say('camera zooms to about 16.5', Math.abs(first.zoom - 16.5) < 0.3, first.zoom);
  say('building layer in the tiles is drawn', first.buildings);
  say('route line stays drawn', first.line > 10, first.line);
  await page.evaluate(() => document.querySelector('.maplibregl-canvas').focus());
  for (const key of ['Equal', 'ArrowLeft', 'ArrowUp', 'Minus']) await page.keyboard.press(key);
  await page.waitForTimeout(150);
  const keyed = await camera(page);
  say(
    'map keys do nothing during a flight',
    keyed.zoom === first.zoom && keyed.lon === first.lon && keyed.lat === first.lat,
    [first.zoom, keyed.zoom, first.lon, keyed.lon],
  );
  say('within ten seconds Stop 2 af 3', await comesTrue(waitTitle(page, 'Stop 2 af 3')));
  await page.waitForTimeout(600);
  const second = await camera(page);
  say('camera has moved', Math.hypot(second.lon - first.lon, second.lat - first.lat) > 0.0003);
  await tapMap(page, phone);
  await page.waitForTimeout(300);
  say('a tap on the map does not end the flight', (await page.locator('.flyv-bar').count()) === 1);
};

const escapeHome = async (page, { check: say, phone }) => {
  await page.keyboard.press('Escape');
  await routeBack(page, phone);
  await page.waitForTimeout(1200);
  const after = await camera(page);
  say('Escape returns the camera flat', after.pitch < 1 && after.maxPitch === 0, after);
  say('building layers removed', !after.buildings);
  say('route line still shown', after.line > 10);
  const names = page.locator(phone ? '.rute-kort .rute-sted b' : '.rute .rute-sted b');
  say(
    'route card is back with its stops',
    (await names.allTextContents()).join() === 'Rondo,Meyers,Hart',
  );
  say('dock back', await dockBecomes(page, 'visible'));
  say('address names the route', (await page.evaluate(() => location.hash)) === ROUTE);
};

const theWholeWay = async (page, { check: say, phone }) => {
  await startFlight(page);
  say(
    'a full run ends in Ruten er fløjet',
    await comesTrue(waitTitle(page, 'Ruten er fløjet', 60_000)),
  );
  say('end offers Igen and Luk', (await buttons(page)) === 'Igen,Luk');
  await page.getByRole('button', { name: 'Igen' }).click();
  say('Igen starts over', await comesTrue(waitTitle(page, 'Stop 1 af 3')));
  await waitTitle(page, 'Ruten er fløjet', 60_000);
  await page.getByRole('button', { name: 'Luk' }).click();
  say('Luk returns to the route card', await comesTrue(routeBack(page, phone)));

  await startFlight(page);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  say('Stop returns to the route card', await comesTrue(routeBack(page, phone)));
};

const fastFlight = async (browser, run) => {
  const visitor = await open(browser, run.device, ROUTE, 20);
  const { page } = visitor;
  await takeOff(page, run);
  await inTheAir(page, run);
  await escapeHome(page, run);
  await theWholeWay(page, run);
  const faults = await faultsOf(visitor);
  run.check('no console errors', !faults.length, faults);
  await visitor.close();
};

const pressNext = page => page.getByRole('button', { name: 'Næste' }).click();

const stepThrough = async (page, say) => {
  await startFlight(page);
  say('slow start at Stop 1', (await title(page)).startsWith('Stop 1 af 3'));
  await pressNext(page);
  say(
    'Næste leaves stop 1, the bar says Mod stop 2 af 3',
    await comesTrue(waitTitle(page, 'Mod stop 2 af 3', 2000)),
  );
  await page.waitForTimeout(1500);
  await pressNext(page);
  await page.waitForTimeout(300);
  say('Næste mid-leg arrives at stop 2', (await title(page)).startsWith('Stop 2 af 3'));
  await pressNext(page);
  say('Næste advances to stop 3', await comesTrue(waitTitle(page, 'Mod stop 3 af 3', 2000)));
  await pressNext(page);
  await page.waitForTimeout(300);
  await pressNext(page);
  say(
    'Næste at the last stop ends the flight',
    await comesTrue(waitTitle(page, 'Ruten er fløjet', 2000)),
  );
};

const slowFlight = async (browser, run) => {
  const { check: say, phone } = run;
  const visitor = await open(browser, run.device, ROUTE);
  const { page } = visitor;
  await stepThrough(page, say);
  await page.getByRole('button', { name: 'Igen' }).click();
  await waitTitle(page, 'Stop 1 af 3');
  await page.waitForTimeout(4200);
  await waitTitle(page, 'Mod stop 2 af 3', 15_000);
  // The picture is taken in the middle of the leg, where the bar has its most text.
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(SHOTS, `${phone ? 'phone' : 'computer'}.png`) });
  const bar = await page.evaluate(() => {
    const box = document.querySelector('.flyv-bar').getBoundingClientRect();
    return { left: box.left, right: box.right, width: innerWidth };
  });
  say('bar fits the screen', bar.left >= 0 && bar.right <= bar.width, bar);
  const faults = await faultsOf(visitor);
  say('slow run has no console errors', !faults.length, faults);
  await page.keyboard.press('Escape');
  await visitor.close();
};

const stillFlight = async (browser, run) => {
  const { check: say, phone } = run;
  const visitor = await open(browser, { ...run.device, reducedMotion: 'reduce' }, ROUTE);
  const { page } = visitor;
  await startFlight(page);
  say('reduced motion starts at Stop 1', (await title(page)).startsWith('Stop 1 af 3'));
  const flat = await camera(page);
  say('reduced motion stays flat and has no buildings', flat.pitch < 1 && !flat.buildings, flat);
  say('reduced motion steps to Stop 2 af 3', await comesTrue(waitTitle(page, 'Stop 2 af 3', 4000)));
  await waitTitle(page, 'Stop 3 af 3', 4000);
  say(
    'reduced motion ends in Ruten er fløjet',
    await comesTrue(waitTitle(page, 'Ruten er fløjet', 4500)),
  );
  await page.getByRole('button', { name: 'Luk' }).click();
  say('reduced motion Luk returns to the route card', await comesTrue(routeBack(page, phone)));
  const faults = await faultsOf(visitor);
  say('reduced motion has no console errors', !faults.length, faults);
  await visitor.close();
};

for (const [label, engine, device] of [
  ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
  ['webkit iPhone', webkit, devices['iPhone 13']],
]) {
  const run = { check: part(label), device, phone: label.includes('iPhone') };
  const browser = await engine.launch();
  try {
    await oneStop(browser, run);
    await fastFlight(browser, run);
    await slowFlight(browser, run);
    await stillFlight(browser, run);
  } catch (error) {
    check(label, false, error.message.split('\n').slice(0, 6).join(' / '));
  }
  await browser.close();
}
finish();
