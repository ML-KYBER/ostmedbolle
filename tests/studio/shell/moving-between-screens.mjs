import { comesTrue } from '../../support/comes-true.mjs';
import { check, current, finish, open, screenIs, shared, step } from './common.mjs';

export async function movingBetweenScreens() {
  await step(`${shared.label}: ten changes, one navigation`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(() => {
      window.marker = 'same page';
    });
    const route = [
      'steder',
      'mere',
      'papirkurv',
      'sikkerhed',
      'eksport',
      'hjem',
      'steder',
      'mere',
      'sikkerhed',
      'hjem',
    ];
    const wrong = [];
    for (const hash of route) {
      await page.evaluate(next => {
        location.hash = next;
      }, hash);
      await screenIs(page, hash);
      const now = await current(page);
      if (now.screens.length !== 1 || now.hash !== `#${hash}`)
        wrong.push(`${hash}: ${JSON.stringify(now)}`);
    }
    check(
      `${shared.label}: every change shows exactly its screen`,
      wrong.length === 0,
      wrong.join(' | '),
    );
    const entries = await page.evaluate(() => performance.getEntriesByType('navigation').length);
    check(`${shared.label}: one navigation entry`, entries === 1, String(entries));
    check(
      `${shared.label}: page never reloaded`,
      (await page.evaluate(() => window.marker)) === 'same page',
    );
    await finish(`${shared.label} ten changes`, handle);
  });

  await step(`${shared.label}: back, forward, deep link, unknown hash`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(() => {
      location.hash = '#steder';
    });
    await screenIs(page, 'steder');
    await page.evaluate(() => {
      location.hash = '#mere';
    });
    await screenIs(page, 'mere');
    await page.goBack();
    await screenIs(page, 'steder');
    check(`${shared.label}: back`, (await current(page)).hash === '#steder');
    await page.goForward();
    await screenIs(page, 'mere');
    check(`${shared.label}: forward`, (await current(page)).hash === '#mere');
    await page.waitForSelector('[data-skaerm="mere"] h1');
    await handle.idle();
    await page.reload();
    await screenIs(page, 'mere');
    check(
      `${shared.label}: reload lands on the same screen`,
      (await current(page)).hash === '#mere',
    );
    await finish(`${shared.label} history`, handle);

    const deep = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
      hash: '#sikkerhed',
    });
    await screenIs(deep.page, 'sikkerhed');
    check(`${shared.label}: deep link`, (await current(deep.page)).hash === '#sikkerhed');
    await finish(`${shared.label} deep link`, deep);

    for (const bad of ['#findes-ikke', '#sted', '#ny/abc/9', '#constructor', '#hjem/extra']) {
      const unknown = await open(shared.browser, shared.server, {
        viewport: shared.viewport,
        table: shared.table,
        hash: bad,
      });
      await screenIs(unknown.page, 'hjem');
      const now = await current(unknown.page);
      check(
        `${shared.label}: unknown hash ${bad} lands on Hjem`,
        now.hash === '#hjem' && now.screens.length === 1,
        JSON.stringify(now),
      );
      await finish(`${shared.label} unknown ${bad}`, unknown);
    }

    const ids = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
      hash: '#ny/abcdef0123456789abcdef0123456789/3',
    });
    await screenIs(ids.page, 'ny-detaljer');
    check(
      `${shared.label}: draft route shows the step's own screen name and stays under #ny/`,
      (await current(ids.page)).hash.startsWith('#ny/'),
    );
    await finish(`${shared.label} draft route`, ids);
  });

  await step(`${shared.label}: sted beside steder at 1200 px and up`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
      hash: '#steder',
      allowHttp: true,
    });
    const { page } = handle;
    await screenIs(page, 'steder');
    await page.evaluate(() => {
      document.querySelector('[data-skaerm="steder"]').dataset.mark = 'kept';
      location.hash = '#sted/abc123';
    });
    await screenIs(page, 'sted');
    const now = await current(page);
    const both = shared.viewport.width >= 1200;
    check(
      `${shared.label}: ${both ? 'both screens' : 'only the place'} on #sted/<id>`,
      JSON.stringify(now.screens) === JSON.stringify(both ? ['steder', 'sted'] : ['sted']),
      JSON.stringify(now.screens),
    );
    if (both)
      check(
        `${shared.label}: the list was kept, not rebuilt`,
        (await page.locator('[data-skaerm="steder"]').getAttribute('data-mark')) === 'kept',
      );
    await page.evaluate(() => {
      location.hash = '#sted/def456';
    });
    await page.waitForFunction(() => location.hash === '#sted/def456');
    check(
      `${shared.label}: still one place screen`,
      (await page.locator('#indhold > [data-skaerm="sted"]').count()) === 1,
    );
    await finish(`${shared.label} sted`, handle);
  });
}

export async function focusAndTheme() {
  await step(`${shared.label}: focus and aria-current`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForFunction(() => document.activeElement?.tagName === 'H1');
    check(
      `${shared.label}: focus on the Hjem heading`,
      (await page.evaluate(() => document.activeElement.textContent)) === 'Hej Test A',
    );
    const expected = {
      hjem: ['hjem', 'hjem'],
      steder: ['steder', 'steder'],
      mere: ['mere', 'hjaelp'],
      statistik: ['statistik', 'statistik'],
      nyhedsbrev: ['mere', 'nyhedsbrev'],
      sikkerhed: ['mere', 'sikkerhed'],
      papirkurv: ['mere', 'papirkurv'],
      eksport: ['mere', 'eksport'],
      ny: ['ny', null],
    };
    for (const [hash, [tab, side]] of Object.entries(expected)) {
      await page.evaluate(next => {
        location.hash = `#${next}`;
      }, hash);
      await page.waitForFunction(
        next =>
          document.querySelector('.faner [aria-current]')?.dataset.til === next ||
          document.querySelectorAll('.faner [aria-current]').length === 0,
        tab,
      );
      await page.waitForTimeout(40);
      const seen = await page.evaluate(() => ({
        tabs: [...document.querySelectorAll('.faner [aria-current]')].map(node => node.dataset.til),
        side: [...document.querySelectorAll('.side [aria-current]')].map(node => node.dataset.til),
        fane: document.body.dataset.fane,
      }));
      check(
        `${shared.label}: #${hash} marks ${tab} in the tab bar and ${side} in the column`,
        JSON.stringify(seen.tabs) === JSON.stringify([tab]) &&
          JSON.stringify(seen.side) === JSON.stringify(side ? [side] : []) &&
          seen.fane === tab,
        JSON.stringify(seen),
      );
    }
    if (shared.wideView) {
      const reached = await page.evaluate(() =>
        [...document.querySelectorAll('.side-nav a')].map(link => link.textContent.trim()),
      );
      check(
        `${shared.label}: the sidebar lists the screens that exist and no Medlemmer`,
        JSON.stringify(reached) ===
          JSON.stringify([
            'Hjem',
            'Steder',
            'Statistik',
            'Nyhedsbrev',
            'Sikkerhed',
            'Papirkurv',
            'Eksport',
            'Hjælp',
          ]),
        JSON.stringify(reached),
      );
      for (const name of reached) {
        await page.locator('.side-nav a', { hasText: name }).click();
        await page.waitForTimeout(120);
        const marked = await page.evaluate(() => ({
          hash: location.hash,
          items: [...document.querySelectorAll('.side-nav [aria-current]')].map(node => ({
            name: node.textContent.trim(),
            to: node.getAttribute('href'),
          })),
        }));
        check(
          `${shared.label}: opening ${name} marks exactly one sidebar item, and it points at the open page`,
          marked.items.length === 1 && marked.items[0].to === marked.hash,
          JSON.stringify(marked),
        );
      }
    }
    await page.evaluate(() => {
      location.hash = '#steder';
    });
    check(
      `${shared.label}: Steder gets focus on its heading, or on the main area without one`,
      await comesTrue(
        page.waitForFunction(
          () => {
            const root = document.querySelector('#indhold > [data-skaerm="steder"]');
            const heading = root?.querySelector('h1, h2');
            return heading
              ? document.activeElement === heading
              : document.activeElement?.id === 'indhold';
          },
          null,
          { timeout: 3000 },
        ),
      ),
    );
    await finish(`${shared.label} focus`, handle);
  });

  await step(`${shared.label}: theme`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForSelector('[data-tema]', { state: 'attached' });
    await page.evaluate(() => document.querySelector('[data-tema]').click());
    check(
      `${shared.label}: dark after the switch`,
      await page.evaluate(() => document.documentElement.classList.contains('dark')),
    );
    check(
      `${shared.label}: saved as studio-tema`,
      (await page.evaluate(() => localStorage.getItem('studio-tema'))) === 'dark',
    );
    await handle.idle();
    await page.reload();
    await screenIs(page, 'hjem');
    check(
      `${shared.label}: dark survives a reload`,
      await page.evaluate(() => document.documentElement.classList.contains('dark')),
    );
    await page.waitForSelector('[data-tema]', { state: 'attached' });
    await page.evaluate(() => document.querySelector('[data-tema]').click());
    await handle.idle();
    await page.reload();
    await screenIs(page, 'hjem');
    check(
      `${shared.label}: light survives a reload`,
      !(await page.evaluate(() => document.documentElement.classList.contains('dark'))),
    );
    await finish(`${shared.label} theme`, handle);
  });
}
