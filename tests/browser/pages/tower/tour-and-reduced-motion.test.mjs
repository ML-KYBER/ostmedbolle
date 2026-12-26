import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { data } from '../../../support/tower/data.mjs';
import {
  openTower,
  ready,
  attr,
  jump,
  toTop,
  quietCheck,
  onBothScreens,
  HAT,
} from '../../../support/tower/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const tellsEveryStop = async (page, shot, label, data) => {
  const { niches } = data;
  await page.click('#rundtur');
  const stops = [];
  const wanted = data.stops;
  const started = Date.now();
  let lastLabel = '';
  let lastAt = started;
  const gaps = [];
  for (let i = 0; i < wanted.length; i++) {
    await page
      .waitForFunction(
        want => document.querySelector('#tur-tekst').textContent === want,
        wanted[i].line,
        { timeout: 90000 },
      )
      .catch(() => {});
    const now = Date.now();
    stops.push({
      label: await page.locator('#tur-navn').textContent(),
      line: await page.locator('#tur-tekst').textContent(),
      focus: await attr(page, 'fokus'),
    });
    if (lastLabel) gaps.push(now - lastAt);
    lastLabel = stops[stops.length - 1].label;
    lastAt = now;
    if (i === 1) await shot(page, 'rundtur');
  }
  check(
    label + ' Rundtur shows eight stops with their lines',
    stops.length === 8 &&
      stops.every((stop, i) => stop.line === wanted[i].line && stop.label === wanted[i].label),
    JSON.stringify(stops.map(stop => stop.line)),
  );
  check(
    label + ' each stop stands at its niche',
    stops.every((stop, i) => stop.focus === niches[wanted[i].index].slug),
    JSON.stringify(stops.map(stop => stop.focus)),
  );
  check(
    label + ' Rundtur waits about five seconds at a stop',
    gaps.every(gap => gap >= 4500),
    JSON.stringify(gaps),
  );
  check(
    label + ' the button says Stop during the tour',
    (await page.locator('#rundtur').textContent()) === 'Stop',
  );
  await page
    .waitForFunction(() => document.querySelector('#rundtur').textContent === 'Rundtur', null, {
      timeout: 20000,
    })
    .catch(() => {});
  check(
    label + ' the tour ends by itself after the last stop',
    (await page.locator('#rundtur').textContent()) === 'Rundtur' &&
      !(await page.locator('#tur-linje').isVisible()),
  );
};

const touchStopsIt = async (page, label) => {
  await page.click('#rundtur');
  await page.waitForTimeout(1500);
  check(
    label + ' the tour is running again',
    (await page.locator('#rundtur').getAttribute('aria-pressed')) === 'true',
  );
  const size = page.viewportSize();
  await page.mouse.move(size.width / 2, size.height * 0.3);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(300);
  check(
    label + ' any touch stops the tour',
    (await page.locator('#rundtur').textContent()) === 'Rundtur' &&
      !(await page.locator('#tur-linje').isVisible()),
  );
};

const tourSuite = async (browser, label, options, shot, data) => {
  const { context, page } = await openTower(browser, BASE, { device: options });
  await ready(page, BASE);
  await tellsEveryStop(page, shot, label, data);
  await touchStopsIt(page, label);
  await quiet(page, label + ' tour');
  await context.close();
};

const stillSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const { context, page } = await openTower(browser, BASE, {
    device: { ...options, reducedMotion: 'reduce' },
  });
  await ready(page, BASE);
  check(
    label + ' the stage knows about reduced motion',
    await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
  );
  await page.click('#trin-op');
  await page.waitForTimeout(500);
  const progress = await page.evaluate(() => window.bolletaarn.scene.progress);
  check(
    label + ' a step is instant and lands on a niche',
    Number.isInteger(progress) && progress > 0,
    String(progress),
  );
  check(
    label + ' the focus follows at once',
    (await attr(page, 'fokus')) === niches[0].slug || (await attr(page, 'fokus')) !== '',
  );
  check(
    label + ' the scene does not glide',
    (await page.evaluate(
      () => getComputedStyle(document.querySelector('#taarn')).transitionDuration,
    )) === '0s',
  );
  await page.click('#til-toppen');
  await page.waitForTimeout(1500);
  const top = await page.evaluate(() => [
    window.bolletaarn.scene.progress,
    window.bolletaarn.layout.topSlot,
  ]);
  check(label + ' To the top goes there without a walk', top[0] === top[1], JSON.stringify(top));
  await page.click('#til-toppen');
  await page.waitForTimeout(1500);
  check(
    label + ' Gå ned returns to the door',
    (await page.evaluate(() => window.bolletaarn.scene.progress)) === 0,
  );
  await page.click('#rundtur');
  await page.waitForFunction(
    () => document.querySelector('#tur-tekst').textContent.length > 0,
    null,
    { timeout: 15000 },
  );
  check(
    label + ' Rundtur still tells its first stop',
    (await page.locator('#tur-tekst').textContent()) === data.stops[0].line,
  );
  await page.click('#rundtur');
  await quiet(page, label + ' reduced motion');
  await context.close();
};

const stillRideSuite = async (browser, label, options, shot) => {
  const { context, page } = await openTower(browser, BASE, {
    device: { ...options, reducedMotion: 'reduce' },
    seeds: HAT,
  });
  await ready(page, BASE);
  await jump(page, 30);
  await page.waitForTimeout(400);
  check(
    `${label} reduced motion: the close view cuts at once`,
    await page.evaluate(() => window.bolletaarn.scene.zoom === 1),
  );
  await toTop(page);
  check(
    `${label} reduced motion: Tril ned is hidden`,
    !(await page.locator('#tril-ned').isVisible()),
  );
  check(
    `${label} reduced motion: Gå ned is offered`,
    (await page.locator('#til-toppen').textContent()) === 'Gå ned',
  );
  await shot(page, 'toppen-ro');
  await page.click('#til-toppen');
  await page.waitForFunction(() => window.bolletaarn.scene.progress === 0, null, { timeout: 5000 });
  check(
    `${label} reduced motion: Gå ned goes to the door and no ride ran`,
    await page.evaluate(() => !document.body.dataset.rejse && !window.bolletaarn.page.ride.active),
  );
  check(
    `${label} reduced motion: nothing was stored`,
    (await page.evaluate(() => localStorage.getItem('bmo-taarn-rekord'))) === null,
  );
  await quiet(page, `${label} reduced motion ride`);
  await context.close();
};

await onBothScreens(async (browser, label, options, shot) => {
  await tourSuite(browser, label, options, shot, data);
  await stillSuite(browser, label, options, shot, data);
  await stillRideSuite(browser, label, options, shot);
});
finish();
