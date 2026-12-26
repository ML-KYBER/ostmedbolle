import { setTimeout as pause } from 'node:timers/promises';
import { comesTrue } from '../../support/comes-true.mjs';
import { canon, check, counter, dummy, print, readSheet, shared, webkitOpens } from './common.mjs';

export async function aWaitingMember() {
  check(
    'waiting member: is locked',
    shared.stateB.locked === true && shared.stateB.reason === 'venter',
    JSON.stringify(shared.stateB),
  );
  for (const [h, body] of [
    ['statistik', null],
    ['statistik-gem', { dage: [], timer: [1] }],
    ['statistik-noegle', { pk: shared.mine, sig: dummy(1, 62) }],
  ]) {
    shared.reply = await shared.call(shared.pB, h, body);
    check(
      `waiting member: ${h} is 403 laast`,
      shared.reply.status === 403 && shared.reply.body.fejl === 'laast',
      JSON.stringify(shared.reply),
    );
  }
  const lockedModel = await shared.load(shared.pB, { days: 8, scope: 'i-dag' });
  check(
    'waiting member: loadStats says locked',
    lockedModel.locked && !lockedModel.ready,
    JSON.stringify(lockedModel),
  );
  await shared.go(shared.pB, '#hjem');
  await shared.pB.waitForSelector('[data-skaerm="hjem"]');
  await shared.pB.waitForTimeout(500);
  check(
    'waiting member: no statistics card on Hjem',
    await shared.pB.evaluate(() => document.querySelector('.statistik-hjem')?.hidden !== false),
  );
  await shared.go(shared.pB, '#statistik');
  check(
    'waiting member: the Statistik screen shows the lock card',
    await comesTrue(
      shared.pB.waitForFunction(
        () =>
          /Tallene er låst/.test(
            document.querySelector('[data-skaerm="statistik"]')?.textContent ?? '',
          ),
        null,
        { timeout: 10000 },
      ),
    ),
  );

  await shared.go(shared.pA, '#sikkerhed');
  const sheet = await readSheet(shared.pA);
  const statRow = sheet.rows.find(row => row.label === 'Statistik');
  check(
    'sikkerhed: eight checks',
    sheet.rows.length === 8 && / af 8 tjek/.test(sheet.banner),
    JSON.stringify(sheet.banner),
  );
  check(
    'sikkerhed: Statistik is green and the key matches this device',
    statRow?.mark === 'Grøn' && /nøglen passer/.test(statRow.stat),
    JSON.stringify(statRow),
  );

  await shared.go(shared.pA, '#statistik');
  shared.screen = '[data-skaerm="statistik"]';
  await shared.pA
    .waitForFunction(
      selector => {
        const node = document.querySelector(`${selector} .statistik`);
        return node && !node.hasAttribute('aria-busy') && /Besøg per dag/.test(node.textContent);
      },
      shared.screen,
      { timeout: 20000 },
    )
    .catch(async error => {
      const text = await shared.pA.evaluate(
        selector => document.querySelector(selector)?.textContent ?? 'no screen',
        shared.screen,
      );
      throw new Error(
        `${error.message} | ${text.slice(0, 300)} | ${shared.record.errors.join(' ; ')}`,
      );
    });
}

const sumOf = (dag, felt) =>
  Object.values(shared.expected[dag].taeller[felt] ?? {}).reduce((sum, n) => sum + n, 0);

async function theScreenDraws() {
  const view = await shared.pA.evaluate(selector => {
    const node = document.querySelector(selector);
    return {
      text: node.textContent,
      cells: node.querySelectorAll('.varme i[data-i]').length,
      bars: [...node.querySelectorAll('.barer .navn')].map(item => item.textContent),
      recent: node.querySelector('.stor-tal b')?.textContent,
      pressed: node.querySelector('.vaelger [aria-pressed="true"]')?.textContent,
      columns: node.querySelectorAll('.soejler')[1]?.querySelectorAll('.soejle').length ?? 0,
    };
  }, shared.screen);
  check(
    'screen: the cards are there',
    ['Lige nu', 'Besøg per dag', 'Hvor folk kommer fra', 'Flere tal'].every(word =>
      view.text.includes(word),
    ),
    view.text.slice(0, 300),
  );
  check('screen: the heatmap has 7 by 24 cells', view.cells === 168, view.cells);
  check(
    'screen: sources include Instagram and Google',
    view.bars.includes('Instagram') && view.bars.includes('Google'),
    JSON.stringify(view.bars),
  );
  check('screen: two page views in the last 5 minutes', view.recent === '2', view.recent);
  check(
    'screen: 30 days by default',
    /30/.test(view.pressed ?? '') && view.columns === 30,
    `${view.pressed} ${view.columns}`,
  );
  await shared.pA.locator(`${shared.screen} .vaelger button`, { hasText: '7' }).first().click();
  const week = await shared.pA.evaluate(selector => {
    const node = document.querySelector(selector);
    return {
      pressed: node.querySelector('.vaelger [aria-pressed="true"]')?.textContent,
      columns: node.querySelectorAll('.soejler')[1]?.querySelectorAll('.soejle').length ?? 0,
    };
  }, shared.screen);
  check(
    'screen: the 7-day choice redraws the chart',
    /7/.test(week.pressed ?? '') && week.columns === 7,
    JSON.stringify(week),
  );
  const toggle = await shared.pA
    .locator(`${shared.screen} button.link`, { hasText: 'Vis som tabel' })
    .first()
    .elementHandle();
  await toggle.click();
  const table = await shared.pA.evaluate(selector => {
    const box = document.querySelector(`${selector} .tabel-rul:not([hidden])`);
    return box ? box.querySelectorAll('tbody tr').length : -1;
  }, shared.screen);
  check('screen: Vis som tabel shows one row per day', table === 7, table);
  check(
    'screen: the button now says Vis som graf',
    (await toggle.textContent()) === 'Vis som graf',
  );
  await shared.pA.locator(`${shared.screen} .flere-tal summary`).click();
  const more = await shared.pA.textContent(`${shared.screen} .flere-tal`);
  check(
    'screen: Flere tal lists the other site and the use',
    more.includes('example.org') &&
      /Kortet åbnet fra forsiden/.test(more) &&
      /Sange spillet/.test(more) &&
      !/Delt i apps|Robotter/.test(more),
    more.slice(0, 400),
  );
  await shared.pA.setViewportSize({ width: 390, height: 844 });
  await shared.pA.waitForTimeout(300);
  const overflow = await shared.pA.evaluate(selector => {
    const node = document.querySelector(selector);
    return {
      page: document.documentElement.scrollWidth,
      node: node.scrollWidth,
      width: innerWidth,
    };
  }, shared.screen);
  check(
    'screen: nothing spills sideways on a phone',
    overflow.page <= overflow.width && overflow.node <= overflow.width,
    JSON.stringify(overflow),
  );
  await shared.pA.setViewportSize({ width: 1280, height: 800 });

  await pause(31000);
}

async function theNumbersCanBeTakenOut() {
  await shared.go(shared.pA, '#hjem');
  await shared.pA.waitForSelector('.statistik-hjem:not([hidden])', { timeout: 10000 });
  const homeNumbers = await shared.pA.$$eval('.statistik-hjem .stor-tal b', nodes =>
    nodes.map(node => node.textContent),
  );
  check(
    'hjem: the card shows 2 views and 1 visit today',
    canon(homeNumbers) === canon(['2', '1']),
    JSON.stringify(homeNumbers),
  );

  const csv = await shared.mods(shared.pA, async m => m.stats.statsCsv());
  const rows = csv.text
    .trim()
    .split('\r\n')
    .map(line => line.split(','));
  const head = rows[0];
  const col = name => head.indexOf(name);
  const csvDay = n => rows.find(row => row[0] === shared.D(n));
  check(
    'csv: header starts with Dato, Besøg, Sidevisninger',
    head.slice(0, 3).join() === 'Dato,Besøg,Sidevisninger',
    head.slice(0, 4).join(),
  );
  check(
    'csv: one row per counted day, oldest first',
    canon(rows.slice(1).map(row => row[0])) ===
      canon([shared.D(100), shared.D(3), shared.D(2), shared.D(1), shared.D(0)]),
    JSON.stringify(rows.slice(1).map(row => row[0])),
  );
  check(
    'csv: visits, views, Instagram and map opens match',
    [100, 3, 2, 1, 0].every(n => {
      const row = csvDay(n);
      return (
        Number(row?.[col('Besøg')]) === sumOf(shared.D(n), 'besoeg') &&
        Number(row?.[col('Sidevisninger')]) === sumOf(shared.D(n), 'side') &&
        Number(row?.[col('Kilde_instagram')]) ===
          (shared.expected[shared.D(n)].taeller.kilde?.instagram ?? 0) &&
        Number(row?.[col('Brug_kort')]) === (shared.expected[shared.D(n)].taeller.brug?.kort ?? 0)
      );
    }),
    csv.text,
  );
  await shared.go(shared.pA, '#eksport');
  check(
    'eksport: the screen has a Statistik card',
    await comesTrue(
      shared.pA.waitForFunction(
        () =>
          /Statistik/.test(document.querySelector('[data-skaerm="eksport"]')?.textContent ?? ''),
        null,
        { timeout: 10000 },
      ),
    ),
  );
}

async function aSwappedCountIsCaught() {
  shared.other = shared
    .php('echo bin2hex(sodium_crypto_scalarmult_base(random_bytes(32)));')
    .trim();
  shared.php(
    `${shared.read} $db = new PDO('sqlite:' . getenv('BMO_DATA') . '/stat.sqlite'); $s = $db->prepare('UPDATE noegle SET pk = ?'); $s->bindValue(1, hex2bin($in), PDO::PARAM_LOB); $s->execute();`,
    shared.other,
  );
  shared.insert(shared.T.t1_10, { side: { forside: 9 } });
  const postsMismatch = shared.sent('A', 'statistik-gem');
  const wrong = await shared.load(shared.pA, { days: 70 });
  check(
    'mismatch: loadStats reports it and opens nothing',
    wrong.mismatch && !wrong.ready,
    JSON.stringify(wrong).slice(0, 200),
  );
  check('mismatch: nothing is saved', shared.sent('A', 'statistik-gem') === postsMismatch);
  check(
    'mismatch: the hour was sealed to the other key',
    shared.sql('SELECT COUNT(*) AS n FROM time')[0].n === 1,
  );
  await shared.go(shared.pA, '#sikkerhed');
  const redSheet = await readSheet(shared.pA);
  check(
    'mismatch: Sikkerhed shows Statistik red',
    redSheet.rows.find(row => row.label === 'Statistik')?.mark === 'Rød',
    JSON.stringify(redSheet.rows.find(row => row.label === 'Statistik')),
  );

  shared.php(`${shared.studio} tx(fn () => db_run('UPDATE session SET trin = trin - 3600'));`);
}

async function replacingTheKey() {
  const signed = await shared.mods(shared.pA, async m => {
    const keys = await m.keys.statsKeys();
    const pk = m.b64.encode(keys.publicKey);
    return { pk, sig: m.b64.encode(await m.keys.signers().ed(`bmo-stat/v1/noegle|${pk}`)) };
  });
  shared.reply = await shared.call(shared.pA, 'statistik-noegle', signed);
  check(
    'replace: needs a fresh Face ID',
    shared.reply.status === 403 && shared.reply.body.fejl === 'trin',
    JSON.stringify(shared.reply),
  );
  shared.reply = await shared.call(shared.pA, 'statistik-noegle', {
    pk: signed.pk,
    sig: dummy(1, 62),
  });
  check(
    'replace: a forged signature is 422 sig',
    shared.reply.status === 422 && shared.reply.body.felt === 'sig',
    JSON.stringify(shared.reply),
  );
  shared.reply = await shared.call(shared.pA, 'statistik-noegle', {
    pk: Buffer.alloc(32).toString('base64url'),
    sig: signed.sig,
  });
  check(
    'replace: a low-order key is 422 pk',
    shared.reply.status === 422 && shared.reply.body.felt === 'pk',
    JSON.stringify(shared.reply),
  );
  shared.reply = await shared.call(shared.pA, 'statistik-noegle', {
    pk: Buffer.from(shared.other, 'hex').toString('base64url'),
    sig: signed.sig,
  });
  check(
    'replace: a signature over another key is 422 sig',
    shared.reply.status === 422 && shared.reply.body.felt === 'sig',
    JSON.stringify(shared.reply),
  );
  check(
    'replace: the stored key is unchanged so far',
    shared.storedKey() === Buffer.from(shared.other, 'hex').toString('base64url'),
  );
  shared.php(
    `require '${counter}'; ${shared.open} ${shared.read} $s = $db->prepare('INSERT INTO time (t, boks) VALUES (?, ?)'); $s->bindValue(1, $in['t'], PDO::PARAM_INT); $s->bindValue(2, seal_hour(base64_decode(strtr($in['pk'], '-_', '+/')), $in['t'], ['side' => ['forside' => 4]]), PDO::PARAM_LOB); $s->execute();`,
    { t: shared.T.t1_10, pk: shared.mine },
  );
  shared.remember(shared.D(1), 10, { side: { forside: 4 } });

  await shared.go(shared.pA, '#statistik');
  check(
    'replace: the screen shows the mismatch card',
    await comesTrue(
      shared.pA.waitForFunction(
        () =>
          /Nøglen passer ikke/.test(
            document.querySelector('[data-skaerm="statistik"]')?.textContent ?? '',
          ),
        null,
        { timeout: 15000 },
      ),
    ),
  );
  await shared.pA.locator(`${shared.screen} button`, { hasText: 'Brug holdets nøgle' }).click();
  await shared.pA.waitForSelector('.trin-ark', { timeout: 10000 });
  await shared.pA.click('.trin-ark .knapper .btn:not(.papir)');
  await shared.pA.waitForFunction(
    selector => /Besøg per dag/.test(document.querySelector(selector)?.textContent ?? ''),
    shared.screen,
    { timeout: 20000 },
  );
  check(
    'replace: after Face ID the numbers are back',
    shared.storedKey() === shared.mine,
    shared.storedKey(),
  );
  check(
    'replace: no sealed hour is left behind',
    shared.sql('SELECT COUNT(*) AS n FROM time')[0].n === 0,
    JSON.stringify(shared.sql('SELECT COUNT(*) AS n FROM time')),
  );
  const back = await shared.load(shared.pA, { days: 0 });
  check(
    'replace: the stored days still open',
    shared.wrongDays(back, [100, 3, 2, 1]).length === 0,
    JSON.stringify(shared.wrongDays(back, [100, 3, 2, 1])),
  );
  shared.lines = await shared.keyLines(shared.pA);
  const swap = shared.lines.find(line => line.tekst.statistik === 'skiftet');
  check(
    'logbog: the swap is logged with the deleted hours',
    shared.lines.length === 2 &&
      swap?.tekst.aftryk === print(shared.mine) &&
      swap.tekst.slettet === 1,
    JSON.stringify(shared.lines),
  );
  const swapText = swap ? await shared.lineText(shared.pA, swap) : '';
  check(
    'logbog: the swap line reads right',
    /skiftede statistikkens nøgle og slettede 1 låste timer, fingeraftryk/.test(swapText),
    swapText,
  );
  shared.reply = await shared.call(shared.pA, 'statistik-noegle', signed);
  check(
    'replace: the same key again changes nothing',
    shared.reply.status === 200 && shared.reply.body.sat === false,
    JSON.stringify(shared.reply),
  );
  check('logbog: still two key lines', (await shared.keyLines(shared.pA)).length === 2);

  await webkitOpens(shared.t);

  check('pages: no errors', shared.record.errors.length === 0, shared.record.errors.join(' | '));
  check(
    'pages: no policy violations',
    shared.record.violations.length === 0,
    shared.record.violations.join(' | '),
  );
}

export async function theScreen() {
  await theScreenDraws();
  await theNumbersCanBeTakenOut();
  await aSwappedCountIsCaught();
  await replacingTheKey();
}
