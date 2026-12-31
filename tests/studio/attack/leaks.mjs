import { answers, brief, check, refused, secrets, serverLog, shared } from './common.mjs';

export async function whatLeaks() {
  check(
    'session: older than 12 hours is 401',
    refused(shared.oldRead, 401, 'ind'),
    brief(shared.oldRead),
  );

  const apiErrors = answers.filter(
    r => r.target.startsWith('/api.php?') && ['GET', 'POST'].includes(r.method) && r.status >= 400,
  );
  const shapeBad = apiErrors.filter(r => {
    const keys = r.json ? Object.keys(r.json) : null;
    return (
      !keys ||
      r.json.ok !== false ||
      typeof r.json.fejl !== 'string' ||
      keys.some(k => !['ok', 'fejl', 'felt', 'vent', 'handling'].includes(k))
    );
  });
  check(
    'answers: every API error is {ok:false,fejl} and nothing else',
    shapeBad.length === 0,
    shapeBad.slice(0, 3).map(brief),
  );
  const leak =
    /\/Users\/|\/home\/|\/private\/|\/var\/folders|\.php\b|Stack trace|#0 |SQLSTATE|PDO|sqlite|Fatal error|Warning:|Notice:|Deprecated:|on line \d+|PHP\/\d|PHP \d|X-Powered/i;
  const leaking = answers.filter(r => r.status >= 400 && leak.test(r.text));
  check(
    `answers: no path, stack, SQL or version in ${answers.filter(r => r.status >= 400).length} error bodies`,
    leaking.length === 0,
    leaking.slice(0, 3).map(r => `${r.target} ${brief(r)}`),
  );
  check(
    'answers: no X-Powered-By on any answer',
    answers.every(r => !r.headers['x-powered-by']),
  );
  check(
    'answers: Cache-Control no-store on every API answer',
    answers
      .filter(r => r.target.startsWith('/api.php'))
      .every(r => /no-store/.test(r.headers['cache-control'] ?? '')),
  );
  const sent = answers.map(r => r.text).join('\n');
  const echoed = [...secrets]
    .filter(value => value && sent.includes(value))
    .map(value => [...secrets].indexOf(value));
  check('answers: no session cookie or invite code echoed in a body', echoed.length === 0, echoed);
  const unexpected = serverLog.filter(text => !/RuntimeException: segl/.test(text));
  check(
    'server: the swapped seal is logged as a refusal',
    serverLog.some(text => /RuntimeException: segl/.test(text)),
  );
  check('server: no other error in the log', unexpected.length === 0, unexpected.slice(0, 3));
}
