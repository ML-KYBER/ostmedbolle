import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { TESTS } from '../support/paths.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

const HARNESS = pathToFileURL(path.join(TESTS, 'support/suite.mjs')).href;

/** Runs a few lines as a suite of their own. */
const run = lines => {
  const script = `const { createSuite, skip } = await import('${HARNESS}');
    const { check, finish } = createSuite();
    ${lines}`;
  const { status, stdout } = spawnSync('node', ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    env: { ...process.env, NODE_TEST_CONTEXT: undefined },
  });
  return { status, stdout };
};

const ends = [
  ['a suite that finishes', "check('a', true); finish();", 0],
  ['a suite with a failed check', "check('a', false); finish();", 1],
  [
    'a wait that never ends',
    "(async () => { await new Promise(() => {}); check('lost', false); finish(); })();",
    1,
  ],
  ['a script that stops short of finish()', "check('a', true);", 1],
  ['an exit with 0 before finish()', "check('a', true); process.exit(0);", 1],
];

for (const [name, lines, wanted] of ends) {
  const { status, stdout } = run(lines);
  check(`${name} exits with ${wanted}`, status === wanted, `${status} ${stdout}`);
}
const { stdout } = run("check('a', true);");
check('and says why', stdout.includes('FAIL the suite ended before finish()'), stdout);

const skipped = run("await skip('rules', 'needs Apache');");
check(
  'a skipped suite is reported as skipped, with its reason',
  skipped.status === 0 &&
    skipped.stdout.includes('needs Apache') &&
    /skipped 1/.test(skipped.stdout),
  skipped,
);

finish();
