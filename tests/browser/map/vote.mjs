import { chromium, webkit, devices } from '../../support/browsers.mjs';

const B = process.argv[2] || 'http://127.0.0.1:8791',
  SHOTS = process.argv[3];
let ok = 0,
  fail = 0;
const check = (n, c, info = '') => {
  if (c) ok++;
  else {
    fail++;
    console.log('FAIL', n, info);
  }
};
(async () => {
  for (const [navn, motor, opt] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
    ['webkit iPhone', webkit, devices['iPhone 13']],
  ]) {
    const browser = await motor.launch();
    const ctx = await browser.newContext(opt);
    await ctx.addInitScript(() => {
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    });
    const p = await ctx.newPage();
    const fejl = [];
    p.on('console', m => {
      if (m.type() === 'error') fejl.push(m.text().slice(0, 160));
    });
    p.on('pageerror', e => fejl.push(e.message.slice(0, 160)));
    p.on('response', r => {
      if (r.status() >= 400) fejl.push(r.status() + ' ' + r.url());
    });
    const ark = p.locator('#sted .indhold');
    await p.goto(`${B}/kort/#stem`);
    await p.waitForSelector('#sted.ind', { timeout: 20000 });
    await p.waitForSelector('#sted .stem-soeg input', { timeout: 10000 });
    check(
      navn + ' deep link opens the vote',
      (await ark.locator('h2').first().textContent()) === 'Folkets næste bolle',
    );
    check(navn + ' empty race', await ark.locator('.stem-tom').isVisible());
    check(
      navn + ' countdown',
      /Slutter \d+\. \w+ kl\. 20\./.test(await ark.locator('.stem-ur').textContent()),
      await ark.locator('.stem-ur').textContent(),
    );
    const inp = ark.locator('.stem-soeg input');
    await inp.fill('espresso house');
    await p.waitForTimeout(200);
    const rows = await ark.locator('.stem-soeg .alle li').count();
    check(
      navn + ' search finds the chain',
      rows >= 1 &&
        /Espresso House/.test(await ark.locator('.stem-soeg .alle li').first().textContent()),
      rows,
    );
    await inp.fill('xyzqq');
    check(
      navn + ' search with no hits',
      (await ark.locator('.stem-soeg .antal').textContent()) === 'Ingen steder passer',
    );
    await inp.fill('bager');
    await p.waitForTimeout(200);
    const forste = (await ark.locator('.stem-soeg .alle li b').first().textContent()).trim();
    await ark.locator('.stem-soeg .alle li button').first().click();
    await p.waitForSelector('#sted .kandidat', { timeout: 8000 });
    check(
      navn + ' candidate card',
      (await ark.locator('h2').first().textContent()) === forste,
      forste,
    );
    check(
      navn + ' candidate hash',
      decodeURIComponent(await p.evaluate(() => location.hash)).startsWith('#stem/'),
    );
    check(
      navn + ' no votes yet',
      (await ark.locator('.stem-tal').textContent()) === 'Ingen stemmer endnu',
    );
    const t0 = Date.now();
    await ark.locator('.stem-knap').click();
    await p.waitForSelector('#sted .din-maerke', { timeout: 30000 });
    console.log(`${navn}: vote took ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    check(navn + ' thanks', (await ark.locator('.status').textContent()).startsWith('Tak!'));
    check(
      navn + ' one vote',
      (await ark.locator('.stem-tal').textContent()).startsWith('1 stemme'),
      await ark.locator('.stem-tal').textContent(),
    );
    check(
      navn + ' remembered',
      (await p.evaluate(() => JSON.parse(localStorage.getItem('bmo-stem'))))?.runde?.length === 7,
    );
    await ark.locator('.tilbage').click();
    await p.waitForSelector('#sted .loeb:not([hidden]) li', { timeout: 8000 });
    check(
      navn + ' race shows the vote',
      (await ark.locator('.loeb li').count()) === 1 &&
        (await ark.locator('.loeb .tal-stem').textContent()) === '1',
    );
    check(
      navn + ' my vote block',
      (await ark.locator('.din-stemme').isVisible()) &&
        (await ark.locator('.din-stemme .navn-knap').textContent()) === forste,
    );
    await inp.fill('kaffe');
    await p.waitForTimeout(200);
    const anden = (await ark.locator('.stem-soeg .alle li b').first().textContent()).trim();
    await ark.locator('.stem-soeg .alle li button').first().click();
    await p.waitForSelector('#sted .kandidat .stem-knap', { timeout: 8000 });
    check(
      navn + ' move button',
      (await ark.locator('.stem-knap').textContent()) === 'Flyt min stemme hertil',
    );
    await ark.locator('.stem-knap').click();
    await p.waitForSelector('#sted .din-maerke', { timeout: 30000 });
    await ark.locator('.tilbage').click();
    await p.waitForSelector('#sted .loeb:not([hidden]) li', { timeout: 8000 });
    check(
      navn + ' moved',
      (await ark.locator('.loeb li').count()) === 1 &&
        (await ark.locator('.loeb li b').first().textContent()) === anden,
      await ark.locator('.loeb').textContent(),
    );
    const fr = ark.locator('.din-stemme .ryd');
    await fr.click();
    check(navn + ' withdraw asks twice', (await fr.textContent()) === 'Tryk igen for at fortryde');
    await fr.click();
    await p.waitForSelector('#sted .stem-tom:not([hidden])', { timeout: 8000 });
    check(
      navn + ' withdrawn',
      (await ark.locator('.din-stemme').isHidden()) &&
        (await p.evaluate(() => localStorage.getItem('bmo-stem'))) === 'null',
    );
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/stem-${navn.replace(/\W+/g, '-')}.png` });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(700);
    check(
      navn + ' escape closes',
      (await p.locator('#sted').isHidden()) && (await p.evaluate(() => location.hash)) === '',
    );
    await p.locator(navn.includes('iPhone') ? '#merek-mobil' : '#merek').click();
    await p.waitForSelector('#sted .stem-ind', { timeout: 8000 });
    await p.waitForTimeout(400);
    check(
      navn + ' Udforsk banner countdown',
      /dage tilbage|min tilbage/.test(await ark.locator('.stem-ind small').textContent()),
      await ark.locator('.stem-ind small').textContent(),
    );
    await ark.locator('.stem-ind').click();
    await p.waitForSelector('#sted .stem .tilbage', { timeout: 8000 });
    check(
      navn + ' back to Udforsk button',
      (await ark.locator('.stem .tilbage').textContent()) === 'Udforsk',
    );
    await ark.locator('.stem .tilbage').click();
    await p.waitForSelector('#sted .mere-menu', { timeout: 8000 });
    check(navn + ' back in Udforsk', await ark.locator('.stem-ind').isVisible());
    await ark.locator('.stem-ind').focus();
    await p.keyboard.press('Enter');
    await p.waitForTimeout(500);
    check(
      navn + ' keyboard focus lands on the heading',
      await p.evaluate(
        () =>
          document.activeElement?.tagName === 'H2' &&
          document.activeElement.textContent === 'Folkets næste bolle',
      ),
    );
    await p.goto(`${B}/kort/#stem/espresso-house`);
    await p.waitForSelector('#sted .kandidat', { timeout: 20000 });
    check(
      navn + ' candidate deep link',
      (await ark.locator('h2').first().textContent()) === 'Espresso House' &&
        /Kæde med \d+ steder/.test(await ark.locator('.sub').first().textContent()),
    );
    await p.goto(`${B}/kort/#stem/findes-ikke`);
    await p.waitForSelector('#sted .stem-soeg', { timeout: 20000 });
    check(
      navn + ' unknown candidate falls back to the vote',
      (await ark.locator('h2').first().textContent()) === 'Folkets næste bolle',
    );
    await p.goto(`${B}/kort/#rondo`);
    await p.waitForSelector('#sted.ind', { timeout: 20000 });
    check(
      navn + ' place links still work',
      (await p.locator('#sted h2').first().textContent()) === 'Rondo',
    );
    console.log(navn, 'errors:', fejl.length ? fejl : 'none');
    check(navn + ' no console errors', !fejl.length);
    await browser.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
})();
