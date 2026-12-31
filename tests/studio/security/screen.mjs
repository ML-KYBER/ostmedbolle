import { comesTrue } from '../../support/comes-true.mjs';
import { addAuthenticator } from '../../support/studio/member-page.mjs';
import {
  LABELS,
  check,
  importPlaces,
  pathLength,
  readSheet,
  sha,
  shared,
  startServer,
} from './common.mjs';

export async function uiShowsEightRows() {
  check('ui: import of 119 places', importPlaces(shared.site).code === 0);
  shared.stop = await startServer(shared.port, shared.site);
  shared.context = await shared.browser.newContext({ viewport: { width: 1280, height: 900 } });
  await shared.context.exposeBinding('__securityViolation', (source, value) =>
    shared.violations.push(value),
  );
  await shared.context.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', event =>
      window.__securityViolation(`${event.violatedDirective} ${event.blockedURI}`),
    ),
  );
  shared.page = await shared.context.newPage();
  shared.page.on('pageerror', error => shared.errors.push(error.message));
  shared.page.on(
    'response',
    response =>
      response.status() >= 400 && shared.errors.push(`http ${response.status()} ${response.url()}`),
  );
  await addAuthenticator(shared.page);
  const code = /#invit=([A-Za-z0-9_-]{43})/.exec(shared.site.admin(['inviter', 'Test A']).out)?.[1];
  await shared.page.goto(`${shared.base}/#invit=${code}`);
  await shared.page.waitForSelector('#invit:not([hidden])', { timeout: 15000 });
  const loginLabels = await shared.page.evaluate(() =>
    [...document.querySelectorAll('#login dl.lag dt')].map(item => item.textContent),
  );
  check(
    'ui: the login page lists the eight labels',
    JSON.stringify(loginLabels) === JSON.stringify(LABELS),
    JSON.stringify(loginLabels),
  );
  await shared.page.click('#invit-knap');
  await shared.page.waitForSelector('body[data-vis="app"]', { timeout: 30000 });
  await shared.page.waitForFunction(
    () => import('/assets/js/core/state.js').then(({ state }) => state.locked === false),
    null,
    { timeout: 30000 },
  );

  await shared.page.evaluate(() => {
    location.hash = '#hjem';
  });
  const publish = shared.page.locator('button', { hasText: 'Udgiv nu' });
  await publish.waitFor({ timeout: 30000 });
  await publish.click();
  await shared.page.waitForSelector('.udgiv-ark', { timeout: 30000 });
  await shared.page.click('.udgiv-ark .knapper .btn:not(.papir)');
  await shared.page.waitForSelector('.udgiv-ark', { state: 'detached', timeout: 30000 });
  await shared.page.waitForSelector('.trin-ark', { timeout: 10000 });
  check(
    'ui: signing asks for a Face ID of its own',
    (await shared.page.textContent('.trin-ark .sub')).startsWith('Du signerer kortet'),
  );
  await shared.page.click('.trin-ark .knapper .btn:not(.papir)');
  await shared.page.waitForFunction(
    () => document.getElementById('toast')?.textContent.includes('Udgivet'),
    null,
    { timeout: 30000 },
  );
  check(
    'ui: the first publish went through',
    JSON.parse(shared.site.read() ?? '{"nr":0}').nr === 1,
  );
  const memberId = shared.site.sql('SELECT id FROM medlem')[0]?.id;
  shared.site.php(
    'tx(fn () => log_append("noegle", $argv[1], ["hold" => 1, "passkey" => "x", "navn" => "Jens", "enhed" => "iPhone", "retur" => true])); tx(fn () => log_append("noegle", $argv[1], ["hold" => 1, "passkey" => "x", "navn" => "Test A", "enhed" => "iPad", "retur" => true])); tx(fn () => log_append("noegle", $argv[1], ["passkey" => "x", "aftryk" => "0123456789abcdef"])); for ($n = 0; $n < 62; $n++) { tx(fn () => log_append("afvist", $argv[1], ["grund" => "ukendt"])); } echo 1;',
    [memberId],
  );
  shared.site.php(
    'for ($n = 0; $n < 25; $n++) { tx(fn () => log_append("ind", $argv[1], ["passkey" => "x", "enhed" => "Test"])); } for ($n = 0; $n < 62; $n++) { tx(fn () => log_append("afvist", null, ["grund" => "ukendt"])); } echo 1;',
    [memberId],
  );

  await shared.page.evaluate(() => {
    location.hash = '#sikkerhed';
  });
  shared.sheet = await readSheet(shared.page);
  shared.by = Object.fromEntries(shared.sheet.rows.map(row => [row.label, row]));
  check(
    'ui: the screen shows the same eight labels as the login page',
    JSON.stringify(shared.sheet.rows.map(row => row.label)) === JSON.stringify(loginLabels),
  );
  check(
    'ui: six of eight are green',
    shared.sheet.banner === '6 af 8 tjek er grønne',
    shared.sheet.banner,
  );
  check(
    'ui: Forbindelse and Backup are grey',
    shared.by.Forbindelse.mark === 'Grå' && shared.by.Backup.mark === 'Grå',
    JSON.stringify([shared.by.Forbindelse, shared.by.Backup]),
  );
  check(
    'ui: Ende til ende is green and says it opened on this device',
    shared.by['Ende til ende'].mark === 'Grøn' &&
      /åbnet på denne enhed/.test(shared.by['Ende til ende'].stat),
    JSON.stringify(shared.by['Ende til ende']),
  );
  check(
    'ui: Udgivelser is green and says the browser checked again',
    shared.by.Udgivelser.mark === 'Grøn' && /igen i browseren/.test(shared.by.Udgivelser.stat),
    JSON.stringify(shared.by.Udgivelser),
  );
}

const PRINT_BLOCK = '[data-skaerm="sikkerhed"] li.tjek:nth-child(4) .aftryk-felt';

const printLayout = () =>
  shared.page.evaluate(selector => {
    const block = document.querySelector(selector);
    const groups = [...(block?.querySelectorAll('span') ?? [])];
    const boxes = groups.map(group => group.getBoundingClientRect());
    return {
      rows: new Set(boxes.map(box => Math.round(box.top))).size,
      columns: new Set(boxes.map(box => Math.round(box.left))).size,
      whole: groups.length === 8 && groups.every(group => group.getClientRects().length === 1),
      tabular: block ? getComputedStyle(block).fontVariantNumeric === 'tabular-nums' : false,
      right: block?.getBoundingClientRect().right ?? 0,
      width: innerWidth,
    };
  }, PRINT_BLOCK);

async function theRowsExplainThemselves() {
  const teamPrint = (await shared.page.textContent(PRINT_BLOCK)).trim();
  check(
    'ui: Ende til ende shows the team fingerprint in eight groups of four',
    /åbnet på denne enhed/.test(shared.by['Ende til ende'].stat) &&
      /^([0-9a-f]{4} ){7}[0-9a-f]{4}$/.test(teamPrint),
    JSON.stringify([shared.by['Ende til ende'].stat, teamPrint]),
  );
  const wide = await printLayout();
  check(
    'ui: the fingerprint stands in two rows of four whole groups (desktop)',
    wide.rows === 2 && wide.columns === 4 && wide.whole && wide.tabular,
    JSON.stringify(wide),
  );
  shared.inState = await shared.page.evaluate(() =>
    import('/assets/js/core/state.js').then(({ state }) => state.checks),
  );
  check(
    'ui: state.checks is {ok: 6, total: 8}',
    shared.inState?.ok === 6 && shared.inState.total === 8,
    JSON.stringify(shared.inState),
  );
  check(
    'ui: the sidebar shows the same number',
    /6 af 8 tjek er grønne/.test(await shared.page.textContent('#side-status')),
    await shared.page.textContent('#side-status'),
  );
  check(
    'ui: no sealed or secret word on the screen',
    !/master|noegler\/|[0-9a-f]{40}/.test(
      await shared.page.textContent('[data-skaerm="sikkerhed"] .tjekliste'),
    ),
  );

  shared.file = JSON.parse(shared.site.read());
  shared.first = JSON.parse(shared.file.blade[0]);
}

async function theProofCanBeSeen() {
  await shared.page.fill('.bevis input', shared.first.navn);
  await shared.page.click('.bevis .btn');
  await shared.page.waitForSelector('.bevis-svar .tag.groen', { timeout: 20000 });
  const shown = await shared.page.evaluate(() => ({
    codes: [...document.querySelectorAll('.bevis-svar .hel-kode')].map(item => item.textContent),
    steps: document.querySelectorAll('.bevis-svar .vej li').length,
  }));
  const wanted = shared.file.blade.findIndex(text => JSON.parse(text).navn === shared.first.navn);
  check(
    'ui: the proof shows the leaf hash worked out in the browser',
    shown.codes[0] === sha(Buffer.of(0), Buffer.from(shared.file.blade[wanted])).toString('hex'),
    shown.codes[0],
  );
  check('ui: the proof ends at the signed root', shown.codes[1] === shared.file.rod);
  check(
    'ui: the proof has one step per level of the tree',
    shown.steps === pathLength(shared.file.blade.length, wanted),
    `${shown.steps} vs ${pathLength(shared.file.blade.length, wanted)}`,
  );
  const lastPlace = JSON.parse(shared.file.blade[shared.file.blade.length - 1]);
  await shared.page.setViewportSize({ width: 320, height: 640 });
  const narrow = await shared.page.evaluate(() => {
    const wide = [];
    for (const node of document.querySelectorAll('[data-skaerm="sikkerhed"] *')) {
      const box = node.getBoundingClientRect();
      if (box.width > 0 && (box.right > innerWidth + 1 || box.left < -1) && !node.closest('svg')) {
        wide.push(
          `${node.tagName.toLowerCase()}.${node.className} ${Math.round(box.left)}..${Math.round(box.right)}`,
        );
      }
    }
    return { side: document.documentElement.scrollWidth - innerWidth, wide: wide.slice(0, 5) };
  });
  const narrowPrint = await printLayout();
  check(
    'ui: at 320 px the fingerprint keeps its two rows inside the screen',
    narrowPrint.rows === 2 &&
      narrowPrint.columns === 4 &&
      narrowPrint.whole &&
      narrowPrint.right <= narrowPrint.width,
    JSON.stringify(narrowPrint),
  );
  check(
    'ui: at 320 px the proof and the Logbog stay inside the screen',
    narrow.side <= 0 && narrow.wide.length === 0,
    JSON.stringify(narrow),
  );
  await shared.page.setViewportSize({ width: 1280, height: 900 });
  await shared.page.fill('.bevis input', lastPlace.navn);
  await shared.page.press('.bevis input', 'Enter');
  await shared.page.waitForFunction(
    name => document.querySelector('.bevis-svar p b')?.textContent.startsWith(name),
    lastPlace.navn,
  );
  check(
    'ui: the last place of the tree proves too (Enter works)',
    (await shared.page.locator('.bevis-svar .tag.groen').count()) === 1,
  );
  await shared.page.fill('.bevis input', 'Et sted som ikke findes');
  await shared.page.click('.bevis .btn');
  check(
    'ui: an unknown name gets a plain message',
    /Vælg et sted fra listen/.test(await shared.page.textContent('.bevis-svar')),
  );
  await shared.page.goto(`${shared.base}/#sikkerhed?sted=${shared.first.slug}`);
}

async function aLockedDeviceIsGrey() {
  await shared.page.reload();
  check(
    'ui: #sikkerhed?sted=<slug> opens the proof by itself',
    await comesTrue(shared.page.waitForSelector('.bevis-svar .tag.groen', { timeout: 30000 })),
  );

  await shared.page.goto(`${shared.base}/#sikkerhed`);
  await shared.page.reload();
  shared.sheet = await readSheet(shared.page);
  shared.by = Object.fromEntries(shared.sheet.rows.map(row => [row.label, row]));
  check(
    'ui: after a reload the locked device turns Ende til ende grey',
    shared.by['Ende til ende'].mark === 'Grå' &&
      shared.by['Ende til ende'].unlock &&
      shared.sheet.banner === '4 af 8 tjek er grønne',
    JSON.stringify([shared.sheet.banner, shared.by['Ende til ende']]),
  );
  await shared.page.click('[data-skaerm="sikkerhed"] .tjek button');
  await shared.page.waitForSelector('.trin-ark', { timeout: 10000 });
  await shared.page.click('.trin-ark .knapper .btn:not(.papir)');
  check(
    'ui: unlocking makes Ende til ende green by itself',
    await comesTrue(
      shared.page.waitForFunction(
        () =>
          document.querySelector('[data-skaerm="sikkerhed"] .stor-status b')?.textContent ===
          '6 af 8 tjek er grønne',
        null,
        { timeout: 30000 },
      ),
    ),
  );

  shared.items = () => shared.page.locator('[data-skaerm="sikkerhed"] .logbog .log li');
  check(
    'ui: the Logbog starts with 20 lines and a chain tag',
    (await shared.items().count()) === 20 &&
      /Kæden er hel/.test(await shared.page.textContent('.logbog .tag')),
  );
  check(
    'ui: every line has a short chain code',
    (await shared.page.locator('.logbog .log li code').allTextContents()).every(text =>
      /^[0-9a-f]{4}( [0-9a-f]{4}){2}$/.test(text),
    ),
  );
  await shared.page.click('.logbog > .btn');
  await shared.page.waitForFunction(() => document.querySelectorAll('.logbog .log li').length > 20);
}

export async function uiExplainsEachRow() {
  await theRowsExplainThemselves();
  await theProofCanBeSeen();
  await aLockedDeviceIsGrey();
}
