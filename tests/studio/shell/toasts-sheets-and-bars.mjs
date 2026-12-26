import { isDeepStrictEqual } from 'node:util';
import { check, current, finish, open, screenIs, shared, step } from './common.mjs';

export async function toastsAndShortcuts() {
  await step(`${shared.label}: toast and undo`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
      setup: (context, page) => page.clock.install(),
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(async () => {
      const shell = await import('/assets/js/core/shell.js');
      window.undone = 0;
      shell.notify('Sted slettet', {
        undo: () => {
          window.undone += 1;
        },
      });
    });
    const toast = page.locator('#toast');
    check(`${shared.label}: toast text`, (await toast.innerText()).includes('Sted slettet'));
    check(
      `${shared.label}: countdown starts at 10`,
      (await toast.locator('.ned').innerText()) === '10',
    );
    await toast.evaluate(node => Promise.all(node.getAnimations().map(run => run.finished)));
    const box = await toast.boundingBox();
    const barTop = await page.evaluate(() => {
      const bar = document.querySelector('.faner');
      return bar && getComputedStyle(bar).display !== 'none'
        ? bar.getBoundingClientRect().top
        : innerHeight;
    });
    if (shared.wideView)
      check(
        `${shared.label}: toast at the bottom right on computers`,
        box.x + box.width > shared.viewport.width - 40 &&
          box.width < 500 &&
          box.y > shared.viewport.height / 2,
        JSON.stringify(box),
      );
    else
      check(
        `${shared.label}: toast at the bottom at full width on phones, clear of the tab bar`,
        box.width > shared.viewport.width - 30 &&
          box.y > shared.viewport.height / 2 &&
          box.y + box.height <= barTop + 1,
        JSON.stringify(box),
      );
    await page.evaluate(() => {
      const button = document.querySelector('#toast .btn');
      button.click();
      button.click();
    });
    await page.waitForFunction(() =>
      document.querySelector('#toast')?.textContent.includes('Fortrudt'),
    );
    check(`${shared.label}: undo ran once`, (await page.evaluate(() => window.undone)) === 1);
    await page.clock.fastForward(5000);
    check(`${shared.label}: plain toast leaves by itself`, (await toast.innerText()) === '');
    await page.evaluate(async () => {
      const shell = await import('/assets/js/core/shell.js');
      shell.notify('En ting', {
        undo: () => {
          window.undone += 1;
        },
      });
    });
    await page.clock.fastForward(11000);
    check(
      `${shared.label}: undo bar leaves after ten seconds without a call`,
      (await toast.innerText()) === '' && (await page.evaluate(() => window.undone)) === 1,
    );
    await finish(`${shared.label} toast`, handle);
  });

  await step(`${shared.label}: shortcuts`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(() => {
      const field = document.createElement('input');
      field.id = 'proeve';
      document.body.append(field);
      field.focus();
    });
    await page.keyboard.press('n');
    await page.keyboard.press('/');
    check(
      `${shared.label}: N and / are typing inside a field`,
      !(await current(page)).hash.startsWith('#ny') && (await page.inputValue('#proeve')) === 'n/',
    );
    await page.evaluate(() => document.querySelector('#proeve').blur());
    await page.keyboard.press('/');
    await screenIs(page, 'steder');
    check(
      `${shared.label}: / goes to Steder when no search is there`,
      (await current(page)).hash === '#steder',
    );
    await page.evaluate(() => {
      const holder = document.createElement('div');
      holder.className = 'soeg';
      const field = document.createElement('input');
      field.id = 'soeg-proeve';
      holder.append(field);
      document.querySelector('#indhold > [data-skaerm]').append(holder);
      field.blur();
      document.body.focus();
    });
    await page.keyboard.press('/');
    check(
      `${shared.label}: / focuses the search field`,
      await page.evaluate(() =>
        document.activeElement.matches('.soeg input, input[type="search"]'),
      ),
    );
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('N');
    await page.waitForFunction(() => location.hash.startsWith('#ny'));
    check(`${shared.label}: N starts a new review`, (await current(page)).hash.startsWith('#ny'));
    await page.evaluate(() => {
      document.querySelector('#ny-knap').click();
    });
    check(
      `${shared.label}: the column button works too`,
      (await current(page)).hash.startsWith('#ny'),
    );
    await finish(`${shared.label} shortcuts`, handle);
  });
}

export async function sheetsAndBars() {
  await step(`${shared.label}: sheets opened with the mouse`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(async () => {
      const { confirmSheet } = await import('/assets/js/core/shell.js');
      const { openStepUpSheet } = await import('/assets/js/keys/step-up-sheet.js');
      const question = { title: 'Slet?', text: 'Den kan hentes igen.', label: 'Slet' };
      const add = (id, run) => {
        const button = document.createElement('button');
        button.id = id;
        button.textContent = id;
        button.addEventListener('click', run);
        document.querySelector('#indhold > [data-skaerm]').prepend(button);
      };
      add('proev-slet', () => confirmSheet({ ...question, run: async () => {} }));
      add('proev-face', () => openStepUpSheet(async () => true));
    });
    for (const id of ['proev-slet', 'proev-face']) {
      await page.locator(`#${id}`).click();
      await page.waitForSelector('.ark[role="dialog"]');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.ark[role="dialog"]'));
      const ring = await page.evaluate(() => document.querySelector(':focus-visible')?.id ?? null);
      check(`${shared.label}: ${id}, Escape leaves no ring behind`, ring === null, ring);
    }
    await finish(`${shared.label} sheets with the mouse`, handle);
  });

  await step(`${shared.label}: confirm sheet`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(() => {
      const opener = document.createElement('button');
      opener.id = 'opener';
      opener.textContent = 'Slet';
      document.querySelector('#indhold > [data-skaerm]').append(opener);
      opener.focus();
      import('/assets/js/core/shell.js').then(shell => {
        window.sheet = shell
          .confirmSheet({
            title: 'Slet Rondo?',
            text: 'Den ligger 30 dage i Papirkurv.',
            label: 'Slet',
            run: async () => {},
          })
          .then(value => {
            window.sheetResult = value;
          });
      });
    });
    await page.waitForSelector('.ark[role="dialog"]');
    check(
      `${shared.label}: sheet is a labelled modal dialog`,
      await page.evaluate(() => {
        const sheet = document.querySelector('.ark');
        return (
          sheet.getAttribute('aria-modal') === 'true' &&
          document.getElementById(sheet.getAttribute('aria-labelledby')).textContent ===
            'Slet Rondo?'
        );
      }),
    );
    check(
      `${shared.label}: focus is inside the sheet`,
      await page.evaluate(() => document.querySelector('.ark').contains(document.activeElement)),
    );
    check(
      `${shared.label}: the page behind is inert`,
      await page.evaluate(() => document.getElementById('indhold').inert === true),
    );
    let stayed = true;
    for (let index = 0; index < 6; index += 1) {
      await page.keyboard.press(index % 2 ? 'Shift+Tab' : 'Tab');
      stayed =
        stayed &&
        (await page.evaluate(() =>
          document.querySelector('.ark').contains(document.activeElement),
        ));
    }
    check(`${shared.label}: Tab stays inside the sheet`, stayed);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.sheetResult !== undefined);
    check(
      `${shared.label}: Escape closes and answers no`,
      (await page.evaluate(() => window.sheetResult)) === false &&
        (await page.locator('.ark').count()) === 0,
    );
    check(
      `${shared.label}: focus returns to the opener`,
      await page.evaluate(() => document.activeElement.id === 'opener'),
    );
    check(
      `${shared.label}: the page is live again`,
      await page.evaluate(() => document.getElementById('indhold').inert === false),
    );
    await page.evaluate(() => {
      window.sheetResult = undefined;
      import('/assets/js/core/shell.js').then(shell => {
        shell
          .confirmSheet({ title: 'Slet?', text: 'Igen', label: 'Slet', run: async () => {} })
          .then(value => {
            window.sheetResult = value;
          });
      });
    });
    await page.waitForSelector('.ark');
    await page.locator('.ark .btn.fare').click();
    await page.waitForFunction(() => window.sheetResult !== undefined);
    check(
      `${shared.label}: the action button answers yes`,
      (await page.evaluate(() => window.sheetResult)) === true,
    );
    await page.evaluate(() => {
      window.sheetResult = undefined;
      window.attempts = 0;
      import('/assets/js/core/shell.js').then(shell => {
        shell
          .confirmSheet({
            title: 'Slet?',
            text: 'Igen',
            label: 'Slet',
            run: async () => {
              window.attempts += 1;
              if (window.attempts === 1) throw new Error('nej');
            },
          })
          .then(value => {
            window.sheetResult = value;
          });
      });
    });
    await page.waitForSelector('.ark');
    await page.locator('.ark .btn.fare').click();
    await page.waitForSelector('.ark [role="alert"]:not([hidden])');
    check(
      `${shared.label}: a failing action keeps the sheet open with a message`,
      (await page.locator('.ark').count()) === 1,
    );
    await page.locator('.ark .btn.fare').click();
    await page.waitForFunction(() => window.sheetResult !== undefined);
    check(
      `${shared.label}: a second try can succeed`,
      (await page.evaluate(() => window.sheetResult)) === true,
    );
    await page.evaluate(() => {
      window.sheetResult = undefined;
      import('/assets/js/core/shell.js').then(shell => {
        shell
          .confirmSheet({ title: 'Slet?', text: 'Igen', label: 'Slet', run: async () => {} })
          .then(value => {
            window.sheetResult = value;
          });
      });
    });
    await page.waitForSelector('.ark');
    await page.keyboard.press('n');
    check(
      `${shared.label}: N does nothing while a sheet is open`,
      !(await current(page)).hash.startsWith('#ny'),
    );
    await page.keyboard.press('Escape');
    await finish(`${shared.label} sheet`, handle);
  });

  await step(`${shared.label}: a sheet on a sheet`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(async () => {
      const { confirmSheet } = await import('/assets/js/core/shell.js');
      const { openStepUpSheet } = await import('/assets/js/keys/step-up-sheet.js');
      const run = async () => {
        if (!(await openStepUpSheet(async () => true))) throw new Error('trin');
      };
      confirmSheet({ title: 'Slet?', text: 'Det kræver Face ID.', label: 'Slet', run });
    });
    await page.locator('.ark .btn.fare').click();
    await page.waitForSelector('.trin-ark');
    const now = () =>
      page.evaluate(() => ({
        sheets: document.querySelectorAll('.ark[role="dialog"]').length,
        app: document.getElementById('app').inert,
        page: document.getElementById('indhold').inert,
      }));
    check(
      `${shared.label}: Face ID lies on top of the question`,
      isDeepStrictEqual(await now(), { sheets: 2, app: true, page: true }),
      await now(),
    );
    await page.keyboard.press('Escape');
    check(
      `${shared.label}: Escape closes the one on top`,
      isDeepStrictEqual(await now(), { sheets: 1, app: false, page: true }),
      await now(),
    );
    await page.keyboard.press('Escape');
    check(
      `${shared.label}: Escape again closes the question`,
      isDeepStrictEqual(await now(), { sheets: 0, app: false, page: false }),
      await now(),
    );
    await finish(`${shared.label} sheet on a sheet`, handle);
  });

  await step(`${shared.label}: the keys behind a sheet`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    const sheets = {
      '.udgiv-ark': async () => {
        const { confirmPublish } = await import('/assets/js/publish/publish-sheet.js');
        confirmPublish({ changes: [], count: 3 });
      },
      '.trin-ark': async () => {
        const { openStepUpSheet } = await import('/assets/js/keys/step-up-sheet.js');
        openStepUpSheet(async () => true);
      },
    };
    for (const [sheet, show] of Object.entries(sheets)) {
      await page.evaluate(show);
      await page.waitForSelector(sheet);
      for (const key of ['n', '/']) {
        const before = (await current(page)).hash;
        await page.keyboard.press(key);
        await page.waitForTimeout(200);
        const after = (await current(page)).hash;
        check(
          `${shared.label}: ${key} leaves the page alone behind ${sheet}`,
          after === before && (await page.locator(sheet).count()) === 1,
          after,
        );
      }
      await page.keyboard.press('Escape');
      await page.waitForFunction(selector => !document.querySelector(selector), sheet);
    }
    await page.keyboard.press('n');
    await page.waitForFunction(() => location.hash.startsWith('#ny'));
    check(
      `${shared.label}: N works again when the sheets are gone`,
      (await current(page)).hash.startsWith('#ny'),
    );
    await finish(`${shared.label} keys behind a sheet`, handle);
  });

  await step(`${shared.label}: action bar`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(async () => {
      const shell = await import('/assets/js/core/shell.js');
      const button = document.createElement('button');
      button.className = 'btn fuld';
      button.textContent = 'Videre';
      shell.setActionBar(button);
    });
    check(
      `${shared.label}: action bar shown`,
      (await page.locator('#handling').isVisible()) &&
        (await page.locator('#handling .btn').count()) === 1,
    );
    if (!shared.wideView)
      check(
        `${shared.label}: tab bar gives way on phones`,
        !(await page.locator('.faner').isVisible()),
      );
    await page.evaluate(() => {
      location.hash = '#mere';
    });
    await screenIs(page, 'mere');
    check(
      `${shared.label}: action bar cleared by a screen change`,
      !(await page.locator('#handling').isVisible()) &&
        (await page.locator('#handling').evaluate(node => node.childElementCount)) === 0,
    );
    if (!shared.wideView)
      check(`${shared.label}: tab bar back`, await page.locator('.faner').isVisible());
    await finish(`${shared.label} action bar`, handle);
  });
}
