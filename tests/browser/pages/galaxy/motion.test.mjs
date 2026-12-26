import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  onGalaxyScreens,
  openGalaxy,
  ready,
  openSearch,
  pickHart,
  settled,
} from '../../../support/galaxy/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();

const markerState = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.maerke')]
      .filter(n => Number(n.style.opacity) > 0)
      .map(n => n.textContent + n.style.transform)
      .join('|'),
  );

const planetsStayPut = async (browser, label, options) => {
  const still = await openGalaxy(browser, BASE, { ...options, reducedMotion: 'reduce' });
  await ready(still.page, BASE);
  await still.page.waitForTimeout(800);
  await pickHart(still.page);
  await settled(still.page);
  const before = await markerState(still.page);
  await still.page.waitForTimeout(1500);
  const after = await markerState(still.page);
  check(
    label + ' reduced motion keeps planets in place',
    before.length > 20 && before === after,
    before.slice(0, 80),
  );
  check(
    label + ' reduced motion no violations',
    (await still.page.evaluate(() => window.__violations)).length === 0,
  );
  check(
    label + ' reduced motion no page errors',
    still.errors.length === 0,
    still.errors.join(' / '),
  );
  await still.context.close();
};

const planetsOrbit = async (browser, label, options) => {
  const live = await openGalaxy(browser, BASE, options);
  await ready(live.page, BASE);
  await live.page.waitForTimeout(3500);
  await openSearch(live.page);
  await live.page.fill('#sog-felt', 'Hart');
  await live.page.waitForSelector('#forslag button[data-slug="hart"]');
  await live.page.click('#forslag button[data-slug="hart"]');
  await settled(live.page);
  const early = await markerState(live.page);
  await live.page.waitForTimeout(2500);
  const late = await markerState(live.page);
  check(label + ' planets orbit without reduced motion', early !== late);
  await live.context.close();
};

await onGalaxyScreens(async (browser, label, options) => {
  await planetsStayPut(browser, label, options);
  await planetsOrbit(browser, label, options);
});
finish();
