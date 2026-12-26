import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { foldName, validName } from '../../site/assets/js/scores/name-rules.js';
import { needs } from '../support/api/endpoint.mjs';
import { TESTS } from '../support/paths.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, finish } = createSuite();

const examples = JSON.parse(readFileSync(path.join(TESTS, 'fixtures/name-rules.json'), 'utf8'));
const answers = {
  browser: {
    fold: examples.fold.map(([input]) => foldName(input)),
    valid: examples.valid.map(([input]) => validName(input)),
  },
  server: JSON.parse(
    execFileSync('php', [path.join(TESTS, 'support/api/name-rules.php')], { encoding: 'utf8' }),
  ),
};

for (const [side, { fold, valid }] of Object.entries(answers)) {
  for (const [i, [input, expected]] of examples.fold.entries())
    check(`${side} folds ${JSON.stringify(input)}`, fold[i] === expected, fold[i]);
  for (const [i, [input, expected]] of examples.valid.entries())
    check(`${side} on ${JSON.stringify(input)}`, valid[i] === expected, valid[i]);
}

finish();
