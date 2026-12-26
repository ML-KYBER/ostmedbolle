import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { cases, expectations, finish, record, same } from './common.mjs';
import { registrationCases } from './what-a-new-passkey-must-prove.mjs';
import { signInCases } from './what-a-sign-in-must-prove.mjs';
import { cborCases } from './bytes-that-are-not-cbor.mjs';
import { librarySourceCases } from './the-library-does-nothing-else.mjs';

const runner = join(ROOT, 'tests/support/studio/webauthn-run.php');

function judge(verdict) {
  const expected = expectations.get(verdict.name);
  const fn = cases.find(item => item.name === verdict.name).fn;
  const errorClass = fn === 'cbor' ? 'CborError' : 'WebAuthnError';
  if (typeof expected === 'function') {
    record(verdict.name, verdict.ok ? expected(verdict.result) : [`refused with ${verdict.code}`]);
  } else if (expected === 'ok') {
    record(verdict.name, verdict.ok ? [] : [`refused with ${verdict.code} (${verdict.class})`]);
  } else if (fn === 'cbor' && verdict.ok) {
    record(verdict.name, same('diagnostic', verdict.result.diagnostic, expected));
  } else if (verdict.ok) {
    record(verdict.name, [`passed, wanted ${expected}`]);
  } else {
    record(verdict.name, [
      ...same('code', verdict.code, expected),
      ...same('class', verdict.class, errorClass),
    ]);
  }
}

registrationCases();
signInCases();
cborCases();
librarySourceCases();

const run = spawnSync(
  'php',
  ['-d', 'display_errors=stderr', '-d', 'error_reporting=-1', '-d', 'log_errors=0', runner],
  { input: JSON.stringify({ cases }), encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
);
record('runner exits cleanly', run.status === 0 ? [] : [`status ${run.status}`]);
record('runner writes nothing to stderr', run.stderr === '' ? [] : [run.stderr.slice(0, 400)]);

const verdicts = run.status === 0 ? JSON.parse(run.stdout) : [];
record('runner answers every case', same('verdicts', verdicts.length, cases.length));

for (const verdict of verdicts) judge(verdict);

finish();
