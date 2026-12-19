import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { foldName, validName } from '../site/assets/js/navn.js';

const here = dirname(fileURLToPath(import.meta.url));
const vectors = JSON.parse(readFileSync(join(here, 'navn-vektorer.json'), 'utf8'));
let failures = 0;
let passed = 0;
const check = (ok, label) => {
  if (ok) passed++;
  else {
    failures++;
    console.log(`FAIL ${label}`);
  }
};

for (const [input, expected] of vectors.fold)
  check(
    foldName(input) === expected,
    `js fold ${JSON.stringify(input)} -> ${foldName(input)}, want ${expected}`,
  );
for (const [input, expected] of vectors.valid)
  check(validName(input) === expected, `js valid ${JSON.stringify(input)} want ${expected}`);

const phpRunner = join(here, 'navn_vektorer.php');
const php = spawnSync('php', [phpRunner], { encoding: 'utf8' });
if (php.status === 0) {
  const lines = php.stdout.trim().split('\n');
  const last = lines[lines.length - 1];
  const match = /ok (\d+), fail (\d+)/.exec(last);
  check(Boolean(match) && match[2] === '0', `php: ${last}`);
  if (match) passed += Number(match[1]);
  for (const line of lines.slice(0, -1)) console.log(line);
} else {
  check(false, `php runner failed: ${(php.stdout + php.stderr).trim().slice(0, 300)}`);
}

console.log(`ok ${passed}, fail ${failures}`);
process.exit(failures ? 1 : 0);
