import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createClient, needs } from './endpoint.mjs';
import { rowsOf } from '../database.mjs';
import { TESTS } from '../paths.mjs';
import { emptyFolder, serve } from '../server.mjs';

const TICKS_PER_SECOND = 240;
const FIELD = { v: 1, w: 390, h: 844, top: 64 };

/** Plays a whole game with a bot, or replays the parts it is given. */
export const playGame = (game, seed, policy, parts) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [path.join(TESTS, 'support/games/play.mjs'), game, String(seed), policy],
      { encoding: 'utf8', maxBuffer: 64e6, input: parts && JSON.stringify(parts) },
    ),
  );

/**
 * The score endpoint on an empty data folder, and games that are sent to it.
 * A game lasts as long as it takes to play. Instead of waiting, `later` signs the run's token as if
 * it had started earlier and moves the server's note of its last part back by the same time.
 */
export const openScores = async (name, prepare) => {
  needs('php', 'PHP');
  const data = emptyFolder(name);
  prepare?.(data);
  const env = { BMO_DATA: data, BMO_NODE: process.execPath };
  const { address } = await serve({ env });
  const client = createClient(address, 'score.php');
  const post = client.post;

  const later = (token, game, milliseconds) => {
    const [version, nonce, started] = token.split('.');
    const moved = Number(started) - Math.round(milliseconds);
    const secret = readFileSync(path.join(data, 'secret.key'), 'utf8').trim();
    const signature = createHmac('sha256', secret)
      .update(`spil|${version}.${nonce}.${moved}.${game}`)
      .digest('hex');
    // The server makes its database at a run's first part; until then there is nothing to move.
    if (existsSync(path.join(data, 'spil.sqlite')))
      rowsOf(
        data,
        'spil',
        'UPDATE runs SET last = last - ? WHERE nonce = ?',
        Math.round(milliseconds),
        nonce,
      );
    return [version, nonce, moved, signature].join('.');
  };

  const start = async (game = 'ost') => (await post({ action: 'start', game })).data;

  const sendPart = (game, token, seq, part, more = {}) =>
    post({
      action: 'chunk',
      game,
      token,
      seq,
      end: part.end,
      ev: part.ev,
      ...(seq === 0 && { head: FIELD }),
      ...more,
    });

  /** Sends the parts as the game does: each one when the time it covers has passed. */
  const stream = async (game, token, parts, { done = true } = {}) => {
    let current = token;
    let tick = 0;
    let answer = { status: 200, data: {} };
    for (const [seq, part] of parts.entries()) {
      current = later(current, game, ((part.end - tick) / TICKS_PER_SECOND) * 1000);
      tick = part.end;
      const last = done && seq === parts.length - 1;
      answer = await sendPart(game, current, seq, part, last ? { done: 1 } : {});
      if (answer.status !== 200) break;
    }
    return { ...answer, token: current };
  };

  const submit = (game, token, name, kode, more = {}) =>
    post({ action: 'submit', game, token, name, kode, ...more });

  const board = async (game = 'ost') =>
    (await createClient(address, `score.php?g=${game}`).get()).data;

  const newRun = async (game = 'ost', policy = 'quick') => {
    const { token, seed } = await start(game);
    return { token, seed, run: playGame(game, seed, policy) };
  };

  return { data, post, later, start, sendPart, stream, submit, board, newRun };
};
