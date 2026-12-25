import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/+$/, '');
const SHOTS = path.join(ROOT, 'previews/natbyg');
const TUESDAY = new Date('2026-12-15T10:30:00+01:00');
const HOME = { latitude: 55.6932, longitude: 12.5523 };
let ok = 0,
  fail = 0;
const check = (name, pass, detail = '') => {
  if (pass) ok++;
  else {
    fail++;
    console.log('FAIL', name, detail);
  }
};

const newPage = async (browser, options, { geolocation = false } = {}) => {
  const context = await browser.newContext({
    ...options,
    ...(geolocation ? { geolocation: HOME, permissions: ['geolocation'] } : {}),
  });
  await context.addInitScript(() => {
    window.__positionReads = 0;
    const real = navigator.geolocation;
    if (!real) return;
    for (const name of ['getCurrentPosition', 'watchPosition']) {
      const original = real[name].bind(real);
      real[name] = (...args) => {
        window.__positionReads++;
        return original(...args);
      };
    }
  });
  await context.addInitScript(tid => {
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    if (!localStorage.getItem('bmo-samtykke'))
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid }));
    document.addEventListener('securitypolicyviolation', e =>
      console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`),
    );
  }, TUESDAY.getTime());
  const page = await context.newPage();
  page.problems = [];
  page.on('console', m => {
    if (m.type() === 'error' && !page.shooting) page.problems.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => page.problems.push(e.message.slice(0, 200)));
  page.foreign = [];
  page.on('request', r => {
    if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) page.foreign.push(r.url());
  });
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/steder.php'))
      page.problems.push(`${r.status()} ${r.url()}`);
  });
  await page.clock.setFixedTime(TUESDAY);
  return page;
};

const openMap = async (page, hash = '') => {
  await page.goto(`${BASE}/kort/${hash}`);
  await page.waitForSelector('html.klar', { timeout: 30000 });
};

const pinCount = page =>
  page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    return map.getSource('steder').serialize().data.features.length;
  });

const shot = async (page, name) => {
  page.shooting = true;
  await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(SHOTS, `spoerg3-${name}.png`) });
  await page.waitForTimeout(300);
  page.shooting = false;
};

const ask = async (page, text) => {
  await page.locator('.spoerg-input').fill(text);
  await page.locator('.spoerg-send').click();
  await page.waitForTimeout(250);
};

const rowNames = page => page.locator('.spoerg-resultater .nv b').allTextContents();

(async () => {
  for (const [label, engine, options, mobile] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }, false],
    ['webkit iPhone', webkit, devices['iPhone 13'], true],
  ]) {
    const browser = await engine.launch();
    const moreButton = mobile ? '#merek-mobil' : '#merek';
    const suffix = mobile ? 'iphone' : 'desk';

    let page = await newPage(browser, options);
    await openMap(page);
    check(label + ' pins start full', (await pinCount(page)) > 100);
    await page.waitForFunction(
      () => document.querySelector('.kredit').classList.contains('lukket'),
      null,
      {
        timeout: 15000,
      },
    );
    check(
      label + ' collapsed credit box: sources are inert',
      await page.evaluate(() => document.querySelector('#kilder').inert),
    );
    await page.click('.kredit .info');
    check(
      label + ' opened credit box: sources are reachable again',
      await page.evaluate(() => !document.querySelector('#kilder').inert),
    );
    await page.click(moreButton);
    await page.waitForSelector('#sted.ind .mere-menu');
    const groups = await page.locator('.mere-menu .mere-gruppe').allTextContents();
    const tile = page.locator('.mere-kort .spoerg-ind');
    check(label + ' tile exists once', (await tile.count()) === 1);
    check(
      label + ' tile sits under På kortet',
      groups[0] === 'På kortet' &&
        (await page.locator('.mere-kort').first().locator('.spoerg-ind').count()) === 1,
      groups.join('|'),
    );
    check(label + ' tile title', (await tile.locator('b').textContent()) === 'Spørg bollen');
    await tile.click();
    await page.waitForSelector('#sted .spoerg');
    check(label + ' hash set', new URL(page.url()).hash === '#spoerg', page.url());
    check(label + ' title', (await page.locator('.spoerg h2').textContent()) === 'Spørg bollen');
    check(
      label + ' back to Udforsk',
      (await page.locator('.spoerg .tilbage').textContent()).includes('Udforsk'),
    );
    check(
      label + ' six example chips',
      (await page.locator('.spoerg-forslag .chip').count()) === 6,
    );
    const exampleTexts = await page.locator('.spoerg-forslag .chip').allTextContents();
    check(
      label + ' example chips start with a capital',
      exampleTexts.every(t => t[0] !== t[0].toLowerCase()),
      exampleTexts.join('|'),
    );
    const chipFit = await page.locator('.spoerg-forslag').evaluate(row => {
      const box = row.getBoundingClientRect(),
        form = document.querySelector('.spoerg-raekke').getBoundingClientRect(),
        last = row.lastElementChild.getBoundingClientRect();
      row.scrollLeft = row.scrollWidth;
      const end = row.lastElementChild.getBoundingClientRect();
      row.scrollLeft = 0;
      return {
        withinPanel: box.right <= form.right + 1 && box.left >= form.left - 1,
        lastReachable: end.right <= box.right - 8,
        scrolls: row.scrollWidth > row.clientWidth,
        last: last.right,
      };
    });
    check(
      label + ' chips stay inside the panel and the last one clears the edge',
      chipFit.withinPanel && chipFit.lastReachable,
      JSON.stringify(chipFit),
    );
    check(label + ' history hidden at first', await page.locator('.spoerg-historik').isHidden());
    check(
      label + ' no voice button',
      (await page.locator('.spoerg button[title*="tale"]').count()) === 0,
    );
    await shot(page, suffix === 'desk' ? 'desk' : 'iphone-tom');

    await ask(page, 'billigste boller på nørrebro');
    check(
      label + ' readback',
      (await page.locator('.spoerg-svar').textContent()) === 'De 5 billigste boller på Nørrebro',
      await page.locator('.spoerg-svar').textContent(),
    );
    await ask(page, 'Billigste Boller På Nørrebro');
    check(
      label + ' capitalised question reads back the same',
      (await page.locator('.spoerg-svar').textContent()) === 'De 5 billigste boller på Nørrebro',
      await page.locator('.spoerg-svar').textContent(),
    );
    await ask(page, 'billigste boller på nørrebro');
    const names = await rowNames(page);
    check(label + ' five result rows', names.length === 5, names.join('|'));
    const subtitles = await page.locator('.spoerg-resultater .nv small').allTextContents();
    const prices = subtitles.map(s => Number(/(\d+) kr\./.exec(s)?.[1]));
    check(
      label + ' prices ascend and all are Nørrebro',
      prices.every((p, i) => !Number.isNaN(p) && (i === 0 || prices[i - 1] <= p)) &&
        subtitles.every(s => s.startsWith('Nørrebro')),
      subtitles.join('|'),
    );
    check(label + ' pins narrowed to results', (await pinCount(page)) === 5);
    check(
      label + ' hash holds the question',
      decodeURIComponent(new URL(page.url()).hash) === '#spoerg=billigste boller på nørrebro',
      page.url(),
    );
    check(
      label + ' count line',
      (await page.locator('.spoerg .antal').textContent()).startsWith('5 af '),
    );
    const align = await page.evaluate(() => ({
      count: document.querySelector('.spoerg .antal').offsetTop,
      clear: document.querySelector('.spoerg .ryd').offsetTop,
    }));
    check(
      label + ' count and Ryd share a baseline',
      align.count === align.clear,
      JSON.stringify(align),
    );
    check(label + ' history has one', (await page.locator('.spoerg-historik .chip').count()) === 1);
    await shot(page, suffix === 'desk' ? 'result-desk' : 'iphone');

    await page.locator('.spoerg-forslag .chip').nth(5).click();
    await page.waitForTimeout(250);
    check(
      label + ' chip asks',
      (await page.locator('.spoerg-svar').textContent()) === 'En tilfældig bolle' &&
        (await rowNames(page)).length === 1 &&
        (await pinCount(page)) === 1,
    );
    check(label + ' history has two', (await page.locator('.spoerg-historik .chip').count()) === 2);

    await ask(page, 'åben nu på østerbro');
    const openRows = await page.locator('.spoerg-resultater .nv small').allTextContents();
    check(
      label + ' open now rows say so',
      openRows.length > 0 && openRows.every(s => s.includes('åbent til')),
      openRows.join('|'),
    );
    check(
      label + ' unknown hours are said',
      (await page.locator('.spoerg-note').isVisible()) &&
        (await page.locator('.spoerg-note').textContent()).includes('uden kendte åbningstider'),
    );

    await ask(page, 'bolle med comté under 40 kr');
    const comte = await page.locator('.spoerg-resultater .nv small').allTextContents();
    check(
      label + ' cheese and price',
      comte.length > 0 && comte.every(s => Number(/(\d+) kr\./.exec(s)?.[1]) < 40),
      comte.join('|'),
    );

    await ask(page, 'blablabla');
    check(
      label + ' nonsense says so',
      (await page.locator('.spoerg-note').textContent()).includes('Forstod ikke: blablabla') &&
        (await rowNames(page)).length === 0 &&
        (await pinCount(page)) > 100,
      await page.locator('.spoerg-note').textContent(),
    );

    await ask(page, 'billigste bolle på nørrebro snavs');
    check(
      label + ' unknown word reported, answer kept',
      (await page.locator('.spoerg-note').textContent()).includes('Forstod ikke: snavs') &&
        (await rowNames(page)).length === 1,
    );

    await ask(page, 'under 5 kr på nørrebro');
    check(
      label + ' no match says what to try',
      (await page.locator('.spoerg .antal').textContent()).startsWith('Ingen steder passer') &&
        (await pinCount(page)) > 100,
    );

    await ask(page, 'tæt på mig');
    check(
      label + ' near me asks for position',
      (await page.locator('.spoerg-find').isVisible()) &&
        (await page.locator('.spoerg-note').textContent()).includes('placering'),
    );

    await ask(page, 'de 3 bedste boller på østerbro');
    check(label + ' pins follow the question', (await pinCount(page)) === 3);
    await page.locator('.spoerg .ryd').click();
    check(
      label + ' Ryd restores everything',
      (await pinCount(page)) > 100 &&
        (await rowNames(page)).length === 0 &&
        (await page.locator('.spoerg-input').inputValue()) === '' &&
        new URL(page.url()).hash === '#spoerg' &&
        (await page.locator('.spoerg .ryd').isHidden()),
    );

    await ask(page, 'de 3 bedste boller på østerbro');
    await page.locator('.spoerg-resultater .rad').first().click();
    await page.waitForSelector('#sted .spoerg', { state: 'detached', timeout: 5000 });
    await page.waitForTimeout(300);
    check(
      label + ' place card has a back button to Spørg bollen',
      (await page.locator('#sted .tilbage').first().textContent()).includes('Spørg bollen'),
    );
    await page.locator('#sted .tilbage').first().click();
    await page.waitForSelector('#sted .spoerg .spoerg-input');
    check(
      label + ' back button restores the question',
      (await page.locator('.spoerg-input').inputValue()) === 'de 3 bedste boller på østerbro',
    );
    await page.locator('.spoerg-resultater .rad').first().click();
    await page.waitForSelector('#sted .spoerg', { state: 'detached', timeout: 5000 });
    await page.waitForTimeout(300);
    check(label + ' opening a place restores pins', (await pinCount(page)) > 100);

    await page.click('#liste');
    await page.waitForSelector('#sted .liste');
    check(label + ' list after results has all pins', (await pinCount(page)) > 100);
    await page.click(moreButton);
    await page.locator('.spoerg-ind').click();
    await page.waitForSelector('#sted .spoerg');
    check(
      label + ' history survives reopening',
      (await page.locator('.spoerg-historik .chip').count()) >= 5,
    );
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('bmo-spoerg')));
    check(
      label + ' stored five at most, strings only',
      Array.isArray(stored) && stored.length === 5 && stored.every(s => typeof s === 'string'),
      JSON.stringify(stored),
    );

    const askedQuestion = () =>
      page.evaluate(async () => (await import('/kort/js/core/state.js')).state.askQuestion);
    await ask(page, 'billigste boller på nørrebro');
    check(label + ' question is held in state', (await askedQuestion()) !== '');
    await page.locator('.spoerg-input').focus();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check(
      label + ' escape with text clears results, hash and state',
      (await page.locator('.spoerg-input').inputValue()) === '' &&
        (await rowNames(page)).length === 0 &&
        new URL(page.url()).hash === '#spoerg' &&
        (await askedQuestion()) === '' &&
        (await pinCount(page)) > 100 &&
        (await page.locator('.spoerg').isVisible()),
    );
    await ask(page, 'top 3');
    await page.locator('.spoerg .ryd').click();
    check(label + ' Ryd clears the question in state', (await askedQuestion()) === '');
    await page.locator('.spoerg-input').focus();
    await page.keyboard.press('x');
    check(
      label + ' text field shows an orange border and no outline',
      await page.evaluate(() => {
        const field = document.querySelector('.spoerg-input');
        const style = getComputedStyle(field);
        return (
          field.matches(':focus-visible') &&
          (style.outlineStyle === 'none' || parseFloat(style.outlineWidth) === 0) &&
          style.borderTopColor === 'rgb(255, 99, 44)'
        );
      }),
    );
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#sted .mere-menu', { timeout: 5000 });
    check(
      label + ' escape with empty input lands in Udforsk',
      (await page.locator('.mere-menu h2').textContent()) === 'Udforsk BMO' &&
        (await page.locator('#sted').isVisible()),
    );
    check(
      label + ' escape does not drop focus on the page',
      await page.evaluate(() => document.activeElement !== document.body),
    );
    await page.locator('.spoerg-ind').click();
    await page.waitForSelector('#sted .spoerg');
    await page.locator('#sted .x').click();
    await page.waitForTimeout(700);
    check(
      label + ' Luk by click leaves no focus on the Udforsk button',
      await page.evaluate(id => document.activeElement?.id !== id, moreButton.slice(1)),
    );
    await page.click(moreButton);
    await page.locator('.spoerg-ind').click();
    await page.waitForSelector('#sted .spoerg');
    await page.locator('#sted .x').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    check(
      label + ' Luk by keyboard returns focus to the Udforsk button',
      await page.evaluate(id => document.activeElement?.id === id, moreButton.slice(1)),
    );
    check(
      label + ' no violations or errors',
      page.problems.length === 0,
      page.problems.join(' || '),
    );
    check(
      label + ' no request leaves the origin',
      page.foreign.length === 0,
      page.foreign.join(' '),
    );
    await page.context().close();

    page = await newPage(browser, options);
    const question = encodeURIComponent('3 billigste boller på nørrebro');
    await openMap(page, `#spoerg=${question}`);
    await page.waitForSelector('#sted .spoerg-resultater .rad', { timeout: 10000 });
    check(
      label + ' shared link opens the answer',
      (await page.locator('.spoerg-svar').textContent()) === 'De 3 billigste boller på Nørrebro' &&
        (await rowNames(page)).length === 3 &&
        (await page.locator('.spoerg-input').inputValue()) === '3 billigste boller på nørrebro',
    );
    check(label + ' shared link narrows pins', (await pinCount(page)) === 3);
    check(
      label + ' shared link is not stored as history',
      await page.locator('.spoerg-historik').isHidden(),
    );
    await page.evaluate(() => {
      location.hash = `#spoerg=${encodeURIComponent('dyreste bolle')}`;
    });
    await page.waitForTimeout(500);
    check(
      label + ' changing the hash asks again',
      (await page.locator('.spoerg-svar').textContent()) === 'Den dyreste bolle',
    );
    check(label + ' shared link errors', page.problems.length === 0, page.problems.join(' || '));
    await page.context().close();

    page = await newPage(browser, options);
    await openMap(page, '#spoerg');
    await page.waitForSelector('#sted .spoerg');
    check(label + ' bare hash opens the empty view', (await rowNames(page)).length === 0);
    await page.context().close();

    page = await newPage(browser, options);
    await openMap(page, '#spoerg=%3Cimg%20src%3Dx%3E');
    await page.waitForSelector('#sted .spoerg');
    await page.waitForTimeout(300);
    check(
      label + ' markup in the hash is text',
      (await page.locator('#sted .spoerg img[src="x"], #sted .spoerg-input img').count()) === 0 &&
        (await page.locator('.spoerg-input').inputValue()) === '<img src=x>' &&
        (await page.locator('.spoerg-note').textContent()).includes('Forstod ikke: img') &&
        (await page.locator('body img[src="x"]').count()) === 0,
      await page.locator('.spoerg-note').textContent(),
    );
    check(label + ' markup errors', page.problems.length === 0, page.problems.join(' || '));
    check(
      label + ' markup made no foreign request',
      page.foreign.length === 0,
      page.foreign.join(' '),
    );
    await page.context().close();

    for (const bad of ['"text"', '{"a":1}', '5', 'null', '[1,"ok",{"x":1}]']) {
      page = await newPage(browser, options);
      await page.addInitScript(value => localStorage.setItem('bmo-spoerg', value), bad);
      await openMap(page, '#spoerg');
      await page.waitForSelector('#sted .spoerg');
      await ask(page, 'top 3');
      const chips = await page.locator('.spoerg-historik .chip').allTextContents();
      check(
        label + ` bad stored history ${bad} still opens and works`,
        (await rowNames(page)).length === 3 && chips[0] === 'Top 3' && chips.length <= 2,
        chips.join('|'),
      );
      check(
        label + ` bad storage ${bad} errors`,
        page.problems.length === 0,
        page.problems.join(' || '),
      );
      await page.context().close();
    }

    page = await newPage(browser, options, { geolocation: true });
    await openMap(page, '#spoerg');
    await page.waitForSelector('#sted .spoerg');
    await ask(page, 'tæt på mig');
    check(
      label + ' no position read before the click',
      (await page.evaluate(() => window.__positionReads)) === 0,
    );
    await page.locator('.spoerg-find').click();
    await page.waitForSelector('.spoerg-resultater .rad', { timeout: 10000 });
    check(
      label + ' position read once after the click',
      (await page.evaluate(() => window.__positionReads)) === 1,
    );
    await page.waitForSelector('.mig', { state: 'attached', timeout: 5000 }).catch(() => {});
    check(label + ' marker shown', (await page.locator('.mig').count()) === 1);
    await page.waitForTimeout(300);
    const near = await page.locator('.spoerg-resultater .nv small').allTextContents();
    check(
      label + ' near me with permission lists distances',
      near.length > 0 && near.every(s => /\d\s(m|km)$/.test(s)),
      near.join('|'),
    );
    check(
      label + ' near me readback',
      (await page.locator('.spoerg-svar').textContent()) === '10 boller tæt på dig, nærmeste først',
      await page.locator('.spoerg-svar').textContent(),
    );
    check(label + ' position button gone', await page.locator('.spoerg-find').isHidden());
    check(label + ' near errors', page.problems.length === 0, page.problems.join(' || '));
    await page.click(moreButton);
    await page.waitForSelector('#sted .mere-menu');
    await page.waitForTimeout(300);
    check(label + ' marker gone after leaving', (await page.locator('.mig').count()) === 0);
    await page.locator('.spoerg-ind').click();
    await page.waitForSelector('#sted .spoerg');
    await ask(page, 'tæt på mig');
    check(
      label + ' position is asked for again on a new visit',
      await page.locator('.spoerg-find').isVisible(),
    );
    check(label + ' no foreign requests', page.foreign.length === 0, page.foreign.join(' '));
    await page.context().close();

    const small = mobile
      ? {
          viewport: { width: 320, height: 640 },
          deviceScaleFactor: 2,
          hasTouch: true,
          isMobile: false,
        }
      : null;
    if (small) {
      page = await newPage(browser, small);
      await openMap(
        page,
        `#spoerg=${encodeURIComponent('de 3 billigste åbne boller på nørrebro')}`,
      );
      await page.waitForSelector('#sted .spoerg-resultater .rad');
      await page.waitForTimeout(500);
      const overflow = await page
        .locator('#sted .indhold')
        .evaluate(el => el.scrollWidth - el.clientWidth);
      check(label + ' 320 no sideways scroll', overflow <= 1, overflow);
      const chipsScroll = await page
        .locator('.spoerg-forslag')
        .evaluate(el => el.scrollWidth > el.clientWidth);
      check(label + ' 320 chips scroll sideways', chipsScroll);
      const headingLines = await page.locator('.spoerg h2').evaluate(el => {
        const box = el.getBoundingClientRect();
        return box.height / parseFloat(getComputedStyle(el).lineHeight || '20');
      });
      check(label + ' 320 title on one line', headingLines < 1.6, headingLines);
      await shot(page, '320');
      check(label + ' 320 errors', page.problems.length === 0, page.problems.join(' || '));
      await page.context().close();
    }
    await browser.close();
  }
  console.log(`spoerg_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
