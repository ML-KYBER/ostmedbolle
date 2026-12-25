import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8796').replace(/\/+$/, '');
const SHOTS = path.join(RESULTS, 'natbyg');
let ok = 0,
  fail = 0;
const check = (name, pass, detail = '') => {
  if (pass) ok++;
  else {
    fail++;
    console.log('FAIL', name, detail);
  }
};

const newPage = async (browser, options) => {
  const context = await browser.newContext(options);
  await context.addInitScript(() => {
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    document.addEventListener('securitypolicyviolation', e =>
      console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  const page = await context.newPage();
  page.problems = [];
  page.on('console', m => {
    if (m.type() === 'error' && !page.shooting) page.problems.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => page.problems.push(e.message.slice(0, 200)));
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/steder.php'))
      page.problems.push(`${r.status()} ${r.url()}`);
  });
  return page;
};

const open = async (page, url) => {
  await page.goto(url);
  await page.waitForSelector('html.klar', { timeout: 20000 });
};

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
  page.evaluate(v => {
    const slider = document.querySelector('.tid-slider');
    slider.value = v === 'max' ? slider.max : String(v);
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

const caption = page => page.locator('.tid-tekst').textContent();
const countOf = text => +/(\d+) sted/.exec(text)[1];

const run = async (label, engine, options, shots) => {
  const browser = await engine.launch();
  const page = await newPage(browser, options);
  const phone = label.includes('iPhone');
  const content = page.locator('#sted .indhold');
  await open(page, `${BASE}/kort/`);
  const total = +/^(\d+) steder/.exec(await page.locator('.tal').textContent())[1];

  await page.click(phone ? '#merek-mobil' : '#merek');
  await page.waitForSelector('#sted .mere-menu');
  const cards = content.locator('.mere-kort > *');
  const names = await cards.locator('b').allTextContents();
  check(
    label + ' Udforsk has the card after Gæt bollen',
    names.indexOf('Tidsmaskinen') === names.indexOf('Gæt bollen') + 1,
    names.join('|'),
  );
  await content.locator('.tid-ind').click();
  await page.waitForSelector('#sted .tid .tid-slider');
  check(label + ' view title', (await content.locator('.tid h2').textContent()) === 'Tidsmaskinen');
  check(
    label + ' view line',
    (await content.locator('.tid-intro').textContent()) ===
      'Fem år med boller, en måned ad gangen.',
  );
  check(label + ' address', (await page.evaluate(() => location.hash)) === '#tidsmaskinen');
  check(
    label + ' back to Udforsk button',
    (await content.locator('.tilbage').textContent()).includes('Udforsk'),
  );

  const last = +(await page.locator('.tid-slider').getAttribute('max'));
  check(label + ' slider spans the years', last >= 58, last);
  check(
    label + ' opens at today',
    (await page.locator('.tid-slider').inputValue()) === String(last),
  );
  const lastCaption = await caption(page);
  check(
    label + ' last month count equals the places',
    countOf(lastCaption) === total,
    `${lastCaption} / ${total}`,
  );
  check(
    label + ' caption pattern',
    /^[A-ZÆØÅ][a-zæøå]+ \d{4}: \d+ steder, median \d+ kr\., score \d,\d$/.test(lastCaption),
    lastCaption,
  );
  let map = await mapState(page);
  check(
    label + ' map shows every place at today',
    map.shown === total && map.layer,
    JSON.stringify(map),
  );

  await setStep(page, 0);
  const firstCaption = await caption(page);
  check(
    label + ' first month caption',
    /^Februar 2022: \d+ steder?, median \d+ kr\., score \d,\d$/.test(firstCaption),
    firstCaption,
  );
  check(
    label + ' first month count is small',
    countOf(firstCaption) >= 1 && countOf(firstCaption) <= 8,
    firstCaption,
  );
  check(
    label + ' month text under the slider',
    (await page.locator('.tid-maaned').textContent()) === 'Februar 2022',
  );
  await page.waitForTimeout(300);
  map = await mapState(page);
  check(
    label + ' map filtered to the first month',
    map.shown === countOf(firstCaption),
    `${map.shown} / ${firstCaption}`,
  );

  await setStep(page, 11);
  const yearCaption = await caption(page);
  check(
    label + ' January 2023 lower than today',
    countOf(yearCaption) > countOf(firstCaption) && countOf(yearCaption) < total,
    yearCaption,
  );
  check(
    label + ' sparkline drawn',
    ((await page.locator('.tid-spor-linje').getAttribute('d')) || '').startsWith('M'),
  );
  check(label + ' table view', (await page.locator('.tid-tabel tbody tr').count()) === last + 1);
  await page.click('.tid-tabel summary');
  check(
    label + ' table box fades its bottom edge',
    await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector('.tid-tabel-boks'), '::after');
      return style.position === 'sticky' && style.backgroundImage.includes('gradient');
    }),
  );
  await page.click('.tid-tabel summary');

  const before = await page.locator('.tid-maaned').textContent();
  await page.click('.tid-afspil');
  check(
    label + ' play button says Pause',
    (await page.locator('.tid-afspil').textContent()) === 'Pause',
  );
  await page.waitForFunction(b => document.querySelector('.tid-maaned').textContent !== b, before, {
    timeout: 3000,
  });
  check(label + ' play moves the month', true);
  await page.click('.tid-afspil');
  const held = await page.locator('.tid-maaned').textContent();
  await page.waitForTimeout(1300);
  check(label + ' pause holds', (await page.locator('.tid-maaned').textContent()) === held);
  check(
    label + ' play button back to Afspil',
    (await page.locator('.tid-afspil').textContent()) === 'Afspil',
  );
  await page.click('.tid-knapper .alt');
  check(
    label + ' I dag jumps to today',
    (await page.locator('.tid-slider').inputValue()) === String(last),
  );

  if (shots) {
    await setStep(page, 24);
    await page.waitForTimeout(1500);
    await page.mouse.move(0, 0);
    page.shooting = true;
    await page.screenshot({ path: path.join(SHOTS, shots) });
    page.shooting = false;
  }

  await setStep(page, 0);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#sted .mere-menu');
  await page.waitForTimeout(300);
  check(label + ' Escape returns to Udforsk', (await page.locator('.tid-tekst').count()) === 0);
  map = await mapState(page);
  check(
    label + ' Escape restores the full map',
    map.shown === total && !map.layer && !map.source,
    JSON.stringify(map),
  );

  await page.click('#liste');
  await page.waitForSelector('#sted .liste .alle li');
  await content.locator('.alle li:not([hidden]) button.rad').first().click();
  await page.waitForSelector('#sted .kort h2', { state: 'attached' });
  check(
    label + ' a place still opens from the list',
    (await content.locator('.kort h2').textContent()).length > 1,
  );

  await page.evaluate(() => {
    location.hash = '#tidsmaskinen';
  });
  await page.waitForSelector('#sted .tid .tid-slider');
  check(label + ' hash change opens the view', true);
  await setStep(page, 5);
  await page.evaluate(() => {
    location.hash = '#rondo';
  });
  await page.waitForSelector('#sted .kort h2', { state: 'attached' });
  await page.waitForTimeout(300);
  map = await mapState(page);
  check(
    label + ' opening a place card ends the view',
    map.shown === total && !map.layer,
    JSON.stringify(map),
  );

  await open(page, `${BASE}/kort/#tidsmaskinen`);
  await page.waitForSelector('#sted.ind .tid .tid-slider', { timeout: 20000 });
  check(
    label + ' deep link opens the view',
    (await page.locator('.tid-tekst').textContent()).length > 10,
  );
  await setStep(page, 3);
  await page.click('#sted .x');
  await page.waitForTimeout(700);
  map = await mapState(page);
  check(
    label + ' closing the panel restores the map',
    map.shown === total && !map.layer,
    JSON.stringify(map),
  );

  await page.evaluate(() => {
    location.hash = '#tidsmaskinen';
  });
  await page.waitForSelector('#sted .tid .tid-slider');
  await setStep(page, 4);
  await page.click(phone ? '#merek-mobil' : '#merek');
  await page.waitForSelector('#sted .mere-menu');
  await page.click('#liste');
  await page.waitForSelector('#sted .liste .alle li');
  await page.waitForTimeout(300);
  map = await mapState(page);
  check(
    label + ' opening the list restores the map',
    map.shown === total && !map.layer,
    JSON.stringify(map),
  );

  await content.locator('.chip', { hasText: 'Score 5+' }).click();
  await page.waitForTimeout(300);
  const filtered = (await mapState(page)).shown;
  check(label + ' list filter narrows the map', filtered > 0 && filtered < total, filtered);
  await page.click(phone ? '#merek-mobil' : '#merek');
  await page.waitForSelector('#sted .mere-menu');
  await content.locator('.tid-ind').click();
  await page.waitForSelector('#sted .tid .tid-slider');
  await setStep(page, 2);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#sted .mere-menu');
  await page.waitForTimeout(300);
  check(
    label + ' leaving keeps the list filter on the map',
    (await mapState(page)).shown === filtered,
    `${(await mapState(page)).shown} / ${filtered}`,
  );

  check(
    label + ' no page errors or violations',
    page.problems.length === 0,
    page.problems.join(' | '),
  );
  await browser.close();
};

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  await run(
    'chromium desktop',
    chromium,
    { viewport: { width: 1440, height: 900 } },
    'tid-desk.png',
  );
  await run('webkit iPhone', webkit, devices['iPhone 13'], 'tid-iphone.png');

  const browser = await chromium.launch();
  const small = await newPage(browser, { viewport: { width: 320, height: 640 } });
  await open(small, `${BASE}/kort/#tidsmaskinen`);
  await small.waitForSelector('#sted.ind .tid .tid-slider');
  await setStep(small, 24);
  await small.waitForTimeout(1500);
  small.shooting = true;
  await small.screenshot({ path: path.join(SHOTS, 'tid-320.png') });
  small.shooting = false;
  check(
    '320 wide: nothing overflows sideways',
    await small.evaluate(() => {
      const sheet = document.querySelector('#sted .indhold');
      return sheet.scrollWidth <= sheet.clientWidth + 1;
    }),
  );
  check(
    '320 wide: no page errors or violations',
    small.problems.length === 0,
    small.problems.join(' | '),
  );
  await browser.close();

  const calm = await chromium.launch();
  const still = await newPage(calm, {
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  await open(still, `${BASE}/kort/#tidsmaskinen`);
  await still.waitForSelector('#sted.ind .tid .tid-slider');
  check('reduced motion: no play button', (await still.locator('.tid-afspil').count()) === 0);
  await setStep(still, 3);
  check(
    'reduced motion: slider still works',
    /Maj 2022/.test(await still.locator('.tid-maaned').textContent()),
  );
  check(
    'reduced motion: no page errors or violations',
    still.problems.length === 0,
    still.problems.join(' | '),
  );
  await calm.close();

  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
