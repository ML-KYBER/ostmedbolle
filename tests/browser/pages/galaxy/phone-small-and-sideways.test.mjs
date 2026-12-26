import { setTimeout as sleep } from 'node:timers/promises';
import { overlaps, rectOf } from '../../../support/geometry.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  onGalaxyScreens,
  isPhone,
  picture,
  openGalaxy,
  ready,
  selected,
  pickHart,
  settled,
  visibleLabels,
  hudBoxes,
  labelCheck,
  lastLineWords,
  loopStops,
} from '../../../support/galaxy/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const labelsClear = labelCheck(check);

const narrowPhone = async (browser, label, options) => {
  const narrow = await openGalaxy(browser, BASE, {
    ...options,
    viewport: { width: 320, height: 640 },
  });
  await ready(narrow.page, BASE);
  await narrow.page.waitForTimeout(3000);
  const narrowBoxes = await hudBoxes(narrow.page);
  check(
    label + ' 320: header fits the width',
    narrowBoxes
      .filter(box => box.sel.startsWith('#topbar'))
      .every(box => box.right <= 320.5 && box.left >= -0.5),
    JSON.stringify(narrowBoxes.filter(box => box.right > 320)),
  );
  const title = await rectOf(narrow.page, '#topbar h1');
  check(label + ' 320: the title stays on one line', title.height < 40, title.height);
  await labelsClear(narrow.page, label, '320 overview');
  const ringNames = (await visibleLabels(narrow.page)).filter(
    item => item.text.length > 2 && !item.selected,
  );
  const ringOverlaps = [];
  ringNames.forEach((a, i) =>
    ringNames.slice(i + 1).forEach(b => overlaps(a, b) && ringOverlaps.push(`${a.text}/${b.text}`)),
  );
  check(label + ' 320: labels do not pile up', ringOverlaps.length === 0, ringOverlaps.join());
  await narrowSheets(narrow.page, label);
  check(label + ' 320: no page errors', narrow.errors.length === 0, narrow.errors.join(' / '));
  await narrow.context.close();
};

const narrowSheets = async (page, label) => {
  await page.click('#forklaring-knap');
  await page.waitForTimeout(400);
  const narrowLegend = await rectOf(page, '#forklaring');
  check(
    label + ' 320: legend sheet at most 45 percent',
    narrowLegend.height <= 640 * 0.45 + 1,
    narrowLegend.height,
  );
  check(
    label + ' 320: legend lines do not end on a lone word',
    (await lastLineWords(page)).every(count => count >= 2),
    JSON.stringify(await lastLineWords(page)),
  );
  await page.click('#forklaring-knap');
  await pickHart(page);
  await settled(page);
  await page.waitForTimeout(400);
  const narrowMark = (await visibleLabels(page)).find(item => item.selected);
  const narrowTop = (await rectOf(page, '#topbar')).bottom;
  const narrowSheet = await rectOf(page, '#sted');
  check(
    label + ' 320: the Hart label clears the header',
    narrowMark.top >= narrowTop,
    `${narrowMark.top} ${narrowTop}`,
  );
  check(label + ' 320: the Hart label sits above the sheet', narrowMark.bottom < narrowSheet.top);
  await labelsClear(page, label, '320 planet selected');
  check(
    label + ' 320: no horizontal overflow',
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
};

const sideways = async (browser, label, options) => {
  for (const [name, w, h] of [
    ['', 844, 390],
    ['small', 667, 375],
  ]) {
    const land = await openGalaxy(browser, BASE, { ...options, viewport: { width: w, height: h } });
    await ready(land.page, BASE);
    await land.page.waitForTimeout(3000);
    const topBoxes = await hudBoxes(land.page);
    check(
      label + ` landscape ${w}: top bar usable`,
      topBoxes
        .filter(box => box.sel.startsWith('#topbar'))
        .every(box => box.right <= w + 0.5 && box.bottom <= 80),
      JSON.stringify(topBoxes),
    );
    check(
      label + ` landscape ${w}: search is an icon`,
      !(await land.page.locator('#sog-felt').isVisible()) &&
        (await land.page.locator('#sog-knap').isVisible()),
    );
    await land.page.click('#forklaring-knap');
    await land.page.waitForTimeout(1000);
    const side = await rectOf(land.page, '#forklaring');
    const row = await rectOf(land.page, '.knapper');
    check(
      label + ` landscape ${w}: legend sheet inside the screen`,
      side.right <= w + 0.5 && side.bottom <= h + 0.5 && side.top >= 50,
      JSON.stringify(side),
    );
    check(
      label + ` landscape ${w}: legend does not cover the buttons`,
      !overlaps(side, row),
      JSON.stringify([side, row]),
    );
    await labelsClear(land.page, label, `landscape ${w} legend`);
    await land.page.click('#forklaring-knap');
    await pickHart(land.page);
    await settled(land.page);
    await land.page.waitForTimeout(500);
    const card = await rectOf(land.page, '#sted');
    const pill = (await visibleLabels(land.page)).find(item => item.selected);
    check(
      label + ` landscape ${w}: HUD sheet inside the screen`,
      card.right <= w + 0.5 && card.bottom <= h + 0.5 && card.top >= 50,
      JSON.stringify(card),
    );
    check(
      label + ` landscape ${w}: the planet label is left of the sheet`,
      pill.right < card.left,
      `${pill.right} ${card.left}`,
    );
    await labelsClear(land.page, label, `landscape ${w} planet`);
    if (name === '') await picture(land.page, 'landscape');
    check(
      label + ` landscape ${w}: no page errors`,
      land.errors.length === 0,
      land.errors.join(' / '),
    );
    await land.context.close();
  }
};

const calmPhone = async (browser, label, options) => {
  const { width } = options.viewport;
  const calm = await openGalaxy(browser, BASE, { ...options, reducedMotion: 'reduce' });
  await ready(calm.page, BASE);
  await calm.page.waitForTimeout(800);
  await loopStops(calm.page, 8000);
  const calmFrames = await calm.page.locator('#galakse').getAttribute('data-billeder');
  await sleep(2000);
  check(
    label + ' reduced motion: the loop is stopped after two quiet seconds',
    (await calm.page.locator('#galakse').getAttribute('data-billeder')) === calmFrames &&
      (await calm.page.locator('#galakse').getAttribute('data-loeb')) === 'nej',
    calmFrames,
  );
  await calm.page.click('#rundtur');
  await calm.page.waitForTimeout(700);
  const cut = await calm.page.evaluate(() => {
    const node = document.querySelector('.maerke.valgt');
    if (!node) return null;
    const box = node.getBoundingClientRect();
    return { x: box.left + box.width / 2, op: Number(node.style.opacity) };
  });
  check(
    label + ' reduced motion: the tour starts with a cut',
    cut && cut.op > 0.5 && Math.abs(cut.x - width / 2) < 40,
    JSON.stringify(cut),
  );
  const cutFrom = await selected(calm.page);
  let cutTo = cutFrom;
  for (let i = 0; i < 16 && cutTo === cutFrom; i++) {
    await sleep(500);
    cutTo = await selected(calm.page);
  }
  check(label + ' reduced motion: the tour moves on', cutTo !== cutFrom);
  await calm.page.click('#rundtur');
  await loopStops(calm.page, 8000);
  check(
    label + ' reduced motion: the loop stops again after a cut',
    (await calm.page.locator('#galakse').getAttribute('data-loeb')) === 'nej',
  );
  check(
    label + ' reduced motion: no page errors',
    calm.errors.length === 0,
    calm.errors.join(' / '),
  );
  await calm.context.close();
};

await onGalaxyScreens(async (browser, label, options) => {
  if (!isPhone(label)) return;
  await narrowPhone(browser, label, options);
  await sideways(browser, label, options);
  await calmPhone(browser, label, options);
});
finish();
