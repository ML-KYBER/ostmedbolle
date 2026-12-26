import { chromium, webkit } from '../../../support/browsers.mjs';
import { filmOver } from '../../../support/town/house-film.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  DESK,
  PHONE,
  loadStreet,
  openStreet,
  settle,
  walkAndSettle,
  where,
} from '../../../support/flugt/street.mjs';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();
const chrome = await chromium.launch();
const safari = await webkit.launch();

const atTheSign = at => Math.abs(at.walker - at.sign) < 3 && !at.inside;

const returning = async (browser, device) => {
  const { page, close } = await openStreet(browser, BASE, device);
  await loadStreet(page, BASE, '#bolleflugten');
  await settle(page);
  const at = await where(page);
  check('a returning visitor with #bolleflugten stands at the signpost', atTheSign(at), at);
  check('and the dusk is deep there', at.dusk > 0.9, at.dusk);
  await close();
};

const typed = async (browser, device) => {
  const { page, troubles, close } = await openStreet(browser, BASE, device);
  await loadStreet(page, BASE);
  await page.evaluate(() => (location.hash = '#bolleflugten'));
  await page.waitForTimeout(600);
  await settle(page);
  const at = await where(page);
  check('#bolleflugten typed in the town walks to the signpost', atTheSign(at), at);
  check('no page errors', troubles.length === 0, troubles);
  await close();
};

const newcomer = async (browser, device) => {
  const { page, close } = await openStreet(browser, BASE, device, { first: true });
  await page.goto(`${BASE}/#bolleflugten`);
  await page.waitForSelector('.gade .hus', { state: 'attached' });
  await page.waitForTimeout(800);
  const seen = await page.evaluate(() => ({
    welcome: document.documentElement.classList.contains('velkomst'),
    hash: location.hash,
  }));
  check(
    'a first visit with #bolleflugten still gets the welcome',
    seen.welcome && seen.hash === '#bolleflugten',
    seen,
  );
  await close();
};

// A copy of the repository has no astronaut model (.gitignore); the welcome does without it.
const WITHOUT_THE_MODEL = /status of 404|^404 .*\/bollenaut\.glb$/;

const noRunByAddress = async (browser, device) => {
  const { context, page, troubles, close } = await openStreet(browser, BASE, device, {
    first: true,
  });
  await context.addInitScript(() => {
    window.__ever = [];
    new MutationObserver(() => {
      for (const name of ['playing', 'flugt', 'afgrund-ind'])
        if (document.documentElement?.classList.contains(name) && !window.__ever.includes(name))
          window.__ever.push(name);
    }).observe(document, { attributes: true, attributeFilter: ['class'], subtree: true });
  });
  await page.goto(`${BASE}/#bolleflugten`);
  await page.waitForSelector('.gade .hus', { state: 'attached' });
  // Long enough for the whole welcome to play.
  await page.waitForTimeout(12000);
  const ever = await page.evaluate(() => window.__ever);
  check('/#bolleflugten never starts a run', ever.length === 0, ever);
  const real = troubles.filter(text => !WITHOUT_THE_MODEL.test(text));
  check('no page errors', real.length === 0, real);
  await close();
};

// Somebody who has been everywhere and has no cheese left: the casino shows the way to the cave.
const PENNILESS = {
  'bmo-ostebank': '0',
  'bmo-by-ost': ['gate', ...Array.from({ length: 15 }, (_, i) => `g${i}`)],
  'bmo-by-fest': { by: 1, ost: 1 },
};

const fromTheCasino = async () => {
  const { page, troubles, close } = await openStreet(chrome, BASE, DESK, { store: PENNILESS });
  await loadStreet(page, BASE);
  await walkAndSettle(page, 5);
  await page.locator('button[data-gade="#spil"]').click();
  await filmOver(page);
  await page.waitForTimeout(1600);
  const link = page.locator('#spil .sats-vej');
  if (await link.count()) {
    await link.click();
    await page.waitForTimeout(900);
    await settle(page);
    const at = await where(page);
    check('Vis vej in Kasinoet walks him to the signpost', atTheSign(at), at);
  } else check('Vis vej is in the menu', false);
  check('no page errors', troubles.length === 0, troubles);
  await close();
};

const recordLine = page =>
  page.evaluate(() => {
    const line = document.querySelector('.flugt-skilt span');
    return line.hidden ? '' : line.textContent;
  });

const signpost = async () => {
  const before = await openStreet(chrome, BASE, DESK);
  await loadStreet(before.page, BASE);
  check('no record line before a run', (await recordLine(before.page)) === '');
  await before.page.evaluate(() => {
    localStorage.setItem('bmo-flugt-rekord', '412');
    const detail = { id: 'flugt', score: 412, best: 412, record: true };
    document.dispatchEvent(new CustomEvent('game:over', { detail }));
  });
  const line = await recordLine(before.page);
  check('Rekord 412 m after a run', line === 'Rekord 412 m', line);
  const name = await before.page.evaluate(
    () => document.querySelector('.flugt-skilt b').textContent,
  );
  check('the board reads Bolleflugten', name === 'Bolleflugten', name);
  await before.close();

  const later = await openStreet(chrome, BASE, DESK, { store: { 'bmo-flugt-rekord': '87' } });
  await loadStreet(later.page, BASE);
  const kept = await recordLine(later.page);
  check('the record is read on load', kept === 'Rekord 87 m', kept);
  await later.close();
};

for (const [name, browser, device] of [
  ['desk', chrome, DESK],
  ['iphone', safari, PHONE],
]) {
  begin(`address ${name}`);
  for (const visit of [returning, typed, newcomer]) await visit(browser, device);
}
begin('address kasino');
await fromTheCasino();
begin('signpost record');
await signpost();
begin('first visit chromium');
await noRunByAddress(chrome, DESK);
begin('first visit webkit');
await noRunByAddress(safari, PHONE);

await chrome.close();
await safari.close();
finish();
