import path from 'node:path';
import { comesTrue } from '../../support/comes-true.mjs';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { faultsOf, openMap } from '../../support/map/visit.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';

const address = await siteAddress();
const SHOTS = path.join(RESULTS, 'time-machine');

const { check, part, finish } = createSuite();

const mapState = page =>
  page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    return {
      shown: map.getSource('steder').serialize().data.features.length,
      layer: Boolean(map.getLayer('tid-pop')),
      source: Boolean(map.getSource('tid-pop')),
    };
  });

const setStep = (page, value) =>
  page.evaluate(step => {
    const slider = document.querySelector('.tid-slider');
    slider.value = step === 'max' ? slider.max : String(step);
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

const text = (page, selector) => page.locator(selector).textContent();
const month = page => text(page, '.tid-maaned');
const countOf = caption => +/(\d+) sted/.exec(caption)[1];

const setHash = (page, hash) =>
  page.evaluate(value => {
    location.hash = value;
  }, hash);

const openExplore = async ({ page, menu }) => {
  await page.click(menu);
  await page.waitForSelector('#sted .mere-menu');
};

const waitForSlider = page => page.waitForSelector('#sted .tid .tid-slider');

const waitForList = async page => {
  await page.click('#liste');
  await page.waitForSelector('#sted .liste .alle li');
};

const restored = (map, total) => map.shown === total && !map.layer;

const fromExplore = async run => {
  const { page, content, check: say } = run;
  await openExplore(run);
  const names = await content.locator('.mere-kort > * b').allTextContents();
  say(
    'Udforsk has the card after Gæt bollen',
    names.indexOf('Tidsmaskinen') === names.indexOf('Gæt bollen') + 1,
    names.join('|'),
  );
  await content.locator('.tid-ind').click();
  await waitForSlider(page);
  say('view title', (await content.locator('.tid h2').textContent()) === 'Tidsmaskinen');
  say(
    'view line',
    (await content.locator('.tid-intro').textContent()) ===
      'Fem år med boller, en måned ad gangen.',
  );
  say('address', (await page.evaluate(() => location.hash)) === '#tidsmaskinen');
  say(
    'back to Udforsk button',
    (await content.locator('.tilbage').textContent()).includes('Udforsk'),
  );
};

const today = async run => {
  const { page, total, check: say } = run;
  const slider = page.locator('.tid-slider');
  run.last = +(await slider.getAttribute('max'));
  say('slider spans the years', run.last >= 58, run.last);
  say('opens at today', (await slider.inputValue()) === String(run.last));
  const caption = await text(page, '.tid-tekst');
  say('last month count equals the places', countOf(caption) === total, `${caption} / ${total}`);
  say(
    'caption pattern',
    /^[A-ZÆØÅ][a-zæøå]+ \d{4}: \d+ steder, median \d+ kr\., score \d,\d$/.test(caption),
    caption,
  );
  const map = await mapState(page);
  say('map shows every place at today', map.shown === total && map.layer, map);
};

const backInTime = async run => {
  const { page, total, check: say } = run;
  await setStep(page, 0);
  const first = await text(page, '.tid-tekst');
  say(
    'first month caption',
    /^Februar 2022: \d+ steder?, median \d+ kr\., score \d,\d$/.test(first),
    first,
  );
  say('first month count is small', countOf(first) >= 1 && countOf(first) <= 8, first);
  say('month text under the slider', (await month(page)) === 'Februar 2022');
  await page.waitForTimeout(300);
  const map = await mapState(page);
  say('map filtered to the first month', map.shown === countOf(first), `${map.shown} / ${first}`);

  await setStep(page, 11);
  const january = await text(page, '.tid-tekst');
  say(
    'January 2023 lower than today',
    countOf(january) > countOf(first) && countOf(january) < total,
    january,
  );
};

const curveAndTable = async ({ page, last, check: say }) => {
  const line = await page.locator('.tid-spor-linje').getAttribute('d');
  say('sparkline drawn', (line || '').startsWith('M'));
  say('table view', (await page.locator('.tid-tabel tbody tr').count()) === last + 1);
  await page.click('.tid-tabel summary');
  say(
    'table box fades its bottom edge',
    await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector('.tid-tabel-boks'), '::after');
      return style.position === 'sticky' && style.backgroundImage.includes('gradient');
    }),
  );
  await page.click('.tid-tabel summary');
};

const playing = async ({ page, last, check: say }) => {
  const before = await month(page);
  await page.click('.tid-afspil');
  say('play button says Pause', (await text(page, '.tid-afspil')) === 'Pause');
  say(
    'play moves the month',
    await comesTrue(
      page.waitForFunction(
        start => document.querySelector('.tid-maaned').textContent !== start,
        before,
        { timeout: 3000 },
      ),
    ),
  );
  await page.click('.tid-afspil');
  const held = await month(page);
  // Longer than a step of the film, so a film that still ran would show.
  await page.waitForTimeout(1300);
  say('pause holds', (await month(page)) === held);
  say('play button back to Afspil', (await text(page, '.tid-afspil')) === 'Afspil');
  await page.click('.tid-knapper .alt');
  say('I dag jumps to today', (await page.locator('.tid-slider').inputValue()) === String(last));
};

const shootAt = async (page, step, file) => {
  await setStep(page, step);
  await page.waitForTimeout(1500);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: path.join(SHOTS, file) });
};

const leaveByEscape = async run => {
  const { page, content, total, check: say } = run;
  await setStep(page, 0);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#sted .mere-menu');
  await page.waitForTimeout(300);
  say('Escape returns to Udforsk', (await page.locator('.tid-tekst').count()) === 0);
  const map = await mapState(page);
  say('Escape restores the full map', restored(map, total) && !map.source, map);

  await waitForList(page);
  await content.locator('.alle li:not([hidden]) button.rad').first().click();
  await page.waitForSelector('#sted .kort h2', { state: 'attached' });
  say(
    'a place still opens from the list',
    (await content.locator('.kort h2').textContent()).length > 1,
  );
};

const leaveByAddress = async ({ page, total, check: say }) => {
  await setHash(page, '#tidsmaskinen');
  say('hash change opens the view', await comesTrue(waitForSlider(page)));
  await setStep(page, 5);
  await setHash(page, '#rondo');
  await page.waitForSelector('#sted .kort h2', { state: 'attached' });
  await page.waitForTimeout(300);
  const map = await mapState(page);
  say('opening a place card ends the view', restored(map, total), map);
};

const leaveByPanel = async run => {
  const { page, total, menu, check: say } = run;
  await page.goto(`${address}/kort/#tidsmaskinen`);
  await page.waitForSelector('#sted.ind .tid .tid-slider', { timeout: 20_000 });
  say('deep link opens the view', (await text(page, '.tid-tekst')).length > 10);
  await setStep(page, 3);
  await page.click('#sted .x');
  await page.waitForTimeout(700);
  const closed = await mapState(page);
  say('closing the panel restores the map', restored(closed, total), closed);

  await setHash(page, '#tidsmaskinen');
  await waitForSlider(page);
  await setStep(page, 4);
  await page.click(menu);
  await page.waitForSelector('#sted .mere-menu');
  await waitForList(page);
  await page.waitForTimeout(300);
  const listed = await mapState(page);
  say('opening the list restores the map', restored(listed, total), listed);
};

const keepsTheFilter = async run => {
  const { page, content, total, check: say } = run;
  await content.locator('.chip', { hasText: 'Score 5+' }).click();
  await page.waitForTimeout(300);
  const filtered = (await mapState(page)).shown;
  say('list filter narrows the map', filtered > 0 && filtered < total, filtered);
  await openExplore(run);
  await content.locator('.tid-ind').click();
  await waitForSlider(page);
  await setStep(page, 2);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#sted .mere-menu');
  await page.waitForTimeout(300);
  const shown = (await mapState(page)).shown;
  say('leaving keeps the list filter on the map', shown === filtered, `${shown} / ${filtered}`);
};

const faultless = async (visitor, say, name) => {
  const faults = (await faultsOf(visitor)).filter(fault => !fault.includes('/api/steder.php'));
  say(name, !faults.length, faults);
};

const wholeView = async (label, engine, device, shot) => {
  const browser = await engine.launch();
  const visitor = await openMap(browser, address, { device });
  const { page } = visitor;
  const run = {
    page,
    content: page.locator('#sted .indhold'),
    menu: label.includes('iPhone') ? '#merek-mobil' : '#merek',
    total: +/^(\d+) steder/.exec(await text(page, '.tal'))[1],
    check: part(label),
  };
  await fromExplore(run);
  await today(run);
  await backInTime(run);
  await curveAndTable(run);
  await playing(run);
  await shootAt(page, 24, shot);
  await leaveByEscape(run);
  await leaveByAddress(run);
  await leaveByPanel(run);
  await keepsTheFilter(run);
  await faultless(visitor, run.check, 'no page errors or violations');
  await browser.close();
};

await wholeView(
  'chromium desktop',
  chromium,
  { viewport: { width: 1440, height: 900 } },
  'computer.png',
);
await wholeView('webkit iPhone', webkit, devices['iPhone 13'], 'phone.png');

const narrow = async browser => {
  const visitor = await openMap(browser, address, {
    device: { viewport: { width: 320, height: 640 } },
    hash: '#tidsmaskinen',
  });
  const { page } = visitor;
  await page.waitForSelector('#sted.ind .tid .tid-slider');
  await shootAt(page, 24, 'narrow.png');
  check(
    '320 wide: nothing overflows sideways',
    await page.evaluate(() => {
      const sheet = document.querySelector('#sted .indhold');
      return sheet.scrollWidth <= sheet.clientWidth + 1;
    }),
  );
  await faultless(visitor, check, '320 wide: no page errors or violations');
};

const calm = async browser => {
  const visitor = await openMap(browser, address, {
    device: { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' },
    hash: '#tidsmaskinen',
  });
  const { page } = visitor;
  await page.waitForSelector('#sted.ind .tid .tid-slider');
  check('reduced motion: no play button', (await page.locator('.tid-afspil').count()) === 0);
  await setStep(page, 3);
  check('reduced motion: slider still works', /Maj 2022/.test(await month(page)));
  await faultless(visitor, check, 'reduced motion: no page errors or violations');
};

for (const visit of [narrow, calm]) {
  const browser = await chromium.launch();
  await visit(browser);
  await browser.close();
}

finish();
