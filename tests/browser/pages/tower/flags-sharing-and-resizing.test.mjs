import { setTimeout as sleep } from 'node:timers/promises';
import { comesTrue } from '../../../support/comes-true.mjs';
import { DEFAULTS } from '../../../../site/bag/bake/options.js';
import { score } from '../../../../site/bag/bake/rules.js';
import { decodeSeed, encodeSeed } from '../../../../site/bag/bake/seed.js';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { data } from '../../../support/tower/data.mjs';
import {
  openTower,
  ready,
  jump,
  quietCheck,
  onBothScreens,
  HAT,
} from '../../../support/tower/visit.mjs';
import { shareSheet, dismissedSheet, clipboardOnly } from '../../../support/tower/stubs.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const guessSeed = () =>
  encodeSeed({ ...DEFAULTS, dough: 2, proof: 7, minutes: 18, butter: 2, cheese: 1 });

const tracesSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const rated = niches[Math.floor(niches.length / 2)];
  const seeds = {
    'bmo-bedom': JSON.stringify({ [rated.slug]: { k: [4, 4, 4], pris: 30, bmo: 4, kit: 'x' } }),
    'bmo-bag': guessSeed(),
  };
  const { context, page } = await openTower(browser, BASE, { device: options, seeds });
  await ready(page, BASE);
  const traces = await page.evaluate(() => ({
    flags: window.bolletaarn.page.traces.flags(),
    guest: window.bolletaarn.page.traces.guestSlot(),
  }));
  check(label + ' a flag stands for the rated place', traces.flags === 1);
  check(
    label + ' the latest bake stands on the guest plinth',
    traces.guest > 0,
    String(traces.guest),
  );
  await jump(page, rated.index);
  await page.waitForTimeout(500);
  await shot(page, 'spor-flag');
  const total = score(decodeSeed(seeds['bmo-bag'])).total;
  const ahead = niches.find(niche => niche.total >= total);
  await jump(page, ahead.index);
  await page.waitForTimeout(500);
  await shot(page, 'spor-gaest');
  await page.evaluate(() => {
    localStorage.setItem('bmo-bedom', JSON.stringify({}));
    localStorage.setItem('bmo-bag', 'ikke noget');
    window.bolletaarn.page.traces.refresh();
  });
  const cleared = await page.evaluate(() => ({
    flags: window.bolletaarn.page.traces.flags(),
    guest: window.bolletaarn.page.traces.guestSlot(),
  }));
  check(
    label + ' empty or broken storage clears the traces',
    cleared.flags === 0 && cleared.guest === -1,
    JSON.stringify(cleared),
  );
  await quiet(page, label + ' traces');
  await context.close();
};

const nicheShareSuite = async (browser, label, options, shot, data) => {
  const niche = data.niches[30];
  let made = await openTower(browser, BASE, { device: options, stubs: [shareSheet] });
  await ready(made.page, BASE);
  await jump(made.page, 30);
  await made.page.locator('#plade').click();
  await made.page.waitForTimeout(500);
  await made.page.click('#k-del');
  await made.page.waitForFunction(() => window.__shared, null, { timeout: 5000 });
  const shared = await made.page.evaluate(() => window.__shared);
  check(
    `${label} share: a niche shares its own link`,
    shared.url.endsWith(`/taarnet/#${niche.slug}`) &&
      shared.title === 'Bolletårnet' &&
      !shared.file,
    JSON.stringify(shared),
  );
  check(
    `${label} share: the button says it was shared`,
    (await made.page.locator('#k-del').textContent()) === 'Delt',
  );
  await quiet(made.page, `${label} niche share`);
  await made.context.close();
  made = await openTower(browser, BASE, { device: options, stubs: [clipboardOnly] });
  await ready(made.page, BASE);
  await jump(made.page, 30);
  await made.page.locator('#plade').click();
  await made.page.waitForTimeout(500);
  await made.page.click('#k-del');
  await made.page.waitForTimeout(500);
  const copied = await made.page.evaluate(() => window.__copied);
  check(
    `${label} share: without sharing it copies the link`,
    copied &&
      copied.endsWith(`/taarnet/#${niche.slug}`) &&
      (await made.page.locator('#k-del').textContent()) === 'Kopieret',
    String(copied),
  );
  await made.context.close();
};

const dismissedShareSuite = async (browser, label, options) => {
  const made = await openTower(browser, BASE, { device: options, stubs: [dismissedSheet] });
  await ready(made.page, BASE);
  await jump(made.page, 30);
  await made.page.locator('#plade').click();
  await made.page.waitForTimeout(500);
  await made.page.click('#k-del');
  await made.page.waitForTimeout(600);
  check(
    `${label} share: a dismissed sheet leaves the button and the page as they were`,
    (await made.page.locator('#k-del').textContent()) === 'Del' &&
      (await made.page.evaluate(() => window.__shareCalls)) === 1 &&
      (await made.page.evaluate(() => window.__copied)) === null &&
      (await made.page.locator('#status').textContent()) !== 'Delt.',
  );
  await quiet(made.page, `${label} share dismissed`);
  await made.context.close();
};

const escapeAtStartSuite = async (browser, label, options) => {
  const made = await openTower(browser, BASE, { device: options, seeds: HAT });
  await ready(made.page, BASE);
  await made.context.route(/walker-figur\.svg/, async route => {
    await sleep(1800);
    await route.continue();
  });
  await made.page.evaluate(() => {
    const tower = window.bolletaarn;
    tower.walker.goTo(tower.layout.topSlot, { instant: true });
  });
  await made.page.waitForSelector('#tril-ned', { state: 'visible', timeout: 4000 });
  await made.page.click('#tril-ned');
  await made.page.keyboard.press('Escape');
  await made.page.waitForTimeout(3200);
  const state = await made.page.evaluate(() => ({
    active: window.bolletaarn.page.ride.active,
    ride: document.body.dataset.rejse,
    locked: document.body.dataset.laast,
    inert: document.querySelector('#bund').inert,
    hud: !document.querySelector('#rejse').hidden,
  }));
  check(
    `${label} escape before the first frame: the page is not locked`,
    !state.active && !state.ride && !state.locked && !state.inert && !state.hud,
    JSON.stringify(state),
  );
  await made.page.evaluate(() => {
    const tower = window.bolletaarn;
    tower.walker.goTo(tower.layout.topSlot, { instant: true });
  });
  await made.page.click('#tril-ned');
  check(
    `${label} escape before the first frame: a new ride starts`,
    await comesTrue(
      made.page.waitForFunction(() => document.body.dataset.rejse === 'ja', null, {
        timeout: 8000,
      }),
    ),
  );
  await made.page.keyboard.press('Escape');
  await made.page.waitForTimeout(1800);
  await quiet(made.page, `${label} escape during start`);
  await made.context.close();
};

const atlasWidth = page =>
  page.evaluate(() => window.bolletaarn.walker.figure.mesh.material.map?.image.width ?? 0);

const atlasSuite = async (browser, label, options) => {
  const made = await openTower(browser, BASE, { device: options });
  await ready(made.page, BASE);
  await made.page.waitForTimeout(1200);
  const base = made.page.viewportSize();
  const tall = { width: base.width, height: Math.round(base.height * 1.9) };
  const first = await atlasWidth(made.page);
  await made.page.setViewportSize(tall);
  await made.page.waitForTimeout(1500);
  const tallAtlas = await atlasWidth(made.page);
  await made.page.setViewportSize(base);
  await made.page.waitForTimeout(1500);
  const backAtlas = await atlasWidth(made.page);
  await made.page.setViewportSize(tall);
  await sleep(100);
  await made.page.setViewportSize(base);
  await made.page.waitForTimeout(2200);
  const settled = await atlasWidth(made.page);
  check(
    `${label} a resize to a tall window and back inside the bake leaves the sprite at the final size`,
    first === backAtlas && settled === first && tallAtlas > first,
    `${first} ${tallAtlas} ${backAtlas} ${settled}`,
  );
  console.log(
    `${label} resize atlas base ${first}, tall ${tallAtlas}, back ${backAtlas}, quick ${settled}`,
  );
  const sizes = await made.page.evaluate(() => {
    const map = window.bolletaarn.walker.figure.mesh.material.map.image;
    return [map.width, map.height, devicePixelRatio];
  });
  check(`${label} the sprite atlas stays within 4096 px`, Math.max(sizes[0], sizes[1]) <= 4096);
  console.log(`${label} sprite atlas ${sizes[0]}x${sizes[1]} at ratio ${sizes[2]}`);
  await quiet(made.page, `${label} resize`);
  await made.context.close();
};

await onBothScreens(async (browser, label, options, shot) => {
  await tracesSuite(browser, label, options, shot, data);
  await nicheShareSuite(browser, label, options, shot, data);
  await dismissedShareSuite(browser, label, options, shot);
  await escapeAtStartSuite(browser, label, options, shot);
  await atlasSuite(browser, label, options, shot);
});
finish();
