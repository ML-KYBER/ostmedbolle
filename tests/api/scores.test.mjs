import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { rowsOf } from '../support/database.mjs';
import { openScores, playGame } from '../support/api/score-runs.mjs';
import { createClient } from '../support/api/endpoint.mjs';
import { TESTS } from '../support/paths.mjs';
import { serve } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

const KEY = 'ABCDEFGHJKLMNPQR';
const TICKS_PER_SECOND = 240;
const milliseconds = ticks => (ticks / TICKS_PER_SECOND) * 1000;

const site = await openScores('scores');
const { data, post, later, start, sendPart, stream, newRun } = site;

const spil = (sql, ...values) => rowsOf(data, 'spil', sql, ...values);
const nonce = token => token.split('.')[1];

const storedParts = token =>
  spil('SELECT COUNT(*) AS n FROM chunks WHERE nonce = ?', nonce(token))[0].n;

const submit = (game, token, name = 'KAT') => site.submit(game, token, name, KEY);
const error = answer => answer.data.error;
const refusedAs = (answer, code) => error(answer) === code;

/** A bot game that lasts long enough to be interrupted. */
const longerRun = async () => {
  for (;;) {
    const game = await newRun('ost', 'bot');
    const seconds = game.run.end / TICKS_PER_SECOND;
    if (seconds > 5 && seconds < 20) return game;
  }
};

const savesAnHonestGame = async () => {
  const { token, run } = await newRun();
  check('a bot game of ost ends with at least one point', run.over && run.score >= 1, run.score);
  const sent = await stream('ost', token, run.chunks);
  check('honest chunks accepted', sent.status === 200, sent);
  const saved = await site.submit('ost', sent.token, 'KAT', KEY, { score: 999999 });
  check(
    'sent score 999999 ignored, server replay saved',
    saved.status === 200 && saved.data.score === run.score,
    saved,
  );
  check(
    'board shows the replayed score',
    saved.data.day?.some(entry => entry.n === 'KAT' && entry.s === run.score),
    saved.data,
  );
  const twice = await submit('ost', sent.token, 'HUN');
  check('same run twice refused', twice.status === 400 && refusedAs(twice, 'token'), twice);
};

const savesAGameOfFlugt = async () => {
  const { token, run } = await newRun('flugt', 'bot');
  check('a bot game of flugt ends with at least one metre', run.over && run.score >= 1, run.score);
  const sent = await stream('flugt', token, run.chunks);
  check('honest flugt chunks accepted', sent.status === 200, sent);
  const saved = await site.submit('flugt', sent.token, 'KAT', KEY, { score: 999999 });
  check(
    'flugt saved with the replayed score',
    saved.status === 200 && saved.data.score === run.score,
    saved,
  );
};

const refusesAGameFasterThanTheClock = async () => {
  const { token } = await newRun();
  let answer;
  for (let seq = 0; seq < 6; seq++) {
    answer = await sendPart('ost', token, seq, { end: (seq + 1) * TICKS_PER_SECOND, ev: [] });
    if (answer.status !== 200) break;
  }
  check('game played faster than the clock refused', refusedAs(answer, 'hurtig'), answer);
  const saved = await submit('ost', token);
  check('and not saved', refusedAs(saved, 'hurtig'), saved);
};

const forgivesAShortSleep = async () => {
  const game = await longerRun();
  const [opening, ...rest] = game.run.chunks;
  const still = { end: opening.end, ev: [] };
  await sendPart('ost', game.token, 0, opening);
  let token = later(game.token, 'ost', milliseconds(opening.end));
  await sendPart('ost', token, 1, still, { p: 1 });
  token = later(token, 'ost', 5000);
  await sendPart('ost', token, 2, still);
  // The server hears of the resume 4.5 s after the game went on.
  let passed = 4500;
  for (const [i, part] of rest.entries()) {
    const due = milliseconds(part.end - opening.end);
    token = later(token, 'ost', Math.max(0, due - passed));
    passed = Math.max(passed, due);
    await sendPart('ost', token, i + 3, part, i === rest.length - 1 ? { done: 1 } : {});
  }
  const saved = await submit('ost', token);
  check(
    'score after a resume delivered 4.5 s late saved',
    saved.data.score === game.run.score,
    saved,
  );
};

const judgesLateParts = async () => {
  const slow = await start('ost');
  const stalled = await longerRun();
  const frozen = await longerRun();
  const quiet = end => ({ end, ev: [] });
  await sendPart('ost', slow.token, 0, quiet(240));
  await sendPart('ost', stalled.token, 0, stalled.run.chunks[0]);
  await sendPart('ost', frozen.token, 0, frozen.run.chunks[0]);
  const held = Math.max(32500, milliseconds(stalled.run.end) + 1000);
  slow.token = later(slow.token, 'ost', held);
  stalled.token = later(stalled.token, 'ost', held);
  frozen.token = later(frozen.token, 'ost', held);

  const once = await sendPart('ost', slow.token, 1, quiet(480));
  check('one late chunk is not judged yet', once.status === 200, once);

  let burst;
  const parts = stalled.run.chunks;
  for (const [seq, part] of parts.entries()) {
    const more = seq === parts.length - 1 ? { done: 1 } : {};
    burst = await sendPart('ost', stalled.token, seq, part, more);
    if (burst.status !== 200) break;
  }
  check(
    'chunks held back by the network for half a minute accepted in one go',
    burst.status === 200,
    burst,
  );
  const saved = await submit('ost', stalled.token);
  check('score after a stalled network saved', saved.data.score === stalled.run.score, saved);

  const [, second, ...rest] = frozen.run.chunks;
  await sendPart('ost', frozen.token, 1, second);
  await sendPart('ost', frozen.token, 2, quiet(second.end), { p: 1 });
  await sendPart('ost', frozen.token, 3, quiet(second.end));
  for (const [i, part] of rest.entries())
    await sendPart('ost', frozen.token, i + 4, part, i === rest.length - 1 ? { done: 1 } : {});
  const woken = await submit('ost', frozen.token);
  check(
    'score after a phone slept in the middle of a game saved',
    woken.data.score === frozen.run.score,
    woken,
  );

  slow.token = later(slow.token, 'ost', 1000);
  const behind = await sendPart('ost', slow.token, 2, quiet(720));
  check('slow motion (over 30 s behind the clock) refused', refusedAs(behind, 'sen'), behind);
  check('a refused run keeps no chunks', storedParts(slow.token) === 0);
  const after = await sendPart('ost', slow.token, 3, quiet(960));
  check(
    'nothing is stored after a refusal',
    refusedAs(after, 'sen') && storedParts(slow.token) === 0,
    after,
  );
};

/** A script can wait, work out a perfect game from the seed and send it all at once. */
const refusesAGamePlannedAhead = async () => {
  let seq;
  let end;
  let token;
  const send = more => sendPart('ost', token, seq++, { end, ev: [] }, more);
  const playAtOnce = async seconds => {
    let answer;
    for (const last = end + seconds * TICKS_PER_SECOND; end < last;) {
      end += 2 * TICKS_PER_SECOND;
      answer = await send();
      if (answer.status !== 200) break;
    }
    return answer;
  };
  const wait = seconds => {
    token = later(token, 'ost', seconds * 1000);
  };
  const begin = async () => {
    [seq, end] = [0, 0];
    ({ token } = await start('ost'));
    await send({ p: 1 });
    wait(120);
    await send();
  };

  await begin();
  const planned = await playAtOnce(60);
  check(
    'a minute of play sent in one go after a pause refused',
    refusedAs(planned, 'hurtig') && end === 32 * TICKS_PER_SECOND,
    { planned, end },
  );

  await begin();
  const caughtUp = await playAtOnce(20);
  await send({ p: 1 });
  wait(20);
  await send();
  const again = await playAtOnce(20);
  check(
    'two starts after a pause that the server heard of 20 s late accepted',
    caughtUp.status === 200 && again.status === 200,
    { caughtUp, again },
  );
  await send({ p: 1 });
  await send();
  check('a pause without rest gives no new lead', refusedAs(await playAtOnce(20), 'hurtig'));
};

const limitsWhatIsStored = async () => {
  const { token } = await start('fang');
  const part = { end: 0, ev: Array(4000).fill([0, 'u']) };
  let seq = 0;
  let answer;
  while (seq < 400) {
    part.end = seq + 1;
    answer = await sendPart('fang', token, seq, part);
    if (answer.status !== 200) break;
    seq++;
  }
  check('a run over 6 MB refused', refusedAs(answer, 'lang') && seq > 100 && seq < 250, {
    seq,
    answer,
  });
  check('a run over 6 MB keeps no chunks', storedParts(token) === 0);

  const full = (await start('fang')).token;
  for (let n = 0; n < seq; n++) {
    part.end = n + 1;
    await sendPart('fang', full, n, part, n === seq - 1 ? { done: 1 } : {});
  }
  const judged = await submit('fang', full);
  check(
    'the largest run is judged without running out of memory',
    judged.status === 400 && refusedAs(judged, 'score'),
    judged,
  );

  const stored = (await start('fang')).token;
  await sendPart('fang', stored, 0, { end: 10, ev: [] });
  spil('UPDATE runs SET size = 100000001 WHERE nonce = ?', nonce(stored));
  const heavy = await sendPart('fang', stored, 1, { end: 20, ev: [] });
  check('an address over 100 MB waits', heavy.status === 429 && refusedAs(heavy, 'rate'), heavy);
  spil("UPDATE runs SET ip = 'other', size = 400000001 WHERE nonce = ?", nonce(stored));
  const other = await sendPart('fang', (await start('fang')).token, 0, { end: 10, ev: [] });
  check(
    'everyone waits when 400 MB are stored',
    other.status === 429 && refusedAs(other, 'rate'),
    other,
  );
  spil('UPDATE runs SET size = 0 WHERE nonce = ?', nonce(stored));
};

const countsAnIpv6LineAsOne = async () => {
  const { address } = await serve({
    env: { BMO_DATA: data, BMO_NODE: process.execPath },
    router: path.join(TESTS, 'support/api/from-address.php'),
  });
  const client = createClient(address, 'score.php');
  const head = { v: 1, w: 390, h: 844, top: 64 };
  const play = (from, token) =>
    client.post(
      { action: 'chunk', game: 'fang', token, seq: 0, end: 1, ev: [], head },
      { 'X-Test-Address': from },
    );
  const pairs = [
    ['2001:db8:1:1::1', '2001:db8:1:1:ffff::2', '2001:db8:1:2::1'],
    ['192.0.2.1', '192.0.2.1', '192.0.2.2'],
  ];
  for (const [first, same, other] of pairs) {
    const { token } = await start('fang');
    await play(first, token);
    spil('UPDATE runs SET size = 100000001 WHERE nonce = ?', nonce(token));
    const heavy = await play(same, (await start('fang')).token);
    check(`${same} shares the play of ${first}`, heavy.status === 429, heavy);
    const free = await play(other, (await start('fang')).token);
    check(`${other} does not`, free.status === 200, free);
    spil('UPDATE runs SET size = 0 WHERE nonce = ?', nonce(token));
  }
};

const keepsTheScoreFileSafe = async () => {
  const file = path.join(data, 'scores.json');
  const { token, run } = await newRun();
  const sent = await stream('ost', token, run.chunks);
  const kept = readFileSync(file, 'utf8');
  const full = JSON.parse(kept);
  const now = Math.floor(Date.now() / 1000);
  full.rl = Object.fromEntries(
    Object.keys(full.rl).map(address => [address, Array(120).fill(now)]),
  );
  writeFileSync(file, JSON.stringify(full));
  const limited = await submit('ost', sent.token);
  check(
    '120 saves in ten minutes is the limit',
    limited.status === 429 && refusedAs(limited, 'rate'),
    limited,
  );
  const broken = '{"e_ost": [';
  writeFileSync(file, broken);
  const failed = await submit('ost', sent.token);
  check('a broken score file is an error', failed.status === 500, failed);
  check('a broken score file is left alone', readFileSync(file, 'utf8') === broken);
  writeFileSync(file, kept);
  const saved = await submit('ost', sent.token);
  check('the score can be saved after the wait', saved.data.score === run.score, saved);
  check('a saved run keeps no chunks', storedParts(sent.token) === 0);
};

const keepsNoEmptyGames = async () => {
  let idle;
  for (let tries = 0; tries < 12; tries++) {
    idle = await newRun('slange', 'straight');
    if (idle.run.over && idle.run.score === 0) break;
  }
  check('a game with 0 points found', idle.run.over && idle.run.score === 0);
  const sent = await stream('slange', idle.token, idle.run.chunks);
  const answer = await submit('slange', sent.token);
  check(
    '0 points are replayed and not saved',
    answer.status === 400 && refusedAs(answer, 'nul'),
    answer,
  );
};

const refusesPlayingThroughPauses = async () => {
  const paused = await newRun();
  const [first, second, ...rest] = paused.run.chunks;
  await sendPart('ost', paused.token, 0, first, { p: 1 });
  await sendPart('ost', paused.token, 1, second);
  for (const [i, part] of rest.entries())
    await sendPart('ost', paused.token, i + 2, part, i === rest.length - 1 ? { done: 1 } : {});
  const played = await submit('ost', paused.token);
  check('playing on through a pause refused', refusedAs(played, 'pause'), played);

  const often = await newRun();
  const [opening, ...parts] = often.run.chunks;
  let seq = 0;
  const send = (part, more) => sendPart('ost', often.token, seq++, part, more);
  await send(opening);
  for (let i = 0; i < 21; i++) {
    await send({ end: opening.end, ev: [] }, { p: 1 });
    await send({ end: opening.end, ev: [] });
  }
  for (const [i, part] of parts.entries())
    await send(part, i === parts.length - 1 ? { done: 1 } : {});
  const answer = await submit('ost', often.token);
  check('21 pauses refused', refusedAs(answer, 'pauser'), answer);
};

const trustsOnlyItsOwnReplay = async () => {
  const { token, seed } = await start('fang');
  const other = playGame('fang', (seed ^ 0xffff) >>> 0, 'idle');
  const sent = await stream('fang', token, other.chunks);
  const answer = await submit('fang', sent.token);
  const local = playGame('fang', seed, 'replay', other.chunks);
  check(
    "inputs played on another seed are judged on the server's seed",
    'score' in local ? answer.data.score === local.score : refusedAs(answer, 'score'),
    { server: answer.data, local },
  );

  const cut = await newRun();
  check('bot game spans two chunks', cut.run.chunks.length >= 2);
  const early = await stream('ost', cut.token, cut.run.chunks.slice(0, -1));
  const claimed = await submit('ost', early.token);
  check(
    'game over claimed before it happened refused',
    claimed.status === 400 && refusedAs(claimed, 'score'),
    claimed,
  );

  const open = await newRun();
  const parts = open.run.chunks;
  const half = await stream('ost', open.token, parts.slice(0, -1), { done: false });
  const unfinished = await submit('ost', half.token);
  check('submit before game over refused', refusedAs(unfinished, 'unfinished'), unfinished);
  const gap = await sendPart('ost', half.token, parts.length + 3, parts.at(-1));
  check('gap in chunks refused', refusedAs(gap, 'seq'), gap);
};

const refusesBadRequests = async () => {
  const { token } = await start('ost');
  const forged = token.slice(0, -1) + (token.endsWith('0') ? '1' : '0');
  const part = (given, more = {}) => sendPart('ost', given, 0, { end: 10, ev: [] }, more);
  for (const [name, code, answer] of [
    ['forged token refused', 'token', part(forged)],
    ['token for another game refused', 'token', sendPart('fang', token, 0, { end: 10, ev: [] })],
    [
      'old game version refused',
      'version',
      part(token, { head: { v: 0, w: 390, h: 844, top: 64 } }),
    ],
    [
      'fractional input refused',
      'input',
      sendPart('ost', token, 0, { end: 10, ev: [[0, 'd', 0.5]] }),
    ],
    ['chunk longer than 2 s refused', 'input', sendPart('ost', token, 0, { end: 900, ev: [] })],
    [
      'input after the chunk end refused',
      'input',
      sendPart('ost', token, 0, { end: 10, ev: [[11, 'd']] }),
    ],
  ])
    check(name, refusedAs(await answer, code), await answer);
  const deep = await post('{"action":"chunk","ev":[[[[1]]]]}');
  check('deep json refused', deep.status === 400, deep);
  const foreign = await post({ action: 'start', game: 'ost' }, { Origin: 'https://evil.example' });
  check('other origin refused', foreign.status === 403, foreign);
  const old = await site.submit('ost', 'abc.123.def', 'KAT', KEY, { score: 50 });
  check('old style submit refused', old.status === 400 && refusedAs(old, 'token'), old);
  const rude = await submit('ost', token, 'FUK');
  check('blocked name refused before the replay', refusedAs(rude, 'name'), rude);
};

await savesAnHonestGame();
await savesAGameOfFlugt();
await refusesAGameFasterThanTheClock();
await forgivesAShortSleep();
await judgesLateParts();
await refusesAGamePlannedAhead();
await limitsWhatIsStored();
await countsAnIpv6LineAsOne();
await keepsTheScoreFileSafe();
await keepsNoEmptyGames();
await refusesPlayingThroughPauses();
await trustsOnlyItsOwnReplay();
await refusesBadRequests();
finish();
