import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createClient, needs } from '../support/api/endpoint.mjs';
import { inDatabase, rowsOf } from '../support/database.mjs';
import { emptyFolder, serve } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, begin, finish } = createSuite();

const many = (count, make) => Array.from({ length: count }, (_, i) => make(i));

const openSite = async name => {
  const data = emptyFolder(name);
  let log = '';
  const onError = text => (log += text);
  const { address } = await serve({ env: { BMO_DATA: data }, workers: 8, onError });
  return {
    data,
    ask: endpoint => createClient(address, endpoint).get(),
    failures: () => log.split('\n').filter(line => line.includes('ostmedbolle: ')),
  };
};

/** Whether the text can be read in the files of a database, deleted or not. */
const canBeRead = (data, name, text) =>
  readdirSync(data)
    .filter(file => file.startsWith(`${name}.sqlite`))
    .some(file => readFileSync(path.join(data, file)).includes(text));

const cleansTheFileOnce = async () => {
  begin('a file from before');
  const { data, ask, failures } = await openSite('lifetimes-file');
  await ask('score.php');
  const add = (db, from, count) => {
    const insert = db.prepare(
      'INSERT INTO navne (fold, navn, kode, oprettet, sidst) VALUES (?, ?, ?, 1, 1)',
    );
    for (let i = from; i < from + count; i++) insert.run(`fold${i}`, `Kendt${i}x`, 'k');
  };
  inDatabase(data, 'navne', db => {
    db.exec('PRAGMA secure_delete = OFF; PRAGMA application_id = 0; BEGIN');
    add(db, 0, 5000);
    db.exec("DELETE FROM navne WHERE fold <> 'fold7'; COMMIT");
  });
  check('holds what was deleted', canBeRead(data, 'navne', 'Kendt4321x'));

  const answers = await Promise.all(many(16, () => ask('score.php')));
  check(
    '16 at the same time get their answer',
    answers.every(({ status }) => status === 200),
    answers.map(({ status }) => status),
  );
  check('nothing went wrong', failures().length === 0, failures());
  check('what was deleted is gone', !canBeRead(data, 'navne', 'Kendt4321x'));
  const kept = rowsOf(data, 'navne', 'SELECT navn FROM navne');
  check('what was not deleted is still there', kept.length === 1 && kept[0].navn === 'Kendt7x');
  check(
    'the file is marked',
    rowsOf(data, 'navne', 'PRAGMA application_id')[0].application_id === 1,
  );
};

await cleansTheFileOnce();
finish();
