import { comesTrue } from '../../support/comes-true.mjs';
import { HOME, ME, NOW, check, finish, open, screenIs, shared, step } from './common.mjs';

async function hjemShowsTheTeam() {
  shared.handle = await open(shared.browser, shared.server, {
    viewport: shared.viewport,
    table: shared.table,
  });
  ({ page: shared.page } = shared.handle);
  await screenIs(shared.page, 'hjem');
  await shared.page.waitForSelector('[data-skaerm="hjem"] .tal');
  check(
    `${shared.label}: data-vis is app`,
    (await shared.page.evaluate(() => document.body.dataset.vis)) === 'app',
  );
  check(
    `${shared.label}: app shown, login hidden`,
    (await shared.page.locator('#app').isVisible()) &&
      !(await shared.page.locator('#login').isVisible()),
  );
  check(
    `${shared.label}: greeting`,
    (await shared.page.locator('[data-skaerm="hjem"] h1').innerText()) === 'Hej Test A',
  );
  const text = await shared.page.locator('[data-skaerm="hjem"]').innerText();
  for (const part of [
    '121',
    'anmeldelser',
    '119',
    'steder',
    '4,4',
    'Kommuna Coffee x Arturel',
    '22. okt.',
    '3,9',
    'Ændringer venter',
    'Udgiv nu',
    'Logbog',
    'Test A loggede ind med Face ID',
    'Test B oprettede Rondo',
    'Test A gav Test B adgang',
    'Test A lavede holdets nøgle',
    'Backup forseglet',
    'Backupnøglen blev gemt',
    'Test Bs iPad gav en nøgle tilbage, som ikke var holdets',
    'Test A fik en ny enhedsnøgle, fingeraftryk 0123 4567 89ab cdef',
    'For mange afvisninger for Test B i denne time, resten skrives ikke',
    'Mere end 60 forsøg i timen blev afvist. Flere skrives ikke ned i denne time.',
    'Telefonen er låst',
  ]) {
    check(`${shared.label}: Hjem shows "${part}"`, text.includes(part));
  }
  const logText = await shared.page.locator('[data-skaerm="hjem"] .log').innerText();
  check(
    `${shared.label}: the Logbog shows no raw data`,
    !/[{}"]|undefined|null|\[object/.test(logText),
    logText,
  );
  check(`${shared.label}: no vote block`, !text.includes('Folkets næste bolle'));
  check(
    `${shared.label}: member chip`,
    (await shared.page.locator('#medlem-chip').textContent()).includes('Test A'),
  );
  check(
    `${shared.label}: status line without checks`,
    (await shared.page.locator('#side-status').textContent()).includes('Se sikkerheden'),
  );
  check(
    `${shared.label}: no green check in the status line before a check has run`,
    (await shared.page.locator('#side-status .ok').count()) === 0,
  );
  check(
    `${shared.label}: state.pending set`,
    await shared.page.evaluate(
      async () => (await import('/assets/js/core/state.js')).state.pending === 2,
    ),
  );
  await shared.page.evaluate(async () =>
    (await import('/assets/js/core/state.js')).update({ checks: { ok: 6, total: 8 } }),
  );
  check(
    `${shared.label}: status line follows checks`,
    (await shared.page.locator('#side-status').textContent()).includes('6 af 8 tjek er grønne') &&
      (await shared.page.locator('#side-status .ok').count()) === 1,
  );
}

async function hjemHoldsItsLayout() {
  const rhythm = await shared.page.evaluate(() => {
    const card = [...document.querySelectorAll('[data-skaerm="hjem"] .kort')].find(node =>
      node.textContent.includes('Ændringer venter'),
    );
    const text = card.querySelector(':scope > p').getBoundingClientRect();
    const button = card.querySelector(':scope > .btn').getBoundingClientRect();
    const locked = [...document.querySelectorAll('[data-skaerm="hjem"] .kort')].find(node =>
      node.textContent.includes('Telefonen er låst'),
    );
    const lockButton = locked.querySelector(':scope > .btn');
    const lockRect = lockButton.getClientRects().length ? lockButton.getBoundingClientRect() : null;
    const lockText = locked.querySelector(':scope > p').getBoundingClientRect();
    return {
      gap: button.top - text.bottom,
      lockGap: lockRect ? lockRect.top - lockText.bottom : null,
      publishWidth: Math.round(button.width),
      lockWidth: lockRect ? Math.round(lockRect.width) : null,
      wrap: getComputedStyle(card.querySelector(':scope > p')).textWrapStyle,
    };
  });
  check(
    `${shared.label}: button sits 12 px or more under the text`,
    rhythm.gap >= 11.5,
    String(rhythm.gap),
  );
  check(
    `${shared.label}: Lås op has the same width as Udgiv nu`,
    rhythm.lockWidth === null || rhythm.lockWidth === rhythm.publishWidth,
    JSON.stringify(rhythm),
  );
  check(
    `${shared.label}: Lås op sits 12 px or more under its text`,
    rhythm.lockGap === null || rhythm.lockGap >= 11.5,
    String(rhythm.lockGap),
  );
  check(
    `${shared.label}: card text avoids a lone last word`,
    rhythm.wrap === 'pretty',
    rhythm.wrap,
  );
  shared.stepUpExported = await shared.page.evaluate(
    async () => typeof (await import('/assets/js/keys/step-up.js')).stepUp === 'function',
  );
  check(
    `${shared.label}: Lås op button follows the stepUp export`,
    (await shared.page.locator('[data-skaerm="hjem"] button:has-text("Lås op")').isVisible()) ===
      shared.stepUpExported,
  );
  const stack = () =>
    shared.page.evaluate(() => {
      const nodes = [...document.querySelectorAll('[data-skaerm="hjem"] .stak > .kort')];
      const shown = nodes.filter(node => !node.hidden);
      const pending = nodes.find(node => node.textContent.includes('Ændringer venter'));
      const button = pending.querySelector(':scope > .btn');
      return {
        first: shown[0].querySelector('h2')?.textContent,
        dom: nodes.map(node => node.querySelector('h2')?.textContent ?? ''),
        buttonClass: button.className,
        head: pending.querySelector('.kort-hoved').textContent,
        tags: pending.querySelectorAll('.tag').length,
      };
    });
  const lockedStack = await stack();
  check(
    `${shared.label}: locked, the locked card comes first`,
    lockedStack.first === 'Telefonen er låst' &&
      lockedStack.dom.indexOf('Telefonen er låst') < lockedStack.dom.indexOf('Ændringer venter'),
    JSON.stringify(lockedStack.dom),
  );
  check(
    `${shared.label}: locked, Udgiv nu is the quiet button`,
    lockedStack.buttonClass.includes('papir') && !lockedStack.buttonClass.includes('ost'),
    lockedStack.buttonClass,
  );
  check(
    `${shared.label}: the pending card has no count badge`,
    lockedStack.tags === 0 && lockedStack.head === 'Ændringer venter',
    JSON.stringify([lockedStack.tags, lockedStack.head]),
  );
  await shared.page.evaluate(async () =>
    (await import('/assets/js/core/state.js')).update({ locked: false }),
  );
  check(
    `${shared.label}: locked card leaves when unlocked`,
    !(await shared.page.locator('[data-skaerm="hjem"]').innerText()).includes('Telefonen er låst'),
  );
  const openStack = await stack();
  check(
    `${shared.label}: unlocked, Ændringer venter comes first with the main button`,
    openStack.first === 'Ændringer venter' &&
      openStack.buttonClass.includes('ost') &&
      !openStack.buttonClass.includes('papir'),
    JSON.stringify(openStack),
  );
  await shared.page.evaluate(async () =>
    (await import('/assets/js/core/state.js')).update({ locked: true }),
  );
  check(
    `${shared.label}: locked card returns when locked again`,
    (await shared.page.locator('[data-skaerm="hjem"]').innerText()).includes('Telefonen er låst'),
  );
  check(
    `${shared.label}: locked again, the locked card is first`,
    (await stack()).first === 'Telefonen er låst',
  );
}

async function theLockedCardFollows() {
  const reasons = [
    ['laast', null, 'Lås op med Face ID først.', true],
    ['venter', null, 'Bed et andet medlem om at give den adgang på Hjem.', true],
    ['motor', null, 'Denne browser kan ikke låse op endnu.', false],
    ['fejl', null, 'Det lykkedes ikke at låse op. Prøv igen.', true],
    ['falsk', null, 'er ikke holdets', true],
    ['aftryk', null, 'passer ikke med dem, denne enhed kender', false],
    ['uden-prf', null, 'kræver en telefon med Face ID', false],
    ['laast', { id: 'p1', prf: false }, 'Lås op med Face ID først.', true],
  ];
  for (const [reason, passkey, text, button] of reasons) {
    await shared.page.evaluate(
      async ([lockReason, key]) => {
        const { update, state } = await import('/assets/js/core/state.js');
        update({ locked: true, lockReason, passkey: key ?? { id: 'p1' } });
        return state.locked;
      },
      [reason, passkey],
    );
    const card = await shared.page.evaluate(() => {
      const node = [...document.querySelectorAll('[data-skaerm="hjem"] .kort')].find(item =>
        item.textContent.includes('Telefonen er låst'),
      );
      const action = node.querySelector(':scope > .btn');
      return {
        text: node.querySelector(':scope > p').textContent,
        shown: (action?.getClientRects().length ?? 0) > 0,
      };
    });
    check(
      `${shared.label}: locked card for ${reason}${passkey ? ' with the PRF flag off' : ''} says its reason`,
      card.text.includes(text),
      card.text,
    );
    check(
      `${shared.label}: locked card for ${reason}${passkey ? ' with the PRF flag off' : ''} ${button ? 'offers' : 'hides'} Lås op`,
      card.shown === (button && shared.stepUpExported),
      JSON.stringify(card),
    );
  }
  await shared.page.evaluate(async () => {
    const { update } = await import('/assets/js/core/state.js');
    update({ lockReason: null, passkey: { id: 'p1' } });
  });
  await finish(`${shared.label} Hjem`, shared.handle);

  const empty = await open(shared.browser, shared.server, {
    viewport: shared.viewport,
    table: {
      mig: ME,
      hjem: {
        ...HOME,
        venter: 0,
        tal: { anmeldelser: 0, steder: 0, snit: null, seneste: null },
        log: [],
      },
    },
  });
  await empty.page.waitForSelector('[data-skaerm="hjem"] .tal');
  const emptyText = await empty.page.locator('[data-skaerm="hjem"]').innerText();
  check(
    `${shared.label}: empty Hjem`,
    emptyText.includes('Alt er udgivet') &&
      emptyText.includes('Ingen endnu') &&
      !emptyText.includes('Udgiv nu'),
  );
  await finish(`${shared.label} empty Hjem`, empty);
}

/** Five rows are green, the seventh is red and the rest are grey. */
const checkState = index => {
  if ([0, 1, 2, 5].includes(index)) return true;
  return index === 6 ? false : null;
};

export async function signingIn() {
  shared.wideView = shared.viewport.width >= 900;
  shared.table = {
    mig: ME,
    hjem: HOME,
    kladder: { ok: true, kladder: [] },
    sikkerhed: { ok: false, fejl: 'server' },
  };

  await step(`${shared.label}: boot logged out`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: { mig: { ok: true, inde: false } },
    });
    const { page } = handle;
    await page.waitForSelector('body[data-klar]');
    check(
      `${shared.label}: logged out shows login`,
      (await page.locator('#login').isVisible()) && !(await page.locator('#app').isVisible()),
    );
    check(
      `${shared.label}: data-vis is login`,
      (await page.evaluate(() => document.body.dataset.vis)) === 'login',
    );
    await finish(`${shared.label} logged out`, handle);
  });

  await step(`${shared.label}: boot logged in and Hjem`, async () => {
    await hjemShowsTheTeam();
    await hjemHoldsItsLayout();
    await theLockedCardFollows();
  });
}

export async function theChecksLoad() {
  await step(`${shared.label}: the checks load once the member is signed in`, async () => {
    let calls = 0;
    const answer = route => {
      calls += 1;
      const tjek = [
        'forbindelse',
        'login',
        'data',
        'e2e',
        'udgivelser',
        'logbog',
        'backup',
        'statistik',
      ].map((id, index) => ({
        id,
        ok: checkState(index),
        stat: 'Tjekket',
      }));
      route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({ ok: true, tjek, tid: NOW }),
      });
    };
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: {
        mig: ME,
        hjem: HOME,
        sikkerhed: answer,
        noegler: { ok: true, min: null, hold_nr: 0, signatur: null, mangler: [] },
      },
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    check(
      `${shared.label}: the sidebar count is right on the first screen`,
      await comesTrue(
        page.waitForFunction(
          () => /4 af 8 tjek er grønne/.test(document.getElementById('side-status').textContent),
          null,
          { timeout: 6000 },
        ),
      ),
    );
    const lock = await page.evaluate(() => ({
      label: document
        .querySelector('[data-skaerm="hjem"] a.rund[href="#sikkerhed"]')
        .getAttribute('aria-label'),
      dot: document.querySelectorAll('[data-skaerm="hjem"] .rund .prik.advarsel').length,
    }));
    check(
      `${shared.label}: Hjem's lock link carries the count and a warning dot`,
      lock.label === 'Sikkerhed: 4 af 8 tjek er grønne' && lock.dot === 1,
      JSON.stringify(lock),
    );
    check(`${shared.label}: the checks were asked for once`, calls === 1, calls);
    await finish(`${shared.label} checks after sign-in`, handle);
  });

  await step(`${shared.label}: a failing check load leaves the first screen alone`, async () => {
    let calls = 0;
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      allowHttp: true,
      table: {
        mig: ME,
        hjem: HOME,
        sikkerhed: route => {
          calls += 1;
          route.fulfill({
            status: 500,
            contentType: 'application/json; charset=utf-8',
            body: '{"ok":false,"fejl":"server"}',
          });
        },
      },
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForSelector('[data-skaerm="hjem"] .tal');
    for (let attempt = 0; attempt < 50 && calls === 0; attempt += 1) await page.waitForTimeout(100);
    await page.waitForTimeout(300);
    check(
      `${shared.label}: the failed load still shows Hjem and a plain status line`,
      calls === 1 &&
        (await page.locator('#side-status').textContent()).includes('Se sikkerheden') &&
        (await page.locator('[data-skaerm="hjem"] .tal').count()) === 1,
      calls,
    );
    check(
      `${shared.label}: no page error from the failed load`,
      handle.issues.every(issue => !issue.startsWith('pageerror')),
      handle.issues.join(' | '),
    );
    await handle.context.close();
  });
}
