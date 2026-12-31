import fs from 'node:fs';
import path from 'node:path';
import { emptyFolder } from '../../support/server.mjs';
import { startStudio, studioCopy } from '../../support/studio/server.mjs';
import { createStudioClient } from '../../support/studio/client.mjs';
import { poll } from '../../support/studio/suite.mjs';
import { check, driver, failure } from './common.mjs';

const THROWS = `<?php
return ['test-kast' => open_route('GET', null, static function (): array {
    throw new RuntimeException('the reason');
})];
`;

/** A Studio that takes itself for the real one, so nothing here is only true in a test. */
function realStudio() {
  const site = studioCopy();
  const config = path.join(site, 'app/config.php');
  const text = fs.readFileSync(config, 'utf8');
  const real = text.replace(
    "return PHP_SAPI === 'cli-server' && getenv('STUDIO_MODE') === 'test';",
    'return false;',
  );
  check('faults: the copy is no test any more', real !== text);
  fs.writeFileSync(config, real);
  return site;
}

async function answerAndLog(site, query) {
  let log = '';
  const server = await startStudio({ build: site, onError: chunk => (log += chunk) });
  const answer = await createStudioClient(server.port).request(query, { cookie: 'a-secret' });
  await poll(() => log.includes('studio: '), 2000);
  await server.close();
  const lines = log.split('\n').filter(line => line.includes('studio: '));
  return { answer, lines: lines.map(line => line.replace(/^.*?studio: /, '')) };
}

async function theServerLogsWhatWentWrong() {
  const site = realStudio();
  fs.writeFileSync(path.join(site, 'app/actions/zz-test.php'), THROWS);
  const { answer, lines } = await answerAndLog(site, 'h=test-kast&navn=Jens');
  check('faults: the answer says nothing', failure(answer, 500, 'server'), answer.text);
  check(
    'faults: the log has the kind, the reason, the file and the line, and nothing else',
    lines.length === 1 && lines[0] === 'RuntimeException: the reason (zz-test.php:3)',
    lines,
  );
}

async function aBrokenFileIsAFault() {
  const site = realStudio();
  fs.writeFileSync(path.join(site, 'app/actions/zz-test.php'), "<?php\nreturn ['kaputt' => [\n");
  const { answer, lines } = await answerAndLog(site, 'h=puls');
  check('faults: a broken file is no missing action', failure(answer, 500, 'server'), answer.text);
  check('faults: the log names the file', lines[0]?.endsWith('(zz-test.php:3)'), lines);
}

function aBrokenKeySaysWhatIsWrong() {
  const folder = emptyFolder('studio-core-noegle');
  fs.mkdirSync(path.join(folder, 'noegler'), { mode: 0o700 });
  fs.writeFileSync(path.join(folder, 'noegler/master-1.key'), 'abc123');
  const { driverFejl = '' } = driver(folder, 'sql', { sql: 'SELECT 1' });
  check(
    'faults: a broken key file is named, its content is not',
    driverFejl.includes('master-1.key does not hold 64 hex digits') &&
      !driverFejl.includes('abc123'),
    driverFejl,
  );
}

export async function faultsAreLogged() {
  await theServerLogsWhatWentWrong();
  await aBrokenFileIsAFault();
  aBrokenKeySaysWhatIsWrong();
}
