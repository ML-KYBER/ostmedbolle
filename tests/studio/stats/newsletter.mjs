import fs from 'node:fs';
import { canon, check, shared } from './common.mjs';

export async function newsletterList() {
  check('nyhedsbrev: asking makes no file', !fs.existsSync(shared.listFile));
  shared.list(
    'CREATE TABLE tilmeldt (noegle TEXT PRIMARY KEY, email TEXT NOT NULL, tid INTEGER NOT NULL, samtykke TEXT NOT NULL, kode TEXT NOT NULL UNIQUE, sendt INTEGER NOT NULL)',
  );
  shared.list('INSERT INTO tilmeldt VALUES (?, ?, ?, ?, ?, ?)', [
    'gammel@example.dk',
    'Gammel@Example.dk',
    1764800000,
    '2026-12-04',
    'c'.repeat(48),
    1764800000,
  ]);
  shared.reply = await shared.call(shared.pA, 'nyhedsbrev', null);
  check(
    'nyhedsbrev: a list from before names still loads',
    shared.reply.status === 200 &&
      canon(shared.reply.body) ===
        canon({
          ok: true,
          tilmeldte: [{ tid: 1764800000, navn: null, email: 'Gammel@Example.dk' }],
        }),
    JSON.stringify(shared.reply),
  );
  shared.list('ALTER TABLE tilmeldt ADD COLUMN navn TEXT');
  shared.list('INSERT INTO tilmeldt VALUES (?, ?, ?, ?, ?, ?, ?)', [
    'ny@example.dk',
    'ny@example.dk',
    1764990000,
    '2026-12-05',
    'd'.repeat(48),
    1764990000,
    '<img src=x onerror=alert(1)>',
  ]);
  shared.list('INSERT INTO tilmeldt VALUES (?, ?, ?, ?, ?, ?, ?)', [
    'frida@example.dk',
    'frida@example.dk',
    1764900000,
    '2026-12-05',
    'e'.repeat(48),
    1764900000,
    'Frida',
  ]);
  shared.list(
    'CREATE TABLE venter (postkasse TEXT PRIMARY KEY, email TEXT NOT NULL, navn TEXT NOT NULL, tid INTEGER NOT NULL, samtykke TEXT NOT NULL, bevis TEXT NOT NULL)',
  );
  shared.list('INSERT INTO venter VALUES (?, ?, ?, ?, ?, ?)', [
    'venter@example.dk',
    'venter@example.dk',
    'Venter',
    1764990001,
    '2026-12-28',
    'a'.repeat(64),
  ]);
  shared.reply = await shared.call(shared.pA, 'nyhedsbrev', null);
  const expectedList = [
    { tid: 1764990000, navn: '<img src=x onerror=alert(1)>', email: 'ny@example.dk' },
    { tid: 1764900000, navn: 'Frida', email: 'frida@example.dk' },
    { tid: 1764800000, navn: null, email: 'Gammel@Example.dk' },
  ];
  check(
    'nyhedsbrev: only who has confirmed, newest first, with time, name and address',
    shared.reply.status === 200 &&
      canon(shared.reply.body) === canon({ ok: true, tilmeldte: expectedList }),
    JSON.stringify(shared.reply.body),
  );
  check(
    'nyhedsbrev: never the unsubscribe codes or the consent field',
    !/c{48}|d{48}|e{48}|kode|samtykke|noegle/.test(JSON.stringify(shared.reply.body)),
  );
  const { body } = await shared.call(shared.pA, 'statistik', null, '&dage=800');
  const counted = Object.values(body.handlinger).map(day => day.tilmeldinger ?? 0);
  check(
    'statistik: counts only who has confirmed',
    counted.reduce((sum, count) => sum + count, 0) === expectedList.length,
    JSON.stringify(body.handlinger),
  );
  const anonymousList = await fetch(`${shared.base}/api.php?h=nyhedsbrev`, {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  });
  check('nyhedsbrev: needs a session', anonymousList.status === 401, anonymousList.status);
  const listCache = await shared.pA.evaluate(() =>
    fetch('/api.php?h=nyhedsbrev').then(response => response.headers.get('cache-control')),
  );
  check('nyhedsbrev: the answer is never cached', /no-store/.test(listCache ?? ''), listCache);
  await shared.go(shared.pA, '#nyhedsbrev');
  await shared.pA.waitForFunction(
    () => document.querySelectorAll('[data-skaerm="nyhedsbrev"] .raekker li').length === 3,
    null,
    { timeout: 10000 },
  );
  const shownList = await shared.pA.evaluate(() => {
    const screen = document.querySelector('[data-skaerm="nyhedsbrev"]');
    return {
      rows: [...screen.querySelectorAll('.raekker li')].map(item => [
        item.querySelector('.navn').textContent,
        item.querySelector('.sub').textContent,
        item.querySelector('time').getAttribute('datetime'),
      ]),
      count: screen.querySelector(':scope > .sub').textContent,
      markup: screen.querySelectorAll('.raekker img').length,
      side: [...document.querySelectorAll('.side [aria-current]')].map(node => node.dataset.til),
    };
  });
  check(
    'nyhedsbrev: the screen lists them newest first, a missing name as Uden navn',
    canon(shownList.rows) ===
      canon(
        expectedList.map(row => [
          row.navn ?? 'Uden navn',
          row.email,
          new Date(row.tid * 1000).toISOString(),
        ]),
      ) && shownList.count === '3 på listen, nyeste først.',
    JSON.stringify(shownList),
  );
  check('nyhedsbrev: a name is shown as text, never as markup', shownList.markup === 0);
  check(
    'nyhedsbrev: the column marks Nyhedsbrev',
    canon(shownList.side) === canon(['nyhedsbrev']),
    JSON.stringify(shownList.side),
  );
  fs.rmSync(shared.listFile);

  shared.pB = await shared.t.openPage('B');
  await shared.t.join(shared.pB, shared.t.inviteCode('Test B'));
  shared.stateB = await shared.t.waitState(shared.pB, state => state.reason === 'venter');
}
