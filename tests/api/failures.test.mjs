import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createClient, needs } from '../support/api/endpoint.mjs';
import { emptyFolder, serve } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, begin, finish } = createSuite();

const CODE = 'c0de'.repeat(12);
const VISITOR = 'visitor_visitor_visito';
const BROWSER = { 'User-Agent': 'Mozilla/5.0 (Macintosh) Safari/605.1.15' };
const SERVER = { error: 'server' };

/** What each endpoint says when its database is broken. Counting and logging never trouble the page. */
const ENDPOINTS = [
  ['bedom.php', 'bedom', ({ get }) => get(), 500, SERVER],
  ['stem.php', 'stem', ({ get }) => get(), 500, SERVER],
  ['score.php', 'navne', ({ get }) => get(), 500, ''],
  ['nyhedsbrev.php', 'nyhed', ({ post }) => post({ action: 'afmeld', kode: CODE }), 500, SERVER],
  ['samtykke.php', 'samtykke', ({ post }) => post({ id: VISITOR, valg: 'ja', v: 1 }), 204, ''],
  ['stat.php', 'stat', ({ post }) => post({ side: 'forside', ny: true }, BROWSER), 204, ''],
];

const data = emptyFolder('failures');
for (const [, name] of ENDPOINTS)
  writeFileSync(path.join(data, `${name}.sqlite`), 'not a database '.repeat(100));
const lastExpiry = path.join(data, 'expiry.last');
writeFileSync(lastExpiry, String(Math.floor(Date.now() / 1000)));

let log = '';
const { address } = await serve({ env: { BMO_DATA: data }, onError: text => (log += text) });
const written = async () => {
  await sleep(100);
  const lines = log.split('\n').filter(line => line.includes('ostmedbolle: '));
  log = '';
  return lines;
};

for (const [endpoint, , ask, status, answer] of ENDPOINTS) {
  begin(endpoint);
  const got = await ask(createClient(address, endpoint));
  check(`answers ${status}`, got.status === status, got);
  check('says no more than it has to', JSON.stringify(got.data) === JSON.stringify(answer), got);
  const lines = await written();
  check('one line in the log', lines.length === 1, lines);
  check(
    'with the file and the reason',
    /PDOException in \w+\.php:\d+: .*not a database/.test(lines[0]),
    lines,
  );
  check(
    'and nothing about the visitor',
    ![CODE, VISITOR, 'Safari', '127.0.0.1'].some(text => lines.join().includes(text)),
    lines,
  );
}

begin('the link in a mail');
const link = await fetch(`${address}/api/nyhedsbrev.php?bekraeft=${CODE}`);
const page = await link.text();
check('answers with a page', link.status === 500 && page.includes('<h1>Det gik ikke</h1>'), page);
check('and one line in the log', (await written()).length === 1);

begin('a refusal');
const refused = await createClient(address, 'bedom.php').post({ action: 'something' });
check('is not a failure', refused.status === 400 && !(await written()).length, refused);

begin('deleting what is too old');
writeFileSync(lastExpiry, '0');
const lists = await createClient(address, 'steder.php').get();
check('does not trouble the visitor', lists.status === 204, lists);
const tried = await written();
check('tries every file and logs each', tried.length === 4, tried);

finish();
