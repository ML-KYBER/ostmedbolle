import { postJson, startChallenge } from '../../site/assets/js/core/proof-of-work.js';
import { scoreApi } from '../../site/assets/js/scores/api.js';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

const answerWith = (body, status = 200) => {
  globalThis.fetch = async () => new Response(body, { status });
};

const outcome = promise =>
  promise.then(
    data => ({ data }),
    error => ({ error }),
  );

const NOT_ANSWERS = [
  ['a page about maintenance', '<!doctype html><title>Vi er straks tilbage</title>'],
  ['an answer that was cut off', '{"ok":true,"nav'],
  ['an empty answer', ''],
  ['null', 'null'],
];

for (const [name, body] of NOT_ANSWERS) {
  answerWith(body);
  const posted = await outcome(postJson({ action: 'afmeld' }, '/api/nyhedsbrev.php'));
  check(`${name} is a failed request`, posted.error?.code === 'net', posted);
  const scored = await outcome(scoreApi({ action: 'chunk' }));
  check(`${name} is not an answer about a score`, scored.error && !scored.error.code, scored);
  const started = await outcome(startChallenge('/api/bedom.php'));
  check(`${name} is not a sum to solve`, started.error?.code === 'net', started);
}

const DONE = {
  slip: { ok: true, navne: [] },
  navne: { navne: ['Kaj'] },
  submit: { day: [], all: [], rank: null, score: 7 },
};
for (const [action, done] of Object.entries(DONE)) {
  answerWith('{}');
  const empty = await outcome(scoreApi({ action }));
  check(`${action}: an object without the answer is a failure`, empty.error, empty);
  answerWith(JSON.stringify(done));
  const good = await outcome(scoreApi({ action }));
  check(`${action}: the server's own answer is read`, good.data, good.error?.message);
}

const deleted = answer => answer.ok === true;
answerWith('{}');
const empty = await outcome(postJson({}, '/api/nyhedsbrev.php', deleted));
check('an object without what was asked for is a failure', empty.error?.code === 'net', empty);
answerWith('{"ok":true}');
const good = await outcome(postJson({}, '/api/nyhedsbrev.php', deleted));
check('the answer that was asked for is handed on', good.data?.ok === true, good);

answerWith('{"error":"rate"}', 429);
const refused = [await outcome(postJson({}, '/api/stem.php')), await outcome(scoreApi({}))];
check(
  'a refusal keeps its code',
  refused.every(({ error }) => error?.code === 'rate'),
  refused.map(({ error }) => error?.code),
);

finish();
