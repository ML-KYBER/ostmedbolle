import { chromium, webkit, devices } from '../../support/browsers.mjs';

const B = process.argv[2] || 'http://127.0.0.1:8791',
  SHOTS = process.argv[3];
const KUN = process.argv[4];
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
    const sted = KUN || 'rondo';
    await p.goto(`${B}/kort/#${sted}`);
    await p.waitForSelector('#sted.ind', { timeout: 20000 });
    await p.waitForTimeout(900);
    const rate = await p.evaluate(async () => {
      const e = new TextEncoder();
      let n = 0;
      const t = performance.now();
      while (performance.now() - t < 1500) {
        await Promise.all(
          Array.from({ length: 256 }, (_, k) =>
            crypto.subtle.digest('SHA-256', e.encode('x:' + (n + k))),
          ),
        );
        n += 256;
      }
      return n / ((performance.now() - t) / 1000);
    });
    console.log(
      `${navn}: ${Math.round(rate)} hashes/s, 18 bits needs about ${(262144 / rate).toFixed(2)} s on average`,
    );
    const folkSel = '#sted .kort-folk:visible, #sted .folk-linje:visible';
    const folk0 = await p.locator(folkSel).first().textContent();
    check(navn + ' folk line on empty place', folk0.includes('Ikke bedømt af community'), folk0);
    await p.locator('#sted .bedom-knap:visible').first().click();
    const t0 = Date.now();
    await p.waitForSelector('form.bedom');
    check(navn + ' send disabled at start', await p.isDisabled('.send'));
    for (const [k, v] of [
      ['bolle', 5],
      ['ost', 4],
      ['smor', 3],
    ])
      await p.check(`input[name=${k}][value="${v}"]`);
    check(
      navn + ' live score 4,2',
      (await p.textContent('.din b')) === '4,2',
      await p.textContent('.din b'),
    );
    check(navn + ' no kit yet', await p.isHidden('.din .kit'));
    for (const [k, v] of [
      ['kaffe', 2],
      ['sodt', 6],
    ])
      await p.check(`input[name=${k}][value="${v}"]`);
    check(navn + ' kit shown', await p.isVisible('.din .kit'));
    await p.fill('.pris-felt input', '35');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/bedom-form-${navn.split(' ')[0]}.png` });
    await p.waitForTimeout(Math.max(0, 4600 - (Date.now() - t0)));
    const t1 = Date.now();
    await p.click('.send');
    await p.waitForSelector('#sted h2:text("Tak!")', { timeout: 20000 });
    console.log(`${navn}: submit to thanks ${Date.now() - t1} ms`);
    check(navn + ' thanks score', (await p.textContent('.din b')) === '4,2');
    check(navn + ' thanks folk text', (await p.textContent('.fakta')).includes('1 har bedømt'));
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/bedom-tak-${navn.split(' ')[0]}.png` });
    await p.click('text=Tilbage til stedet');
    await p.waitForTimeout(700);
    const folk1 = await p.locator(folkSel).first().textContent();
    check(
      navn + ' card shows own score',
      folk1.includes('1 har bedømt') && folk1.includes('Din: 4,2'),
      folk1,
    );
    await p.locator('#sted .bedom-knap:visible').first().click();
    await p.waitForSelector('form.bedom');
    check(
      navn + ' prefilled',
      (await p.isChecked('input[name=bolle][value="5"]')) &&
        (await p.inputValue('.pris-felt input')) === '35' &&
        (await p.textContent('.send')).includes('Opdatér'),
    );
    await p.check('input[name=bolle][value="6"]');
    await p.waitForTimeout(4600);
    await p.click('.send');
    await p.waitForSelector('#sted h2:text("Tak!")', { timeout: 20000 });
    check(
      navn + ' update score 4,6',
      (await p.textContent('.din b')) === '4,6',
      await p.textContent('.din b'),
    );
    check(navn + ' update keeps count 1', (await p.textContent('.fakta')).includes('1 har bedømt'));
    await p.click('text=Slet min bedømmelse');
    await p.click('text=Tryk igen for at slette');
    await p
      .locator('#sted .kort-knapper:visible, #sted .handlinger:visible')
      .first()
      .waitFor({ timeout: 8000 });
    await p.waitForTimeout(700);
    const folk2 = await p.locator(folkSel).first().textContent();
    check(navn + ' deleted', folk2.includes('Ikke bedømt af community'), folk2);
    const ls = await p.evaluate(() => [
      localStorage.getItem('bmo-enhed'),
      localStorage.getItem('bmo-bedom'),
    ]);
    check(
      navn + ' device code stored, rating removed',
      /^"[0-9a-f]{64}"$/.test(ls[0]) && !ls[1].includes(sted),
      ls,
    );
    if (!KUN) {
      await p.goto(B + '/kort/#il-buco');
      await p.waitForSelector('#sted.ind', { timeout: 20000 });
      await p.waitForTimeout(500);
      check(navn + ' closed place has no Bedøm', (await p.$$('#sted .bedom-knap')).length === 0);
      await p.goto(B + '/#privatliv');
      await p.waitForTimeout(2500);
      check(
        navn + ' /#privatliv opens policy',
        (await p.isVisible('#privat h3:text("Bedømmelser på Bollekortet")')) &&
          !p.url().includes('#'),
        p.url(),
      );
    }
    check(navn + ' no console errors', !fejl.length, fejl.join(' | '));
    await browser.close();
  }
  console.log(`ui: ${ok} passed, ${fail} failed`);
})();
