import { spawnSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { needs } from '../support/api/endpoint.mjs';
import { SITE } from '../support/paths.mjs';
import { emptyFolder, serve } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, begin, finish } = createSuite();

const GUARD = path.join(SITE, 'api/lib/guard.php');
const endpoints = globSync('api/*.php', { cwd: SITE }).sort();

const startsWithGuard = () => {
  for (const file of endpoints) {
    const first = /require[^;]*;/.exec(readFileSync(path.join(SITE, file), 'utf8'))?.[0];
    check(`${file} requires the guard first`, first?.includes('/lib/guard.php'), first);
  }
};

const onTheBuiltInServer = async (mode, allowed) => {
  begin(`built-in server, BMO_MODE ${mode}`);
  let log = '';
  const { address } = await serve({
    env: { BMO_DATA: emptyFolder('mode'), BMO_MODE: mode },
    onError: text => (log += text),
  });
  for (const file of endpoints) {
    const answer = await fetch(`${address}/${file}`);
    const body = await answer.text();
    if (allowed) check(`${file} runs`, answer.status !== 500, answer.status);
    else check(`${file} answers 500 and nothing`, answer.status === 500 && body === '', body);
  }
  const lines = log.split('\n').filter(line => line.includes('BMO_MODE'));
  check('one line a request', lines.length === (allowed ? 0 : endpoints.length), lines);
};

const run = (code, mode) =>
  spawnSync('php', ['-r', `require $argv[1]; ${code}`, '--', GUARD], {
    env: { ...process.env, BMO_MODE: mode },
    encoding: 'utf8',
  });

const onAnotherServer = () => {
  begin('another server');
  for (const [mode, allowed] of [
    [undefined, true],
    ['production', true],
    ['test', false],
    ['Production', false],
  ]) {
    const { stdout, stderr } = run('echo "ran";', mode);
    check(`BMO_MODE ${mode}`, stdout.includes('ran') === allowed, stdout + stderr);
  }
};

// No older PHP is here, so this hands the comparison its number; parsing on one is not covered.
const onAnOldPhp = () => {
  begin('PHP version');
  const old = run('refuse_old_php(80499, "8.4.99"); echo "ran";');
  check('8.4 is refused', !old.stdout.includes('ran'), old.stdout);
  check('the line names both versions', /8\.4\.99 found, 8\.5/.test(old.stderr + old.stdout));
  const enough = run('refuse_old_php(80500, "8.5.0"); echo "ran";');
  check('8.5 runs', enough.stdout.includes('ran'), enough.stderr);
};

startsWithGuard();
await onTheBuiltInServer('test', true);
for (const mode of [undefined, 'production', 'Test']) await onTheBuiltInServer(mode, false);
onAnotherServer();
onAnOldPhp();
finish();
