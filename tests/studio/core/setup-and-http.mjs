import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { ROOT } from '../../support/paths.mjs';
import { emptyFolder } from '../../support/server.mjs';
import {
  call,
  check,
  data,
  driver,
  failure,
  filler,
  nest,
  php,
  request,
  serverLog,
  shared,
  site,
} from './common.mjs';

/** The log as version 2 kept it: nothing but the text in each line, and an open link beside it. */
const VERSION_2_LOG = `
  foreach (['session DROP COLUMN handling', 'hold DROP COLUMN skift', 'hold DROP COLUMN forrige'] as $change) {
    db()->exec('ALTER TABLE ' . $change);
  }
  tx(static function (): void {
    foreach (['ret', 'invit', 'ret', 'udgiv', 'ret', 'ret'] as $i => $kind) {
      log_append($kind, null, $kind === 'invit' ? ['navn' => 'Magnus Holm'] : ['nr' => $i]);
    }
    $previous = str_repeat("\\0", 32);
    foreach (db_rows('SELECT * FROM logbog ORDER BY nr') as $row) {
      $text = json_exact(log_detail($row));
      $open = log_open_link($previous, $row['nr'], $row['tid'], $row['medlem'], $row['art'], $text);
      $sealed = seal('logbog', 'tekst', (string) $row['nr'], $text);
      db_run('UPDATE logbog SET tekst = ?, aaben = ? WHERE nr = ?', [$sealed, $open, $row['nr']]);
      $previous = hex2bin($open);
    }
    log_rechain();
    meta_write('schema', 2);
  });`;

/** Tries a name against every line, with nothing but what lies open in the database. */
const GUESS = `
  $lines = array_column($rows, null, 'nr');
  $found = [];
  foreach ($lines as $nr => $row) {
    $before = $nr === 1 ? str_repeat('0', 64) : $lines[$nr - 1]['aaben'];
    if ($before === null || $row['aaben'] === null) continue;
    $line = [$nr, $row['tid'], $row['medlem'], $row['art'], json_exact(['navn' => 'Magnus Holm'])];
    if (log_open_link(hex2bin($before), ...$line) === $row['aaben']) $found[] = $nr;
  }`;

function hidesTheLogFromGuesses() {
  const folder = emptyFolder('studio-core-guess-');
  const run = code => {
    const { stdout, stderr } = php('-r', [`require getenv('STUDIO_APP') . '/start.php'; ${code}`], {
      STUDIO_MODE: 'test',
      STUDIO_DATA: folder,
      STUDIO_APP: path.join(site, 'app'),
    });
    return stdout ? JSON.parse(stdout) : stderr;
  };
  const rows = "$rows = db_rows('SELECT * FROM logbog ORDER BY nr');";
  const before = run(`${VERSION_2_LOG} ${rows} ${GUESS} echo json_encode($found);`);
  check('log: the open links of version 2 gave a guessed name away', before[0] === 2, before);
  const after = run(`${rows} ${GUESS}
    echo json_encode([
      'found' => $found,
      'kept' => array_column(array_filter($rows, fn($row) => $row['aaben'] !== null), 'nr'),
      'whole' => log_verify()['hel'],
      'name' => log_detail($rows[1])['navn'],
    ]);`);
  check('log: version 3 gives nothing away', after.found?.length === 0, after);
  check(
    'log: the links a signed list or the next line needs stay',
    `${after.kept}` === '3,6',
    after,
  );
  check('log: the lines from before still verify and read', after.whole && after.name, after);
  const added = run(`
    tx(static fn() => log_append('invit', null, ['navn' => 'Magnus Holm']));
    ${rows} ${GUESS}
    echo json_encode(['found' => $found, 'last' => log_detail(end($rows)), 'hel' => log_verify()['hel']]);`);
  check(
    'log: a new line has its link, whole and not to be guessed',
    added.found?.length === 0 &&
      added.hel &&
      JSON.stringify(added.last) === '{"navn":"Magnus Holm"}',
    added,
  );
}

function upgradeFrom(version) {
  const folder = emptyFolder('studio-core-skema-');
  const before = driver(folder, 'skema-ned', { til: version });
  const after = driver(folder, 'skema-op');
  check(
    `schema: a version ${version} database is brought to version 4 in one step, the chains whole`,
    after.skema === 4 &&
      isDeepStrictEqual(after.mangler, []) &&
      after.hel === true &&
      after.ny === 4 &&
      after.stadig === true,
    { before, after },
  );
  return [before, after];
}

export async function theSetupAndSchema() {
  const first = await Promise.all(Array.from({ length: 8 }, () => call('puls')));
  check(
    'setup: 8 parallel first requests answer',
    first.every(r => r.status === 200 && r.json?.ok === true),
    first.map(r => r.text),
  );
  check(
    'puls: pq and moduler',
    first.every(r => r.json?.pq === true && r.json?.moduler === true),
    first[0].json,
  );
  const keyFiles = fs.readdirSync(path.join(data, 'noegler'));
  check('setup: one key file', keyFiles.length === 1 && keyFiles[0] === 'master-1.key', keyFiles);
  const schema = driver(data, 'sql', {
    sql: "SELECT (SELECT COUNT(*) FROM meta WHERE k = 'schema') AS s, (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table') AS t",
  });
  check(
    'setup: one schema with every table',
    schema.raekker?.[0]?.s === 1 && schema.raekker?.[0]?.t === 16,
    schema,
  );
  const [, first1] = upgradeFrom(1);
  check(
    'schema: version 1 keeps the one open link the next line needs',
    first1.aabne === 1,
    first1,
  );
  const [before3, after3] = upgradeFrom(3);
  check(
    'schema: version 3 keeps its open links as they are',
    isDeepStrictEqual(before3.links, after3.links.slice(0, 3)),
    { before3, after3 },
  );
  hidesTheLogFromGuesses();
  const modes = [];
  const walk = dir => {
    modes.push([dir, fs.statSync(dir).mode & 0o777]);
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else modes.push([full, fs.statSync(full).mode & 0o777]);
    }
  };
  walk(data);
  check(
    'setup: folders 700, files 600',
    modes.every(([file, mode]) => mode === (fs.statSync(file).isDirectory() ? 0o700 : 0o600)),
    modes.map(([f, m]) => [path.relative(data, f), m.toString(8)]),
  );
  check('setup: no error in the server log', !/studio:/.test(serverLog), serverLog);

  shared.puls = await call('puls');
}

async function headersAndOriginsAreChecked() {
  check(
    'http: json headers',
    shared.puls.headers['content-type'] === 'application/json; charset=utf-8' &&
      /no-store/.test(shared.puls.headers['cache-control']) &&
      shared.puls.headers['x-content-type-options'] === 'nosniff',
    shared.puls.headers,
  );
  const put = await call('puls', { method: 'PUT' });
  check(
    'http: PUT is 405',
    put.status === 405 && (put.json === null || put.json.fejl === 'metode'),
    put.text,
  );
  check('http: route method must match', failure(await call('test-ekko'), 405, 'metode'));
  check('http: unknown h', failure(await call('finnes-ikke'), 404, 'mangler'));
  check('http: h with capitals', failure(await call('PULS'), 404, 'mangler'));
  check('http: h too short', failure(await call('p'), 404, 'mangler'));
  check('http: no h', failure(await request('x=1'), 404, 'mangler'));
  check('http: h as array', failure(await request('h[]=puls'), 404, 'mangler'));
  check(
    'http: missing Sec-Fetch-Site',
    failure(await call('puls', { headers: { 'Sec-Fetch-Site': null } }), 403, 'oprindelse'),
  );
  check(
    'http: wrong Sec-Fetch-Site',
    failure(await call('puls', { headers: { 'Sec-Fetch-Site': 'cross-site' } }), 403, 'oprindelse'),
  );
  check(
    'http: same-site is not enough',
    failure(await call('puls', { headers: { 'Sec-Fetch-Site': 'same-site' } }), 403, 'oprindelse'),
  );
  const echo = await call('test-ekko', { method: 'POST', body: { a: [1, { b: 'æø' }] } });
  check('http: a good POST', echo.status === 200 && echo.json?.ekko?.a?.[1]?.b === 'æø', echo.text);
  check(
    'http: missing Origin',
    failure(
      await call('test-ekko', { method: 'POST', body: {}, headers: { Origin: null } }),
      403,
      'oprindelse',
    ),
  );
  check(
    'http: wrong Origin',
    failure(
      await call('test-ekko', {
        method: 'POST',
        body: {},
        headers: { Origin: 'http://localhost:1' },
      }),
      403,
      'oprindelse',
    ),
  );
  check(
    'http: Origin before type',
    failure(
      await call('test-ekko', {
        method: 'POST',
        body: {},
        headers: { Origin: 'https://evil.example', 'Content-Type': 'text/plain' },
      }),
      403,
      'oprindelse',
    ),
  );
}

async function bodiesAreChecked() {
  check(
    'http: wrong type',
    failure(
      await call('test-ekko', {
        method: 'POST',
        body: '{}',
        headers: { 'Content-Type': 'text/plain' },
      }),
      415,
      'type',
    ),
  );
  check(
    'http: json lookalike type',
    failure(
      await call('test-ekko', {
        method: 'POST',
        body: '{}',
        headers: { 'Content-Type': 'application/jsonp' },
      }),
      415,
      'type',
    ),
  );
  check(
    'http: 65,536 bytes pass',
    (await call('test-ekko', { method: 'POST', body: filler(65536) })).status === 200,
  );
  check(
    'http: 65,537 bytes',
    failure(await call('test-ekko', { method: 'POST', body: filler(65537) }), 413, 'stor'),
  );
  check(
    'http: 8 levels pass',
    (await call('test-ekko', { method: 'POST', body: nest(8) })).status === 200,
  );
  check(
    'http: 9 levels',
    failure(await call('test-ekko', { method: 'POST', body: nest(9) }), 400, 'format'),
  );
  check(
    'http: array instead of object',
    failure(await call('test-ekko', { method: 'POST', body: '[1,2]' }), 400, 'format'),
  );
  check(
    'http: broken json',
    failure(await call('test-ekko', { method: 'POST', body: '{"a":' }), 400, 'format'),
  );
  const thrown = await call('test-kast');
  check(
    'http: exception is 500 server and nothing else',
    failure(thrown, 500, 'server'),
    thrown.text,
  );

  const made = php(path.join(ROOT, 'tests/support/studio/session.php'), ['--json'], {
    STUDIO_MODE: 'test',
    STUDIO_DATA: data,
    STUDIO_APP: path.join(site, 'app'),
  });
  shared.login = JSON.parse(made.stdout);
  const inside = await call('test-ind', { cookie: shared.login.cookie });
  check(
    'session: the cookie opens the session',
    inside.status === 200 &&
      inside.json.session.medlem === shared.login.medlem &&
      inside.json.session.udloeber > 0,
    inside.text,
  );
}

export async function httpIsStrict() {
  await headersAndOriginsAreChecked();
  await bodiesAreChecked();
}
