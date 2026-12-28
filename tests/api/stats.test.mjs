import { execFileSync } from 'node:child_process';
import {
  createDecipheriv,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
} from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import path from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { needs } from '../support/api/endpoint.mjs';
import { inDatabase, rowsOf } from '../support/database.mjs';
import { ROOT } from '../support/paths.mjs';
import { emptyFolder, serve } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, finish } = createSuite();

const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/141.0.0.0 Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 ' +
  '(KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 ' +
  '(KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.31.98 ' +
  '(iPhone15,2; iOS 18_1; da_DK; da; scale=3.00; 1179x2556; 650000000)';
const STUDIO = 'require "studio/app/config.php"; require "studio/app/stats.php";';
const HOUR = 3600;

const data = emptyFolder('statistics');
const logs = emptyFolder('php-log');
const log = path.join(logs, 'php.log');
writeFileSync(path.join(logs, 'log.ini'), `log_errors=1\nerror_log=${log}\n`);
const { address } = await serve({ env: { BMO_DATA: data, PHP_INI_SCAN_DIR: `:${logs}` } });

/** The team's key pair. The server only ever sees the public half. */
const team = generateKeyPairSync('x25519');
const publicKey = Buffer.from(team.publicKey.export({ format: 'jwk' }).x, 'base64url');

/** One request with exactly these headers: a header set to null is left out. */
const req = (route, { method = 'GET', headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const given = Object.entries(headers).filter(([, value]) => value !== null);
    const sent = request(
      `${address}${route}`,
      { method, headers: Object.fromEntries(given) },
      response => {
        response.resume();
        response.on('end', () => resolve(response.statusCode));
      },
    );
    sent.on('error', reject);
    if (body !== undefined) sent.setHeader('Content-Length', Buffer.byteLength(body));
    sent.end(body);
  });

const post = (route, payload, { agent = CHROME, extra = {}, raw } = {}) =>
  req(route, {
    method: 'POST',
    headers: {
      'User-Agent': agent,
      'Content-Type': 'application/json',
      Origin: address,
      'Sec-Fetch-Site': 'same-origin',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Dest': 'empty',
      ...extra,
    },
    body: raw ?? JSON.stringify(payload),
  });

const beacon = (payload, options) => post('/api/stat.php', payload, options);
const view = (side = 'forside', more = {}) => ({ side, ny: true, fra: '', ...more });

const php = (code, ...args) =>
  execFileSync('php', ['-r', code, '--', ...args], {
    cwd: ROOT,
    env: { ...process.env, BMO_DATA: data },
    encoding: 'utf8',
  });

const stat = (sql, ...values) => rowsOf(data, 'stat', sql, ...values);

const counts = () =>
  Object.fromEntries(
    stat('SELECT felt, vaerdi, SUM(n) AS n FROM taeller GROUP BY felt, vaerdi').map(row => [
      `${row.felt}:${row.vaerdi}`,
      row.n,
    ]),
  );

const nothingCounted = () => Object.keys(counts()).length === 0;

const reset = () => {
  for (const table of ['taeller', 'minut', 'time']) stat(`DELETE FROM ${table}`);
};

const addKey = () =>
  stat(
    'INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?)',
    publicKey,
    Math.floor(Date.now() / 1000),
  );

const startsFromNothing = async () => {
  const status = await beacon(view());
  check(
    'without a database a view is accepted and nothing is created',
    status === 204 && !existsSync(path.join(data, 'stat.sqlite')),
    status,
  );
  php(`${STUDIO} stats_db(true);`);
  addKey();
  check(
    'Studio creates the database for the owner only',
    (statSync(path.join(data, 'stat.sqlite')).mode & 0o777) === 0o600,
  );
};

const refusesBadRequests = async () => {
  for (const [name, route, method, expected] of [
    ['GET on the statistics endpoint', '/api/stat.php', 'GET', 405],
    ['GET on the consent endpoint', '/api/samtykke.php', 'GET', 405],
    ['PUT on the statistics endpoint', '/api/stat.php', 'PUT', 405],
  ]) {
    const status = await req(route, { method, headers: { 'Content-Length': '0' } });
    check(`${name} is ${expected}`, status === expected, status);
  }
  reset();
  const good = { side: 'forside', ny: false, fra: '' };
  for (const [name, extra] of [
    ['a foreign origin', { Origin: 'https://evil.example' }],
    ['a cross-site fetch', { 'Sec-Fetch-Site': 'cross-site' }],
    ['text instead of JSON', { 'Content-Type': 'text/plain' }],
  ])
    check(`${name} is 403`, (await beacon(good, { extra })) === 403);
  for (const [name, payload] of [
    ['an empty object', {}],
    ['a list', [1]],
    ['an unknown field', { side: 'forside', hvem: 'x' }],
    ['an unknown page', { side: 'studio' }],
    ['a number as page', { side: 7 }],
    ['ny as text', { side: 'forside', ny: 'ja' }],
    ['fra as a number', { side: 'forside', ny: true, fra: 5 }],
    ['fra too long', { side: 'forside', ny: true, fra: 'a'.repeat(254) }],
    ['an unknown event', { brug: ['klik'] }],
    ['events as text', { brug: 'kort' }],
    ['21 events', { brug: Array(21).fill('kort') }],
  ]) {
    const status = await beacon(payload);
    check(`${name} is 400`, status === 400, status);
  }
  check('broken JSON is 400', (await beacon(null, { raw: '{"side":' })) === 400);
  const long = JSON.stringify({ side: 'forside', fra: 'x'.repeat(1100) });
  check('a body over 1 KB is 413', (await beacon(null, { raw: long })) === 413);
  check('refused requests count nothing', nothingCounted(), counts());
};

/** What one new visit counts: the page, the visit, where it began and came from, and the device. */
const visit = (side, source, device = 'computer', other) => ({
  [`side:${side}`]: 1,
  'besoeg:': 1,
  [`indgang:${side}`]: 1,
  [`kilde:${source}`]: 1,
  [`enhed:${device}`]: 1,
  ...(other && { [`andet:${other}`]: 1 }),
});

const elsewhere = host => visit('forside', 'andet', 'computer', host);
const from = (fra, side) => view(side, { fra });
const once = (...events) => Object.fromEntries(events.map(event => [`brug:${event}`, 1]));

const CASES = [
  ['a click inside the site', view('kort', { ny: false }), { 'side:kort': 1 }],
  ['a direct visit', view(), visit('forside', 'direkte')],
  ['from Instagram', from('l.instagram.com'), visit('forside', 'instagram')],
  ['from Google in Denmark', from('www.google.dk', 'kort'), visit('kort', 'google')],
  ['from Bing', from('www.bing.com'), visit('forside', 'soeg')],
  ['from ChatGPT', from('chatgpt.com'), visit('forside', 'ai')],
  ['from EK', from('www.ek.dk'), visit('forside', 'ek')],
  [
    'another site keeps its host',
    from('www.example.org', 'indeks'),
    visit('indeks', 'andet', 'computer', 'example.org'),
  ],
  ['a lookalike is not Google', from('google.dk.evil.com'), elsewhere('google.dk.evil.com')],
  ['an IP address is not kept', from('192.168.1.20'), elsewhere('ukendt')],
  ['localhost is not kept', from('localhost'), elsewhere('ukendt')],
  ['junk is not kept', from('a b/c'), elsewhere('ukendt')],
  ['a very long host is not kept', from(`${'a'.repeat(60)}.example.com`), elsewhere('ukendt')],
  ['our own host is not a visit', from('127.0.0.1'), { 'side:forside': 1 }],
  [
    'the Instagram app without a referrer',
    view('wrapped'),
    visit('wrapped', 'instagram', 'telefon'),
    { agent: INSTAGRAM },
  ],
  ['an iPhone', view(), visit('forside', 'direkte', 'telefon'), { agent: IPHONE }],
  [
    'a phone by client hint',
    view(),
    visit('forside', 'direkte', 'telefon'),
    { extra: { 'Sec-CH-UA-Mobile': '?1' } },
  ],
  [
    'events',
    { brug: ['kort', 'spil-fang', 'spil-fang', 'sang', 'quiz', 'disco'] },
    { ...once('kort', 'sang', 'quiz', 'disco'), 'brug:spil-fang': 2 },
  ],
  ['a view with events', { side: 'kort', brug: ['quiz'] }, { 'side:kort': 1, ...once('quiz') }],
  [
    'the sun, more bakeries and Kiosken',
    { brug: ['sol', 'flere', 'kiosk'] },
    once('sol', 'flere', 'kiosk'),
  ],
];

const countsAViewAndNothingElse = async () => {
  for (const [name, payload, expected, options] of CASES) {
    reset();
    const status = await beacon(payload, options);
    check(`counts ${name}`, status === 204 && same(counts(), expected), {
      status,
      counted: counts(),
      expected,
    });
  }
  for (const [name, options] of [
    ['Global Privacy Control', { extra: { 'Sec-GPC': '1' } }],
    ['Do Not Track', { extra: { DNT: '1' } }],
    ['a script without a browser', { agent: 'curl/8.7.1' }],
    ['a headless browser', { agent: CHROME.replace('Chrome/', 'HeadlessChrome/') }],
    ['no user agent', { agent: null }],
  ]) {
    reset();
    const status = await beacon(view(), options);
    check(`does not count ${name}`, status === 204 && nothingCounted(), { status, c: counts() });
  }
};

const holdsTheCeilings = async () => {
  reset();
  for (let i = 0; i < 25; i++) await beacon(from(`site${i}.example`));
  await beacon(from('site0.example'));
  const hosts = Object.entries(counts()).filter(([key]) => key.startsWith('andet:'));
  const kept = Object.fromEntries(hosts);
  check(
    'at most 20 other hosts an hour, the rest as flere',
    hosts.length === 21 && kept['andet:flere'] === 5 && kept['andet:site0.example'] === 2,
    kept,
  );
  reset();
  const hour = Math.floor(Date.now() / 1000 / HOUR) * HOUR;
  stat(
    'INSERT INTO taeller (t, felt, vaerdi, n) VALUES (?, ?, ?, ?)',
    hour,
    'side',
    'forside',
    20000,
  );
  await beacon(view('kort', { ny: false }));
  check(
    'the ceiling of 20,000 views an hour holds',
    same(counts(), { 'side:forside': 20000 }),
    counts(),
  );
  reset();
  await beacon(view('forside', { ny: false }));
  const views = stat('SELECT SUM(n) AS n FROM minut')[0].n;
  check('a view adds a minute count', views === 1, views);
  reset();
  await beacon({ brug: ['kort'] });
  const events = stat('SELECT COUNT(*) AS n FROM minut')[0].n;
  check('events do not add minute counts', events === 0, events);
  // The next minute or two as well, in case the clock moves on between the lines.
  const minute = Math.floor(Date.now() / 60000);
  const fill = n =>
    [0, 1, 2].forEach(i => stat('INSERT OR REPLACE INTO minut VALUES (?, ?)', minute + i, n));
  reset();
  fill(399);
  await beacon(view('kort', { ny: false }));
  fill(400);
  await beacon(view('kort', { ny: false }));
  check('at most 400 views a minute', same(counts(), { 'side:kort': 1 }), counts());
  await beacon({ brug: ['sang'] });
  check('a full minute leaves room for features', counts()['brug:sang'] === 1, counts());
  reset();
  stat("INSERT INTO taeller VALUES (?, 'brug', 'sang', 20000)", hour);
  await beacon({ brug: ['sang'] });
  await beacon(view('kort', { ny: false }));
  check(
    'at most 20,000 features an hour, and views are counted on',
    same(counts(), { 'brug:sang': 20000, 'side:kort': 1 }),
    counts(),
  );
};

/** Opens a sealed hour the way Studio does, with the team's private key. */
const openBox = (t, box, label = `bmo-stat/v1|${t}`) => {
  const bytes = Buffer.from(box);
  if (bytes[0] !== 1) throw new Error('version');
  const [ephemeral, iv, sealed] = [
    bytes.subarray(1, 33),
    bytes.subarray(33, 45),
    bytes.subarray(45),
  ];
  const theirs = createPublicKey({
    key: { kty: 'OKP', crv: 'X25519', x: ephemeral.toString('base64url') },
    format: 'jwk',
  });
  const shared = diffieHellman({ privateKey: team.privateKey, publicKey: theirs });
  const salt = Buffer.concat([ephemeral, publicKey]);
  const key = Buffer.from(hkdfSync('sha256', shared, salt, 'bmo-stat/v1', 32));
  const cipher = createDecipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(label));
  cipher.setAuthTag(sealed.subarray(-16));
  return Buffer.concat([cipher.update(sealed.subarray(0, -16)), cipher.final()]);
};

const fails = run => {
  try {
    run();
    return false;
  } catch {
    return true;
  }
};

/** Old numbers of every kind, and then one view, which tidies up. */
const leaveOldNumbers = async (now, hour) => {
  inDatabase(data, 'stat', database => {
    const counter = database.prepare(
      'INSERT INTO taeller (t, felt, vaerdi, n) VALUES (?, ?, ?, ?)',
    );
    counter.run(hour - 2 * HOUR, 'side', 'forside', 3);
    counter.run(hour - 2 * HOUR, 'brug', 'sang', 2);
    counter.run(hour - HOUR, 'side', 'kort', 1);
    const minute = database.prepare('INSERT INTO minut (m, n) VALUES (?, ?)');
    minute.run(Math.floor(now / 60) - 120, 5);
    minute.run(Math.floor(now / 60) - 1, 1);
    database
      .prepare('INSERT INTO time (t, boks) VALUES (?, ?)')
      .run(hour - 401 * 86400, Buffer.from('old'));
    database.exec("INSERT INTO dag (dag, boks, rev, aendret) VALUES ('2000-01-01', x'00', 1, 0)");
  });
  await beacon(view('forside', { ny: false }));
};

const sealsAsStudioDoes = hour => {
  const code =
    `${STUDIO} echo bin2hex(stats_seal(hex2bin($argv[1]), (int) $argv[2], ` +
    'json_decode($argv[3], true)));';
  const counted = { side: { indeks: 4 } };
  const studio = php(code, publicKey.toString('hex'), String(hour), JSON.stringify(counted));
  let back;
  try {
    back = JSON.parse(openBox(hour, Buffer.from(studio, 'hex')));
  } catch (error) {
    back = error.message;
  }
  check('Studio seals in the same format', same(back, { v: 1, t: hour, taeller: counted }), back);
};

const sealsWhatIsOver = async () => {
  reset();
  const now = Math.floor(Date.now() / 1000);
  const hour = Math.floor(now / HOUR) * HOUR;
  await leaveOldNumbers(now, hour);
  const sealed = stat('SELECT t, boks FROM time ORDER BY t');
  const times = sealed.map(row => row.t);
  check('closed hours are sealed', same(times, [hour - 2 * HOUR, hour - HOUR]), times);
  const left = stat('SELECT DISTINCT t FROM taeller').map(row => row.t);
  check('their counters are gone', same(left, [hour]), left);
  const minutes = stat('SELECT m FROM minut ORDER BY m').map(row => row.m);
  check(
    'minutes older than an hour are deleted',
    minutes.length > 0 && minutes[0] >= Math.floor(now / 60) - 61,
    minutes,
  );
  const days = stat("SELECT COUNT(*) AS n FROM dag WHERE dag = '2000-01-01'")[0].n;
  check('day summaries older than 25 months are deleted', days === 0, days);
  const opened = sealed.map(({ t, boks }) => {
    try {
      return openBox(t, boks);
    } catch (error) {
      check(`hour ${t} opens with the statistics key`, false, error.message);
      return null;
    }
  });
  if (opened.length === 2 && opened.every(Boolean)) {
    const first = JSON.parse(opened[0]);
    check(
      'an hour holds its totals',
      same(first, {
        v: 1,
        t: hour - 2 * HOUR,
        taeller: { side: { forside: 3 }, brug: { sang: 2 } },
      }),
      first,
    );
    check(
      'the plaintext is padded to 256 bytes',
      opened.every(plain => plain.length % 256 === 0),
    );
    const oneTimeKey = row => Buffer.from(row.boks).subarray(1, 33);
    check(
      'each hour has its own one-time key',
      !oneTimeKey(sealed[0]).equals(oneTimeKey(sealed[1])),
    );
  }
  const [one, two] = sealed;
  check(
    'a sealed hour cannot be passed off as another hour',
    fails(() => openBox(one.t, one.boks, `bmo-stat/v1|${two.t}`)),
  );
  sealsAsStudioDoes(hour - HOUR);
};

const consentFile = path.join(data, 'samtykke.sqlite');
const consented = (sql, ...values) => rowsOf(data, 'samtykke', sql, ...values);
const columnsOf = table => consented(`PRAGMA table_info(${table})`).map(column => column.name);
const record = (payload, options) => post('/api/samtykke.php', payload, options);
const given = { id: `${'A'.repeat(21)}b`, valg: 'ja', v: 1 };

const holdsNoneOf = (file, words) => {
  const bytes = readFileSync(file);
  return words.filter(word => bytes.includes(word));
};

const writesDownAnAnswer = async () => {
  reset();
  check('the consent record file does not exist before the first answer', !existsSync(consentFile));
  for (const [name, payload] of [
    ['a short id', { ...given, id: 'abc' }],
    ['an id with other characters', { ...given, id: `${'A'.repeat(21)}=` }],
    ['another answer', { ...given, valg: 'maaske' }],
    ['a version as text', { ...given, v: '1' }],
    ['version 0', { ...given, v: 0 }],
    ['an extra field', { ...given, ip: '1.2.3.4' }],
    ['a missing field', { id: given.id, valg: 'ja' }],
  ]) {
    const status = await record(payload);
    check(`consent: ${name} is 400`, status === 400, status);
  }
  const foreign = await record(given, { extra: { Origin: 'https://evil.example' } });
  check('consent: a foreign origin is 403', foreign === 403);
  check('consent: a yes is stored', (await record(given)) === 204);
  check('consent: a withdrawal is stored', (await record({ ...given, valg: 'nej' })) === 204);
  const rows = consented('SELECT id, valg, version FROM samtykke ORDER BY rowid').map(row =>
    Object.values(row),
  );
  check(
    'consent: id, answer and version are kept',
    same(rows, [
      [given.id, 'ja', 1],
      [given.id, 'nej', 1],
    ]),
    rows,
  );
  const columns = columnsOf('samtykke');
  check(
    'consent: only id, time, answer and version are stored',
    same(columns, ['id', 'tid', 'valg', 'version']),
    columns,
  );
  const mode = statSync(consentFile).mode & 0o777;
  check('consent: the file is for the owner only', mode === 0o600, mode);
};

const forgetsInTime = async () => {
  for (let i = 0; i < 12; i++) await record(given);
  const kept = consented('SELECT COUNT(*) AS n FROM samtykke WHERE id = ?', given.id)[0].n;
  consented(
    "INSERT INTO samtykke (id, tid, valg, version) VALUES ('B' || substr(?, 2), ?, 'ja', 1)",
    given.id,
    Math.floor(Date.now() / 1000) - 26 * 31 * 86400,
  );
  check('consent: at most 10 records per id', kept === 10, kept);
  await record({ ...given, id: 'C'.repeat(22) });
  const old = consented("SELECT COUNT(*) AS n FROM samtykke WHERE id LIKE 'B%'")[0].n;
  check('consent: records older than 25 months are deleted', old === 0, old);
};

const limitsANetworkAndADay = async () => {
  const codes = consented('SELECT net, dag FROM netvaerk');
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' });
  check(
    'consent: the network is a code of 32 characters and the day',
    codes.length === 1 && codes[0].net.length === 32 && codes[0].dag === today,
    codes,
  );
  const table = consented("SELECT sql FROM sqlite_master WHERE name = 'netvaerk'")[0].sql;
  check(
    'consent: the networks have no time and no order',
    columnsOf('netvaerk').join() === 'net,dag,antal' && table.endsWith('WITHOUT ROWID'),
    table,
  );
  let visitors = 0;
  const another = async () => {
    const status = await record({ ...given, id: String(visitors++).padStart(22, '0') });
    return [status, consented('SELECT COUNT(*) AS n FROM samtykke')[0].n];
  };
  consented('DELETE FROM samtykke');
  consented('UPDATE netvaerk SET antal = 99');
  check('consent: the 100th of a network in a day is stored', same(await another(), [204, 1]));
  check(
    'consent: the 101st gets the same answer and is not stored',
    same(await another(), [204, 1]),
  );
  consented('UPDATE netvaerk SET net = ?', 'f'.repeat(32));
  check('consent: another network still gets in', same(await another(), [204, 2]));
  consented("UPDATE netvaerk SET dag = '2026-01-01'");
  const nextDay = await another();
  const left = consented('SELECT antal FROM netvaerk');
  check(
    'consent: a code is deleted the day after',
    same(nextDay, [204, 3]) &&
      same(
        left.map(row => row.antal),
        [1],
      ),
    consented('SELECT dag, antal FROM netvaerk'),
  );
  consented(
    'WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 19996) ' +
      "INSERT INTO samtykke SELECT 'mange', ?, 'ja', 1 FROM n",
    Math.floor(Date.now() / 1000) - 60,
  );
  check('consent: the 20,000th of the day is stored', same(await another(), [204, 20000]));
  check('consent: the 20,001st is not', same(await another(), [204, 20000]));
};

const keepsNoTrace = () => {
  const found = holdsNoneOf(consentFile, ['127.0.0.1', 'Chrome/141', 'Mozilla']);
  check('consent: no IP or user agent is stored', found.length === 0, found);
  check('consent: a yes never touches the statistics', nothingCounted(), counts());
};

const failsQuietly = async () => {
  reset();
  stat('DELETE FROM noegle');
  const keyless = await beacon(view());
  check('without a key nothing is counted', keyless === 204 && nothingCounted(), counts());
  addKey();
  const locked = await inDatabase(data, 'stat', async database => {
    database.exec('BEGIN EXCLUSIVE');
    const started = Date.now();
    const status = await beacon(view());
    const took = Date.now() - started;
    database.exec('COMMIT');
    return { status, took };
  });
  // The endpoint gives a locked database 50 ms; the rest of the half second is room for the request.
  check(
    'a busy database answers at once and drops the count',
    locked.status === 204 && locked.took < 500 && nothingCounted(),
    { ...locked, c: counts() },
  );
  const found = holdsNoneOf(path.join(data, 'stat.sqlite'), [
    ...['127.0.0.1', 'Chrome/141', 'iPhone', 'Instagram 350', 'Mozilla'],
  ]);
  check('no IP or user agent is stored', found.length === 0, found);
};

await startsFromNothing();
await refusesBadRequests();
await countsAViewAndNothingElse();
await holdsTheCeilings();
await sealsWhatIsOver();
await writesDownAnAnswer();
await forgetsInTime();
await limitsANetworkAndADay();
keepsNoTrace();
await failsQuietly();
const errors = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
check(
  'the log holds the busy database and nothing else',
  errors.length === 1 && errors[0].includes('database is locked'),
  errors.slice(-3),
);
finish();
