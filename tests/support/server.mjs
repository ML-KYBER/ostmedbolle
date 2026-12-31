import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { SITE, TESTS } from './paths.mjs';

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(1));

const isFree = port =>
  new Promise(resolve => {
    const probe = createServer()
      .once('error', () => resolve(false))
      .listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
  });

/**
 * A port below the ones the system hands out for outgoing connections. One of those can be taken
 * again before the server starts, and a browser that tries `localhost` on ::1 first can get the
 * same port for its own end: then it is connected to itself and reads its request as the answer.
 */
export const freePort = async () => {
  for (let i = 0; i < 100; i++) {
    const port = randomInt(10240, 32768);
    if (await isFree(port)) return port;
  }
  throw new Error('No free port');
};

/** A folder that is gone again when the suite ends. */
export const emptyFolder = name => {
  const folder = mkdtempSync(path.join(tmpdir(), `bmo-${name}-`));
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
  return folder;
};

const untilItAnswers = async address => {
  for (let i = 0; i < 100; i++) {
    const answer = await fetch(address, { method: 'HEAD', redirect: 'manual' }).catch(() => null);
    if (answer) return;
    await sleep(50);
  }
  throw new Error(`Nothing answers on ${address}`);
};

/** Serves a folder with PHP on a port of its own, for as long as the suite runs. */
export const serve = async ({
  root = SITE,
  router = path.join(TESTS, 'support/router.php'),
  port,
  env = {},
  workers = 4,
  onError,
} = {}) => {
  const own = port ?? (await freePort());
  const server = spawn('php', ['-S', `127.0.0.1:${own}`, '-t', root, router], {
    env: {
      ...process.env,
      BMO_MODE: 'test',
      PHP_CLI_SERVER_WORKERS: String(workers),
      ...env,
    },
    stdio: onError ? ['ignore', 'ignore', 'pipe'] : 'ignore',
    detached: true,
  });
  if (onError) server.stderr.on('data', onError);
  // PHP's workers live on when their parent stops, so the whole group goes.
  const stop = () => {
    if (server.exitCode !== null || server.killed) return;
    server.killed = true;
    try {
      process.kill(-server.pid);
    } catch {
      // Whoever stopped the suite has stopped the server too.
    }
  };
  process.on('exit', stop);
  const address = `http://127.0.0.1:${own}`;
  await untilItAnswers(address);
  return { address, stop };
};

/** The site under test: the address on the command line, or a server of its own with no data. */
export const siteAddress = async () => {
  const given = process.argv[2];
  if (given?.startsWith('http')) return given.replace(/\/+$/, '');
  const { address } = await serve({ env: { BMO_DATA: emptyFolder('data') } });
  return address;
};
