import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createClient, isRefused } from '../support/api/endpoint.mjs';
import { openScores } from '../support/api/score-runs.mjs';
import { rowsOf } from '../support/database.mjs';
import { emptyFolder, serve } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

const KEY = 'ABCDEFGHJKLMNPQR';
const NODE = `'${process.execPath}' "$@"`;

/** The score endpoint with a stand-in for Node that writes down when a replay starts and ends. */
const openCounted = async (name, replay = NODE) => {
  const site = await openScores(name);
  const folder = emptyFolder(`${name}-node`);
  const log = path.join(folder, 'log');
  const node = path.join(folder, 'node');
  writeFileSync(node, `#!/bin/sh\necho start >> '${log}'\n${replay}\necho end >> '${log}'\n`);
  chmodSync(node, 0o755);
  const { address } = await serve({ env: { BMO_DATA: site.data, BMO_NODE: node }, workers: 12 });
  const client = createClient(address, 'score.php');
  return {
    ...site,
    submit: (token, kode = KEY) =>
      client.post({ action: 'submit', game: 'ost', token, name: 'KAT', kode }),
    finished: async () => {
      const { token, run } = await site.newRun();
      return { score: run.score, token: (await site.stream('ost', token, run.chunks)).token };
    },
    replays: () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []),
    runs: (sql, ...values) => rowsOf(site.data, 'spil', sql, ...values),
  };
};

const limitsBeforeTheReplay = async () => {
  const { submit, finished, replays, runs } = await openCounted('score-limit');
  const run = await finished();
  const claimed = Math.floor(Date.now() / 1000) - 60;
  runs(
    `INSERT INTO runs
     SELECT 'spent' || i, game, ip, head, seq, tick, last, lag, paused, pauses, 0, flaw, 1, ?, made
     FROM runs, (
       WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 120) SELECT i FROM n
     )`,
    claimed,
  );
  const limited = await submit(run.token);
  check('120 replays in ten minutes is the limit', isRefused(limited, 429, 'rate'), limited);
  check('and nothing was replayed to find out', replays().length === 0, replays());
  runs("UPDATE runs SET used = ? WHERE nonce LIKE 'spent%'", claimed - 600);
  const saved = await submit(run.token);
  check('ten minutes later the score is saved', saved.data.score === run.score, saved);
};

const spendsARefusedRun = async () => {
  const { submit, replays, sendPart, start } = await openCounted('score-spent');
  const { token } = await start('ost');
  await sendPart('ost', token, 0, { end: 0, ev: [] }, { done: 1 });
  const refused = await submit(token);
  check('a run that does not hold is refused', isRefused(refused, 400, 'score'), refused);
  const again = await submit(token);
  check('and is not replayed again', isRefused(again, 400, 'token'), again);
  check('one replay for two attempts', replays().join() === 'start,end', replays());
};

const stopsAReplayThatTakesTooLong = async () => {
  const { submit, finished, replays } = await openCounted('score-long', 'exec sleep 60');
  const { token } = await finished();
  const long = await submit(token);
  check('a replay that does not end is stopped', isRefused(long, 400, 'lang'), long);
  const again = await submit(token);
  check('and its run is not given back', isRefused(again, 400, 'token'), again);
  check('so it ran once', replays().join() === 'start', replays());
};

const replaysAFewAtATime = async () => {
  const { submit, finished, replays } = await openCounted('score-slots', `sleep 0.3\n${NODE}`);
  const ready = [];
  for (let i = 0; i < 8; i++) ready.push(await finished());
  const saved = await Promise.all(ready.map(({ token }) => submit(token)));
  check(
    'eight at the same time are all saved',
    saved.every(({ data }, i) => data.score === ready[i].score),
    saved.map(({ status }) => status),
  );
  let running = 0;
  const most = Math.max(...replays().map(line => (running += line === 'start' ? 1 : -1)));
  check('four at a time', replays().length === 16 && most <= 4, { most, lines: replays() });
};

await Promise.all([
  limitsBeforeTheReplay(),
  spendsARefusedRun(),
  stopsAReplayThatTakesTooLong(),
  replaysAFewAtATime(),
]);
finish();
