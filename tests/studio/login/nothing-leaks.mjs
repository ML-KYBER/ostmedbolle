import { check, shared } from './common.mjs';

export async function nothingLeaks() {
  check(
    'PRF bytes were captured in the page',
    shared.record.prf.length >= 3,
    shared.record.prf.length,
  );
  const forms = shared.record.prf.flatMap(hex => {
    const bytes = Buffer.from(hex, 'hex');
    return [
      hex,
      bytes.toString('base64url'),
      bytes.toString('base64'),
      Array.from(bytes.subarray(0, 8)).join(','),
    ];
  });
  const leaks = shared.record.bodies.filter(body => forms.some(form => body.includes(form)));
  check(
    'no request body holds the PRF bytes',
    shared.record.bodies.length > 20 && leaks.length === 0,
    leaks.length,
  );
  check(
    'no policy or Trusted Types violation',
    shared.record.violations.length === 0,
    shared.record.violations.join(' | '),
  );
  const mine = shared.record.errors.filter(error =>
    /sign-in|api-client|passkey|base64url/.test(error),
  );
  check('no page error from the sign-in modules', mine.length === 0, mine.join(' | '));
  const policy = shared.record.console.filter(text =>
    /Content Security Policy|Trusted Type/i.test(text),
  );
  check('no policy errors in the console', policy.length === 0, policy.join(' | '));
  if (shared.record.errors.length > mine.length) {
    console.log(
      `note: page errors from other modules: ${shared.record.errors.length - mine.length}`,
    );
  }

  const chain = shared.cli('logbog', 'tjek');
  check('logbog: the chain verifies', chain.code === 0, chain.out);
  const lines = shared.cli('logbog', 'vis', '200').out;
  for (const kind of ['opret', 'ind', 'trin', 'ud', 'afvist']) {
    check(
      `logbog: has ${kind} lines`,
      new RegExp(`^\\s*\\d+\\s+\\S+ \\S+\\s+${kind}\\s`, 'm').test(lines),
    );
  }
}
