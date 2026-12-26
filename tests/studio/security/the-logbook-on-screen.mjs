import fs from 'node:fs';
import { comesTrue } from '../../support/comes-true.mjs';
import { check, readSheet, shared } from './common.mjs';

export async function uiShowsTheLog() {
  check('ui: Hent flere adds lines', (await shared.items().count()) > 20);
  await shared.page.click('.logbog .chip:has-text("Login")');
  await shared.page.waitForFunction(
    () =>
      document.querySelectorAll('.logbog .log li').length > 0 &&
      [...document.querySelectorAll('.logbog .log li span')].every(s =>
        /Face ID|oprettede adgang/.test(s.textContent),
      ),
  );
  check('ui: the Login filter shows only login lines', (await shared.items().count()) === 20);
  await shared.page.click('.logbog .chip:has-text("Afvist")');
  await shared.page.waitForFunction(() =>
    /Mere end 60 forsøg/.test(document.querySelector('.logbog .log li')?.textContent ?? ''),
  );
  check(
    'ui: the ceiling line reads in plain words',
    !/loft|grund/.test(await shared.page.textContent('.logbog .log li')),
  );
  check(
    'ui: the Afvist filter has only refusals',
    (await shared.page.locator('.logbog .log li span').allTextContents()).every(text =>
      /afvist|Mere end 60/.test(text),
    ),
  );
  await shared.page.click('.logbog .chip:has-text("Udgivelser")');
  await shared.page.waitForFunction(() =>
    /udgav kortet/.test(document.querySelector('.logbog .log li')?.textContent ?? ''),
  );
  check(
    'ui: the Udgivelser filter names the publish',
    /udgivelse 1, 119 steder/.test(await shared.page.textContent('.logbog .log li')),
  );

  await shared.page.click('.logbog .chip:has-text("Nøgler og adgang")');
  await shared.page.waitForFunction(() =>
    /enhedsnøgle/.test(document.querySelector('.logbog .log')?.textContent ?? ''),
  );
  const keyTexts = await shared.page.locator('.logbog .log li span').allTextContents();
  check(
    'ui: a hand-back reads in plain Danish, with the genitive of a name ending in s',
    keyTexts.some(text =>
      text.startsWith("Jens' iPhone gav en nøgle tilbage, som ikke var holdets"),
    ),
    keyTexts.join('|'),
  );
  check(
    'ui: a hand-back from a name not ending in s takes an s',
    keyTexts.some(text =>
      text.startsWith('Test As iPad gav en nøgle tilbage, som ikke var holdets'),
    ),
  );
  check(
    'ui: a new device key line names the member and shows the fingerprint in groups',
    keyTexts.some(text =>
      text.startsWith('Test A fik en ny enhedsnøgle, fingeraftryk 0123 4567 89ab cdef'),
    ),
    keyTexts.join('|'),
  );
  const raw = await shared.page.evaluate(async () => {
    const { lineParts } = await import('/assets/js/security/log-lines.js');
    const reply = await (await fetch('/api.php?h=logbog&antal=100&art=afvist')).json();
    const text = parts =>
      parts.map(part => (typeof part === 'string' ? part : part.textContent)).join('');
    const fabricated = [
      { art: 'noegle', navn: null, tekst: {} },
      { art: 'noegle', navn: null, tekst: { retur: true } },
      { art: 'noegle', navn: 'Jens', tekst: { aftryk: 'abcd' } },
      { art: 'afvist', navn: null, tekst: { grund: 'loft', loft: 60 } },
      { art: 'afvist', navn: null, tekst: { grund: 'noget nyt' } },
      { art: 'hvadsomhelst', navn: null, tekst: { a: 1 } },
      { art: 'ret', navn: null, tekst: null },
    ];
    return {
      member: reply.linjer
        .map(line => text(lineParts(line)))
        .find(line => line.startsWith('For mange afvisninger')),
      all: [...reply.linjer, ...fabricated].map(line => text(lineParts(line))),
    };
  });
  check(
    'ui: the ceiling line of a member names the member',
    raw.member === 'For mange afvisninger for Test A i denne time, resten skrives ikke',
    raw.member,
  );
  check(
    'ui: no line ever shows raw JSON or an empty value',
    raw.all.every(text => !/[{}[\]"]|undefined|null|object/.test(text)),
    raw.all.find(text => /[{}[\]"]|undefined|null|object/.test(text)),
  );

  await shared.page.evaluate(() => {
    location.hash = '#hjem';
  });
  await shared.page.waitForSelector('[data-skaerm="hjem"] a.rund[href="#sikkerhed"]');
}

export async function uiWarns() {
  check(
    'ui: the lock on Hjem carries the same number',
    /6 af 8 tjek er grønne/.test(
      (await shared.page.getAttribute(
        '[data-skaerm="hjem"] a.rund[href="#sikkerhed"]',
        'aria-label',
      )) ?? '',
    ),
  );

  const goodText = shared.site.read();
  const broken = JSON.parse(goodText);
  broken.blade[3] = broken.blade[3].replace('"navn":"', '"navn":"X');
  fs.writeFileSync(shared.site.file(), JSON.stringify(broken));
  await shared.page.goto(`${shared.base}/#sikkerhed`);
  await shared.page.reload();
  shared.sheet = await readSheet(shared.page);
  shared.by = Object.fromEntries(shared.sheet.rows.map(row => [row.label, row]));
  check(
    'ui: a changed snapshot turns Udgivelser red and the count follows',
    shared.by.Udgivelser.mark === 'Rød' && shared.sheet.banner === '3 af 8 tjek er grønne',
    JSON.stringify([shared.sheet.banner, shared.by.Udgivelser]),
  );
  check(
    'ui: the proof card is closed while the file does not pass',
    (await shared.page.locator('.bevis .bevis-form').isHidden()) === true,
  );
  fs.writeFileSync(shared.site.file(), goodText, { mode: 0o600 });

  const signedHead = shared.site.sql('SELECT log FROM udgivelse WHERE nr = 1')[0]?.log;
  shared.site.php(
    'tx(fn () => db_run("UPDATE udgivelse SET log = ? WHERE nr = 1", [str_repeat("1", 64)])); echo 1;',
  );
  await shared.page.goto(`${shared.base}/#sikkerhed`);
  await shared.page.reload();
  shared.sheet = await readSheet(shared.page);
  shared.by = Object.fromEntries(shared.sheet.rows.map(row => [row.label, row]));
  const headText = /Logbogen passer ikke med det, udgivelse 1 har underskrevet/;
  check(
    'ui: a signed Logbog head that no longer matches shows Udgivelser and Logbog red with the text',
    shared.by.Udgivelser.mark === 'Rød' &&
      shared.by.Logbog.mark === 'Rød' &&
      headText.test(shared.by.Udgivelser.stat) &&
      headText.test(shared.by.Logbog.stat) &&
      shared.sheet.banner === '2 af 8 tjek er grønne',
    JSON.stringify([shared.sheet.banner, shared.by.Udgivelser, shared.by.Logbog]),
  );
  shared.site.php(
    'tx(fn () => db_run("UPDATE udgivelse SET log = ? WHERE nr = 1", [$argv[1]])); echo 1;',
    [signedHead],
  );

  await shared.page.setViewportSize({ width: 1280, height: 720 });
  await shared.page.evaluate(() => {
    location.hash = '#mere';
  });
  await shared.page.waitForSelector('[data-skaerm="mere"] h1');
}

export async function uiHelps() {
  const help = await shared.page.evaluate(() => ({
    heading: document.querySelector('[data-skaerm="mere"] h1').textContent,
    title: document.title,
    rows: [...document.querySelectorAll('[data-skaerm="mere"] a.rad')].filter(link =>
      link.checkVisibility(),
    ).length,
  }));
  check(
    'ui: on computers the page is Hjælp and leaves out the side column rows',
    help.heading === 'Hjælp' && help.title.startsWith('Hjælp,') && help.rows === 0,
    JSON.stringify(help),
  );
  await shared.page.setViewportSize({ width: 390, height: 844 });
  await shared.page.waitForFunction(
    () => document.querySelector('[data-skaerm="mere"] h1')?.textContent === 'Mere',
  );
  const more = await shared.page.evaluate(() => ({
    links: [...document.querySelectorAll('[data-skaerm="mere"] a.rad')].map(link =>
      link.getAttribute('href'),
    ),
    subs: [...document.querySelectorAll('[data-skaerm="mere"] a.rad .sub')].map(
      node => node.textContent,
    ),
    help: document.querySelector('[data-skaerm="mere"] .hjaelp')?.textContent ?? '',
    theme: document.querySelectorAll('[data-skaerm="mere"] [data-tema]').length,
    logout: document.querySelectorAll('[data-skaerm="mere"] a[href="#login"]').length,
  }));
  check(
    'ui: Mere links to Nyhedsbrev, Sikkerhed, Papirkurv and Eksport',
    JSON.stringify(more.links) ===
      JSON.stringify(['#nyhedsbrev', '#sikkerhed', '#papirkurv', '#eksport']),
    JSON.stringify(more.links),
  );
  check(
    'ui: Mere shows the check count on the Sikkerhed row',
    /tjek er grønne/.test(more.subs[1]),
    more.subs[1],
  );
  check(
    'ui: Mere has a short Hjælp text, the theme button and Log ud',
    /Udgiv/.test(more.help) && more.theme === 1 && more.logout === 1,
  );
  const before = await shared.page.evaluate(() =>
    document.documentElement.classList.contains('dark'),
  );
  await shared.page.click('[data-skaerm="mere"] [data-tema]');
  check(
    'ui: the theme button switches dark and light',
    (await shared.page.evaluate(() => document.documentElement.classList.contains('dark'))) !==
      before,
  );
  await shared.page.click('[data-skaerm="mere"] a[href="#login"]');
  check(
    'ui: Log ud on Mere signs out',
    await comesTrue(shared.page.waitForSelector('body[data-vis="login"]', { timeout: 15000 })),
  );
  check('ui: no page error or failed request', shared.errors.length === 0, shared.errors.join('|'));
  check(
    'ui: no content policy violation',
    shared.violations.length === 0,
    shared.violations.join('|'),
  );
  await shared.context.close();
}
