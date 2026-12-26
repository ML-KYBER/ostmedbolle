import fs from 'node:fs';
import path from 'node:path';
import { startStudio, studioBuild, portFreed } from '../../support/studio-server.mjs';
import {
  check,
  data,
  ed,
  memberA,
  memberB,
  memberStale,
  ml,
  phpRun,
  port,
  routes,
  serverLog,
  site,
  sql,
  suite,
  table,
} from './common.mjs';
import { wrongMethodAndOrigin, wrongPathAndFormat } from './wrong-method-origin-or-path.mjs';
import {
  extraAndDoubledFields,
  injectedText,
  strangeParameters,
} from './input-that-tries-to-get-in.mjs';
import { guessedInvites, stolenAndOldCookies } from './invites-and-cookies.mjs';
import { changedSealedValues, forgedPublications } from './changed-data-is-noticed.mjs';
import { whatLeaks } from './nothing-leaks.mjs';

const build = studioBuild();

const started = Date.now();

const { finish } = suite;

const appFolder = path.join(build, 'app');

delete site.env.STUDIO_TEST_STOP;

sql('UPDATE session SET trin = trin - 400 WHERE medlem = ?', [memberStale.medlem]);

const edPublic = Buffer.from(ed.publicKey.export({ format: 'jwk' }).x, 'base64url').toString(
  'base64url',
);

const mlPublic = ml.publicKey.export({ format: 'raw-public' }).toString('base64url');

phpRun(
  "tx(static function () { db_run('INSERT INTO hold (nr, ed, ml, medlem, oprettet) VALUES (1, ?, ?, ?, ?)', [seal('hold', 'ed', '1', $GLOBALS['argv'][1]), seal('hold', 'ml', '1', $GLOBALS['argv'][2]), $GLOBALS['argv'][3], now()]); foreach (array_slice($GLOBALS['argv'], 4) as $p) { db_run('INSERT INTO e2e (passkey, x, k, sk, hold, hold_nr, oprettet) VALUES (?, ?, ?, ?, ?, 1, ?)', [$p, seal('e2e', 'x', $p, b64u(random_bytes(32))), seal('e2e', 'k', $p, b64u(random_bytes(1568))), seal('e2e', 'sk', $p, b64u(random_bytes(125))), seal('e2e', 'hold', $p, b64u(random_bytes(1661))), now()]); } }); echo '1';",
  [edPublic, mlPublic, memberA.medlem, memberA.passkey, memberB.passkey, memberStale.passkey],
);

const logServer = chunk => {
  for (const text of String(chunk).split('\n'))
    if (/studio:|Fatal|Warning|Notice|Deprecated|Uncaught/.test(text))
      serverLog.push(text.slice(0, 300));
};

const server = await startStudio({
  port,
  data,
  env: { STUDIO_TEST: '1', STUDIO_NODE: process.execPath },
  onError: logServer,
});

for (const file of fs
  .readdirSync(path.join(appFolder, 'actions'))
  .filter(f => f.endsWith('.php'))) {
  const source = fs.readFileSync(path.join(appFolder, 'actions', file), 'utf8');
  const pattern = /^ {4}'([a-z-]{2,24})' => (open|member|stepup)_route\(\s*'(GET|POST)'/gm;
  const needs = { open: null, member: 'session', stepup: 'stepup' };
  for (const m of source.matchAll(pattern))
    routes.push({ h: m[1], method: m[3], needs: needs[m[2]], file });
}

try {
  await wrongMethodAndOrigin();
  await wrongPathAndFormat();
  await extraAndDoubledFields();
  await injectedText();
  await guessedInvites();
  await stolenAndOldCookies();
  await changedSealedValues();
  await forgedPublications();
  await strangeParameters();
  await whatLeaks();
} finally {
  await server.close();
}

check('port: free again', await portFreed(port));

if (process.env.STUDIO_ATTACK_TABLE === '1')
  for (const [group, row] of table) console.log(`${group}: ok ${row.ok}, fail ${row.fail}`);

console.log(`time ${Math.round((Date.now() - started) / 1000)} s`);

finish();
