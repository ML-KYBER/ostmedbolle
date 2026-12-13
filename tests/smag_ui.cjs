const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit, devices } = require(
  path.join(process.env.HOME, '.local/share/playwright/node_modules/playwright'),
);

const BASE = (process.argv[2] || 'http://127.0.0.1:8796').replace(/\/+$/, '');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'previews/natbyg');
let ok = 0,
  fail = 0;
const check = (name, pass, detail = '') => {
  if (pass) ok++;
  else {
    fail++;
    console.log('FAIL', name, detail);
  }
};

const newPage = async (browser, options, { seed = {}, crowd = null, stubShare = false } = {}) => {
  const context = await browser.newContext(options);
  await context.addInitScript(
    ({ seed, stub }) => {
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      if (!localStorage.getItem('bmo-samtykke'))
        localStorage.setItem(
          'bmo-samtykke',
          JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }),
        );
      for (const [key, value] of Object.entries(seed))
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
      document.addEventListener('securitypolicyviolation', e =>
        console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`),
      );
      if (stub) {
        window.__shared = [];
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async data => {
            window.__shared.push(data);
          },
        });
      } else if ('share' in navigator) {
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      }
    },
    { seed, stub: stubShare },
  );
  await context.route('**/api/bedom.php', route =>
    route.request().method() === 'GET'
      ? route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({ steder: crowd || {}, fra: 5 }),
        })
      : route.continue(),
  );
  const page = await context.newPage();
  page.problems = [];
  page.on('request', r => {
    const url = r.url();
    if (/^https?:/.test(url) && new URL(url).hostname !== '127.0.0.1')
      page.problems.push(`request left the origin: ${url}`);
  });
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

const openMap = async (page, hash = '') => {
  await page.goto(`${BASE}/kort/${hash}`);
  await page.waitForSelector('html.klar', { timeout: 30000 });
};

(async () => {
  const { steder } = await import(pathToFileURL(path.join(ROOT, 'site/kort/steder.js')));
  const rated = steder.filter(p => !p.lukket && p.besog[0].bmo != null).slice(0, 8);
  const crowd = Object.fromEntries(
    rated.map((p, i) => [p.slug, [6 + i, Math.max(1, p.besog[0].bmo - 0.4)]]),
  );
  const ratedSeed = {
    [rated[0].slug]: { k: { bolle: 6, ost: 6, smor: 5 }, pris: 55, bmo: 5.8, kit: null },
    [rated[1].slug]: { k: { bolle: 5, ost: 6, smor: 4 }, pris: 50, bmo: 5.2, kit: null },
  };
  const quizSeed = {
    type: 'ost',
    typeNavn: 'Ostehovedet',
    typeTekst: 'x',
    navn: rated[2].navn,
    slug: rated[2].slug,
    pct: 88,
    dato: '2026-12-10',
  };

  for (const [label, engine, options, mobile] of [
    [
      'chromium desktop',
      chromium,
      {
        viewport: { width: 1440, height: 900 },
        permissions: ['clipboard-read', 'clipboard-write'],
      },
      false,
    ],
    ['webkit iPhone', webkit, devices['iPhone 13'], true],
  ]) {
    const browser = await engine.launch();
    const moreButton = mobile ? '#merek-mobil' : '#merek';
    const view = page => page.locator('#sted .smag');
    const shot = async (page, name) => {
      page.shooting = true;
      await page.waitForFunction(() =>
        document.getAnimations().every(a => a.playState !== 'running'),
      );
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(SHOTS, `smag3-${name}.png`) });
      await page.waitForTimeout(300);
      page.shooting = false;
    };
    const tag = mobile ? 'iphone' : 'desk';

    let page = await newPage(browser, options, { crowd });
    await openMap(page);
    await page.click(moreButton);
    await page.waitForSelector('#sted.ind .mere-menu');
    const tile = page.locator('.mere-kort .smag-ind');
    check(
      label + ' tile exists in På kortet',
      (await tile.count()) === 1 && (await tile.locator('b').textContent()) === 'Smagsprofilen',
    );
    check(
      label + ' tile sits in the first group',
      (await page.locator('.mere-kort').first().locator('.smag-ind').count()) === 1,
    );
    await tile.click();
    await page.waitForSelector('#sted .smag .smag-radar');
    check(label + ' title', (await view(page).locator('h2').textContent()) === 'Din smagsprofil');
    check(label + ' address', (await page.evaluate(() => location.hash)) === '#smagsprofil');
    check(
      label + ' back button says Udforsk',
      (await view(page).locator('.tilbage').textContent()).includes('Udforsk'),
    );
    check(
      label + ' radar says what it shows',
      /akserne bolle, smør, ost, pris og eventyrlyst/.test(
        (await page.locator('.smag-radar').getAttribute('aria-label')) ?? '',
      ),
    );
    check(label + ' empty: two shapes', (await page.locator('.smag-form').count()) === 2);
    check(
      label + ' empty: legend BMO and Folket',
      (await page.locator('.smag-forklaring').textContent()) === 'BMOFolket',
    );
    check(
      label + ' empty: both buttons',
      (await page.locator('.smag .tak-knapper .ig').allTextContents()).join('|') ===
        'Tag quizzen|Bedøm en bolle',
    );
    check(
      label + ' empty: no verdicts and no picks',
      (await page.locator('.smag-dom, .smag-forslag').count()) === 0,
    );
    check(
      label + ' privacy line',
      (await view(page).textContent()).includes('Intet af den bliver sendt nogen steder'),
    );
    check(label + ' five axes', (await page.locator('.smag-akse').count()) === 5);
    check(
      label + ' table view has five rows',
      (await page.locator('.smag-tabel tr').count()) === 6,
    );
    await page.locator('.smag-akse').nth(2).click();
    check(
      label + ' tooltip names the axis',
      (await page.locator('.smag-tip').textContent()).startsWith('Ost: BMO '),
    );
    await shot(page, `empty-${tag}`);
    await page.locator('.smag .tak-knapper .ig').first().click();
    await page.waitForFunction(() => location.hash === '#find-din-bolle');
    check(label + ' Tag quizzen opens the quiz', true);
    await page.goto(`${BASE}/kort/#smagsprofil`);
    await page.reload();
    await page.waitForSelector('html.klar');
    await page.waitForSelector('#sted .smag');
    await page.locator('.smag .tak-knapper .ig').nth(1).click();
    await page.waitForSelector('#sted .liste');
    check(label + ' Bedøm en bolle opens the list', true);
    check(
      label + ' empty: no violations or errors',
      page.problems.length === 0,
      page.problems.join(' || '),
    );
    await page.context().close();

    page = await newPage(browser, options, {
      seed: { 'bmo-bedom': ratedSeed, 'bmo-bolletype': quizSeed },
      crowd,
      stubShare: mobile,
    });
    await openMap(page, '#smagsprofil');
    await page.waitForSelector('#sted .smag .smag-dom');
    check(
      label + ' deep link opens the panel',
      (await view(page).locator('h2').textContent()) === 'Din smagsprofil',
    );
    check(label + ' three shapes', (await page.locator('.smag-form').count()) === 3);
    check(
      label + ' estimate note under the radar and in the table',
      (await page.locator('.smag-skoen').textContent()) ===
        'Folkets form er et skøn ud fra folkets score.' &&
        (await page.locator('.smag-tabel .fint').count()) === 1,
    );
    check(
      label + ' legend',
      (await page.locator('.smag-forklaring').textContent()) === 'DigBMOFolket',
    );
    const lines = await page.locator('.smag-dom li').allTextContents();
    check(label + ' three verdict lines', lines.length === 3, lines.join('|'));
    check(label + ' type line', lines.includes('Din bolletype: Ostehovedet'), lines.join('|'));
    check(
      label + ' no em dash or dot divider',
      lines.every(l => !l.includes('—') && !l.includes(' · ')),
    );
    const picks = page.locator('.smag-forslag a.rad');
    check(label + ' three recommendations as links', (await picks.count()) === 3);
    const hrefs = await picks.evaluateAll(links => links.map(l => l.getAttribute('href')));
    check(
      label + ' recommendations are place links, none rated',
      hrefs.every(h => /^#[a-z0-9-]+$/.test(h)) && hrefs.every(h => !(h.slice(1) in ratedSeed)),
      hrefs.join(),
    );
    check(
      label + ' show on map button',
      (await page.locator('.smag-forslag .ig').textContent()) === 'Vis på kortet',
    );
    await page.locator('.smag-forslag .ig').click();
    await page.waitForTimeout(1200);
    check(
      label + ' panel stays on the profile after framing',
      (await page.evaluate(() => location.hash)) === '#smagsprofil',
    );
    check(
      label + ' share button present',
      (await page.locator('.smag > .ig').textContent()) === 'Del din profil',
    );
    await shot(page, tag);
    await page.locator('.smag > .ig').click();
    if (mobile) {
      await page.waitForFunction(() => window.__shared.length === 1);
      const shared = await page.evaluate(() => window.__shared[0].text);
      check(
        label + ' web share carries the verdicts',
        lines.every(l => shared.includes(l)) && shared.includes('#smagsprofil'),
        shared,
      );
    } else {
      await page.waitForFunction(
        () => document.querySelector('.smag > .ig')?.textContent === 'Kopieret',
      );
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      check(
        label + ' copy carries the verdicts',
        lines.every(l => copied.includes(l)) && copied.includes('#smagsprofil'),
        copied,
      );
    }
    await picks.first().click();
    await page.waitForFunction(h => location.hash === h, hrefs[0]);
    check(
      label + ' recommendation opens the place card',
      (await page.evaluate(() => location.hash)) === hrefs[0],
    );
    await page.waitForSelector('#sted .smag', { state: 'detached', timeout: 5000 });
    check(
      label + ' place card has a back button to Smagsprofilen',
      (await page.locator('#sted .tilbage').first().textContent()).includes('Smagsprofilen'),
    );
    await page.locator('#sted .tilbage').first().click();
    await page.waitForSelector('#sted .smag .smag-dom');
    check(
      label + ' back button returns to the profile',
      (await page.locator('#sted .smag').count()) === 1,
    );
    check(
      label + ' profile: no violations or errors',
      page.problems.length === 0,
      page.problems.join(' || '),
    );
    await page.context().close();

    page = await newPage(browser, options, { seed: { 'bmo-bedom': ratedSeed } });
    await openMap(page, '#smagsprofil');
    await page.waitForSelector('#sted .smag .smag-dom');
    check(
      label + ' no crowd: no estimate note',
      (await page.locator('.smag-skoen, .smag-tabel .fint').count()) === 0,
    );
    check(label + ' no crowd: two shapes', (await page.locator('.smag-form').count()) === 2);
    check(
      label + ' no crowd: reason given',
      (await view(page).textContent()).includes(
        'Folkets form kommer, når et sted har fået fem bedømmelser',
      ),
    );
    check(
      label + ' no crowd: three verdict lines',
      (await page.locator('.smag-dom li').count()) === 3,
    );
    await page.keyboard.press('Escape');
    await page.waitForSelector('#sted .mere-menu');
    check(label + ' Escape returns to Udforsk', true);
    check(
      label + ' Escape does not drop focus on the page',
      await page.evaluate(() => document.activeElement !== document.body),
    );
    check(
      label + ' no crowd: no violations or errors',
      page.problems.length === 0,
      page.problems.join(' || '),
    );
    await page.context().close();

    page = await newPage(
      browser,
      { ...options, reducedMotion: 'reduce' },
      { seed: { 'bmo-bolletype': quizSeed }, crowd },
    );
    await openMap(page, '#smagsprofil');
    await page.waitForSelector('#sted .smag .smag-dom');
    check(label + ' quiz only: three shapes', (await page.locator('.smag-form').count()) === 3);
    check(
      label + ' reduced motion: shapes do not animate',
      (await page.evaluate(
        () => document.querySelector('.smag-radar').getAnimations({ subtree: true }).length,
      )) === 0,
    );
    check(
      label + ' reduced motion: no violations or errors',
      page.problems.length === 0,
      page.problems.join(' || '),
    );
    await page.context().close();

    if (mobile) {
      page = await newPage(browser, options, {
        seed: { 'bmo-bedom': ratedSeed, 'bmo-bolletype': quizSeed },
        crowd,
      });
      await page.setViewportSize({ width: 320, height: 640 });
      await openMap(page, '#smagsprofil');
      await page.waitForSelector('#sted .smag .smag-dom');
      await page.waitForTimeout(900);
      const fit = await page.evaluate(() => {
        const box = document.querySelector('.smag').getBoundingClientRect(),
          radar = document.querySelector('.smag-radar').getBoundingClientRect();
        const content = document.querySelector('#sted .indhold').getBoundingClientRect();
        return {
          share: radar.width / box.width,
          labelsInside: [...document.querySelectorAll('.smag-etiket')].every(label => {
            const r = label.getBoundingClientRect();
            return r.left >= content.left && r.right <= content.right;
          }),
          overflow:
            document.querySelector('#sted .indhold').scrollWidth -
            document.querySelector('#sted .indhold').clientWidth,
        };
      });
      check(label + ' 320 radar fills the panel width', fit.share >= 0.9, JSON.stringify(fit));
      check(label + ' 320 axis labels inside the panel', fit.labelsInside, JSON.stringify(fit));
      check(label + ' 320 no horizontal overflow', fit.overflow <= 1, JSON.stringify(fit));
      await shot(page, '320');
      check(
        label + ' 320 no violations or errors',
        page.problems.length === 0,
        page.problems.join(' || '),
      );
      await page.context().close();
    }
    await browser.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
