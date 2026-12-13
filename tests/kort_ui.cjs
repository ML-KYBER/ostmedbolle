const { chromium, webkit, devices } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8791';
let ok = 0, fail = 0;
const check = (name, passed, info = '') => { if (passed) ok++; else { fail++; console.log('FAIL', name, info); } };

(async () => {
  for (const [label, engine, options] of [['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }], ['webkit iPhone', webkit, devices['iPhone 13']]]) {
    const browser = await engine.launch();
    const context = await browser.newContext(options);
    await context.addInitScript(() => {
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    });
    const page = await context.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    page.on('pageerror', e => errors.push(e.message.slice(0, 160)));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    const sheet = page.locator('#sted');
    const content = page.locator('#sted .indhold');

    await page.goto(`${BASE}/kort/`);
    await page.waitForSelector('html.klar', { timeout: 20000 });
    check(label + ' map loads', await page.locator('#kort canvas').count() > 0);
    check(label + ' place count', /\d+ steder, \d+ anmeldelser/.test(await page.locator('.tal').textContent()));

    await page.click('#liste');
    await page.waitForSelector('#sted.ind .soeg input');
    const rows = content.locator('.alle li:not([hidden]) button.rad');
    const total = await rows.count();
    check(label + ' list rows', total > 10, total);
    await content.locator('.soeg input').fill('vesterbro');
    await page.waitForTimeout(200);
    const searched = await rows.count();
    check(label + ' search narrows', searched > 0 && searched < total, searched);
    check(label + ' search count text', /\d+ steder?$/.test(await content.locator('.antal').textContent()));
    await content.locator('.soeg input').fill('');
    await content.locator('.chip', { hasText: 'Score 5+' }).click();
    await page.waitForTimeout(200);
    check(label + ' filter chip pressed', (await content.locator('.chip', { hasText: 'Score 5+' }).getAttribute('aria-pressed')) === 'true');
    check(label + ' filter clear shown', await content.locator('.linje .ryd').isVisible());
    await content.locator('.chip', { hasText: 'Aarhus' }).click();
    await content.locator('.chip', { hasText: 'Åbent nu' }).click();
    await page.waitForTimeout(200);
    await content.locator('.linje .ryd').click();
    await page.waitForTimeout(200);
    check(label + ' filters cleared', (await rows.count()) === total);

    await rows.first().click();
    await page.waitForSelector('#sted .kort h2', { state: 'attached' });
    const placeName = await content.locator('.kort h2').textContent();
    check(label + ' place opens', placeName.length > 1);
    const hash = await page.evaluate(() => location.hash);
    check(label + ' place address', hash.length > 2, hash);
    check(label + ' back to list button', await content.locator('.tilbage', { hasText: 'Liste' }).count() === 1);
    await page.waitForTimeout(800);
    if (label.includes('iPhone')) {
      await content.locator('.detaljer').click();
      await page.waitForTimeout(500);
      check(label + ' info opens full card', !(await sheet.evaluate(s => s.classList.contains('kort-ind'))));
    }
    check(label + ' visit section', await content.locator('.besog').count() >= 1);
    await page.waitForFunction(() => document.querySelector('#sted .kort-folk')?.textContent.length > 0, null, { timeout: 10000 });
    await content.locator('.bedom-knap:visible').first().click();
    await page.waitForSelector('#sted form.bedom');
    check(label + ' rating form', await content.locator('form.bedom fieldset').count() === 5);
    await content.locator('.tilbage:visible').first().click();
    await page.waitForSelector('#sted .kort h2', { state: 'attached' });
    check(label + ' back from rating', (await content.locator('.kort h2').textContent()) === placeName);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    check(label + ' escape closes', await sheet.evaluate(s => s.hidden));

    await page.goto(`${BASE}/kort/${hash}`);
    await page.waitForSelector('#sted.ind .kort h2', { state: 'attached', timeout: 20000 });
    check(label + ' deep link to place', (await content.locator('.kort h2').textContent()) === placeName);
    await page.click('#sted .x');
    await page.waitForTimeout(700);

    await page.click('#held');
    await page.waitForSelector('#sted.ind .kort h2', { state: 'attached' });
    check(label + ' random pick opens a place', true);
    await page.click('#sted .x');
    if (await page.locator('#ind').isVisible()) {
      await page.click('#ind');
      await page.click('#ud');
    }
    await page.click('#verden');
    await page.waitForSelector('#hop.ind', { timeout: 3000 });
    check(label + ' jump menu opens', (await page.locator('#verden').getAttribute('aria-expanded')) === 'true');
    const jumpChoices = await page.locator('#hop .hop-valg:visible b').allTextContents();
    check(label + ' jump menu choices', ['København', 'Danmark', 'Hele verden'].every(name => jumpChoices.includes(name)), jumpChoices.join(', '));
    await page.locator('#hop .hop-valg', { hasText: 'Hele verden' }).click();
    await page.waitForTimeout(1900);
    check(label + ' jump menu closes after a pick', (await page.locator('#hop').isHidden()) && (await page.locator('#verden').getAttribute('aria-expanded')) === 'false');
    await page.click('#verden');
    await page.waitForSelector('#hop.ind', { timeout: 3000 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    check(label + ' jump menu closes on Escape', await page.locator('#hop').isHidden());
    if (await page.locator('.kredit .info').isVisible()) await page.click('.kredit .info');
    await page.waitForTimeout(300);

    await page.click('#quizk');
    await page.waitForSelector('#sted.ind .quiz .q-knap');
    for (let step = 0; step < 6; step++) {
      const buttons = content.locator('.quiz .q-knap');
      const choice = step === 5 ? buttons.filter({ hasText: 'I København' }) : buttons.first();
      await choice.click();
      await page.waitForTimeout(250);
    }
    await page.waitForSelector('#sted .q-res', { timeout: 10000 });
    check(label + ' quiz result', (await content.locator('.q-navn').textContent()).length > 1);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('bmo-bolletype')));
    check(label + ' quiz stores type', stored && stored.typeNavn && stored.slug, JSON.stringify(stored));
    if (await content.locator('.q-res .tak-knapper button', { hasText: 'Næste bud' }).count()) {
      await content.locator('.q-res .tak-knapper button', { hasText: 'Næste bud' }).click();
      await page.waitForSelector('#sted .q-kicker');
    }
    await content.locator('.q-res button', { hasText: 'Vis på kortet' }).click();
    await page.waitForSelector('#sted .kort h2', { state: 'attached' });
    check(label + ' quiz back button', await content.locator('.tilbage', { hasText: 'Din bolle' }).count() === 1);
    await content.locator('.tilbage', { hasText: 'Din bolle' }).click();
    await page.waitForSelector('#sted .q-res');
    await content.locator('.q-igen').click();
    await page.waitForSelector('#sted .q-knap');
    await content.locator('.q-knap').first().click();
    await content.locator('.q-tilbage').click();
    check(label + ' quiz previous step', (await content.locator('.q-trin').textContent()) === '1 af 6');
    await page.click('#quizk');
    await page.waitForTimeout(700);

    await page.click(label.includes('iPhone') ? '#merek-mobil' : '#merek');
    await content.locator('.stem-ind').click();
    await page.waitForSelector('#sted .stem-soeg input', { timeout: 10000 });
    check(label + ' vote opens', (await content.locator('.stem h2').first().textContent()) === 'Folkets næste bolle');
    await content.locator('.stem-soeg input').fill('bager');
    await page.waitForTimeout(200);
    await content.locator('.stem-soeg .alle li button').first().click();
    await page.waitForSelector('#sted .kandidat .stem-tal');
    check(label + ' candidate opens', /stem/i.test(await content.locator('.stem-tal').textContent()));
    await content.locator('.kandidat .tilbage').click();
    await page.waitForSelector('#sted .stem-soeg input');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);

    await page.evaluate(() => { location.hash = '#find-din-bolle'; });
    await page.waitForSelector('#sted.ind .quiz .q-knap');
    check(label + ' hash change opens quiz', true);
    await page.click('#quizk');

    const phone = label.includes('iPhone');
    const moreButton = page.locator(phone ? '#merek-mobil' : '#merek');
    await moreButton.click();
    await page.waitForSelector('#sted .mere-menu');
    check(label + ' Udforsk lists fifteen cards', (await content.locator('.mere-kort .quiz-ind').count()) === 15);
    check(label + ' Udforsk group labels', (await content.locator('.mere-gruppe').allTextContents()).join('|') === 'På kortet|Sider');
    check(label + ' Udforsk groups hold seven and eight cards', (await content.locator('.mere-kort').evaluateAll(groups => groups.map(group => group.children.length).join())) === '7,8');
    check(label + ' Udforsk page cards', (await content.locator('.mere-kort a.quiz-ind').evaluateAll(links => links.map(link => link.getAttribute('href')).join())) === '/boersen/,/galaksen/,/jul/,/indeks/,/regnskab/,/bydel/,/bag/,/horoskop/');
    check(label + ' Udforsk button shows it is open', (await moreButton.getAttribute('aria-expanded')) === 'true');
    check(label + ' Stem is not in the dock', (await page.locator('#stemk').count()) === 0);
    check(label + ' night button in the dock', await page.locator('#tema').isVisible());
    await page.click('#liste');
    await page.waitForSelector('#sted .liste .alle li');
    check(label + ' list starts with the places', (await content.locator('.quiz-ind').count()) === 0);
    await page.click('#tema');
    await page.waitForTimeout(4800);
    check(label + ' dark mode', await page.evaluate(() => document.documentElement.classList.contains('dark')));
    check(label + ' dark mode stored', (await page.evaluate(() => localStorage.getItem('bmo-mode'))) === 'dark');
    check(label + ' transition cleaned up', (await page.locator('.sky, #kort .foto').count()) === 0);

    await page.route(`${BASE}/kort-embed-test`, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Embed</title><body></body>' }));
    await page.goto(`${BASE}/kort-embed-test`);
    const embedded = await page.evaluate(() => new Promise(resolve => {
      const messages = [];
      addEventListener('message', e => {
        messages.push(e.data);
        if (e.data === 'kort-klar') {
          const frame = document.querySelector('iframe');
          const win = frame.contentWindow;
          win.postMessage({ kant: [1, 2, 3, 4] }, location.origin);
          win.postMessage({ dyk: 'hiv' }, location.origin);
          win.postMessage({ dyk: 'ned' }, location.origin);
          win.postMessage('kort-vist', location.origin);
          win.postMessage({ vis: 'stem' }, location.origin);
          setTimeout(() => {
            frame.contentDocument.querySelector('.hjem').click();
            setTimeout(() => resolve({
              messages,
              inset: frame.contentDocument.documentElement.style.getPropertyValue('--sat'),
              vote: !!frame.contentDocument.querySelector('#sted.ind .stem'),
            }), 300);
          }, 1500);
        }
      });
      const frame = document.createElement('iframe');
      frame.src = '/kort/';
      frame.style.width = '800px';
      frame.style.height = '600px';
      document.body.append(frame);
      setTimeout(() => resolve({ messages, timeout: true }), 20000);
    }));
    check(label + ' embedded ready message', embedded.messages.includes('kort-klar'), JSON.stringify(embedded));
    check(label + ' embedded insets', embedded.inset === '1px', embedded.inset);
    check(label + ' embedded vote message', embedded.vote);
    check(label + ' embedded home link', embedded.messages.some(m => m === 'kort-hjem' || m === 'kort-hjem-tast'), JSON.stringify(embedded.messages));

    console.log(label + ' errors:', errors.length ? errors.join(' | ') : 'none');
    check(label + ' no errors', errors.length === 0);
    await browser.close();
  }
  {
    const browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
    await context.addInitScript(() => {
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/kort/`);
    await page.waitForSelector('html.klar', { timeout: 20000 });
    await page.waitForTimeout(1500);
    const dock = await page.evaluate(() => [...document.querySelectorAll('nav .dok button')].filter(b => b.getClientRects().length).map(b => {
      const label = [...b.querySelectorAll('span')].find(x => x.getClientRects().length && x.getBoundingClientRect().width > 4);
      const r = b.getBoundingClientRect(), t = label?.getBoundingClientRect();
      return { id: b.id, text: label?.textContent, inside: !!t && t.left >= r.left + 2 && t.right <= r.right - 2 };
    }));
    check('320 dock has six labelled buttons', dock.length === 6 && dock.every(item => item.text), JSON.stringify(dock));
    check('320 dock labels clear the dividers', dock.every(item => item.inside), JSON.stringify(dock));
    check('320 dock labels read Liste, Quiz, Overrask, Hop til, Nat, Udforsk', dock.map(item => item.text).join() === 'Liste,Quiz,Overrask,Hop til,Nat,Udforsk', dock.map(item => item.text).join());
    await browser.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
