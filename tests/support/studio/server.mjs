import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { buildStudio } from '../../../studio/build.mjs';
import { ROOT, TESTS } from '../paths.mjs';
import { emptyFolder, freePort, serve } from '../server.mjs';

const ROUTER = path.join(TESTS, 'support/studio/router.php');
const SESSION = path.join(TESTS, 'support/studio/session.php');

// Every temporary folder is taken away when the suite ends, and a suite may need a few dozen.
process.setMaxListeners(40);

let built;

/** The built Studio, made once a suite. */
export const studioBuild = () => {
  if (!built) {
    built = emptyFolder('studio-build');
    buildStudio(built);
  }
  return built;
};

/** A copy of the build that a suite may change. */
export const studioCopy = () => {
  const site = emptyFolder('studio-site');
  for (const part of ['public', 'app'])
    cpSync(path.join(studioBuild(), part), path.join(site, part), {
      recursive: true,
      filter: source => !path.basename(source).startsWith('._'),
    });
  return site;
};

/** What Studio's own PHP needs to work on a data folder from the command line. */
export const studioEnv = (data, app = path.join(studioBuild(), 'app'), extra = {}) => ({
  ...process.env,
  STUDIO_MODE: 'test',
  STUDIO_DATA: data,
  STUDIO_APP: app,
  ...extra,
});

/** Signs a new member in without a browser and gives the session token. */
export const signIn = (env, name = 'Test A') =>
  execFileSync('php', [SESSION, name], { env, encoding: 'utf8' }).trim();

/** The same, with the ids of the member and the passkey. */
export const signInAsMember = (env, name = 'Test A') =>
  JSON.parse(execFileSync('php', [SESSION, '--json', name], { env, encoding: 'utf8' }));

export const studioAdmin = (env, args, options = {}) =>
  spawnSync('php', [path.join(env.STUDIO_APP, 'studio_admin.php'), ...args], {
    env,
    encoding: 'utf8',
    ...options,
  });

/** Runs PHP with Studio loaded and gives what it printed. */
const studioPhp = (env, code, args = []) => {
  const run = spawnSync(
    'php',
    ['-r', `require getenv('STUDIO_APP') . '/start.php'; ${code}`, '--', ...args],
    { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (run.status !== 0) throw new Error(`php: ${run.stderr || run.stdout}`);
  return run.stdout.trim();
};

/** Marks every session as just confirmed for one kind of action, so that it does not ask again. */
export const renewSessions = (env, kind = 'ret') =>
  studioPhp(env, "db_run('UPDATE session SET trin = ?, handling = ?', [now(), $argv[1]]);", [kind]);

/** Empties the counters behind the request limits, for a suite that asks more than a person would. */
export const clearLimits = env => studioPhp(env, "db_run('DELETE FROM forsoeg');");

/** Moves Studio's clock, which only a test build of the router lets happen. */
export const setClock = (data, seconds) =>
  writeFileSync(path.join(data, 'test-offset'), String(seconds));

/** Puts all the places of the site into the data folder, the way the first import does. */
export const importPlaces = env => {
  const text = execFileSync('node', [path.join(ROOT, 'studio/places-to-json.mjs')], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const folder = emptyFolder('studio-places');
  const file = path.join(folder, 'steder.json');
  writeFileSync(file, text);
  const result = studioAdmin(env, ['importer', file]);
  rmSync(folder, { recursive: true, force: true });
  if (result.status !== 0)
    throw new Error(`importer: ${(result.stdout + result.stderr).slice(0, 160)}`);
};

const portAnswers = port =>
  new Promise(resolve => {
    const socket = connect(port, '127.0.0.1', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });

/** True when nothing listens on the port any more, after waiting a moment for it. */
export const portFreed = async port => {
  for (let attempt = 0; attempt < 50 && (await portAnswers(port)); attempt += 1) await sleep(100);
  return !(await portAnswers(port));
};

/**
 * Starts Studio on a free port with an empty data folder. Both are gone again when the suite ends,
 * also when a check throws.
 */
export const startStudio = async (options = {}) => {
  const build = options.build ?? studioBuild();
  const data = options.data ?? emptyFolder('studio-data');
  const port = options.port || (await freePort());
  const { stop } = await serve({
    root: path.join(build, 'public'),
    router: ROUTER,
    port,
    workers: options.workers,
    env: {
      STUDIO_MODE: 'test',
      STUDIO_DATA: data,
      STUDIO_PORT: String(port),
      ...options.env,
    },
    onError: options.onError,
  });
  const env = studioEnv(data, path.join(build, 'app'), options.env);
  /** Stops the server and waits until the port is free, so that another can take it. */
  const close = async () => {
    stop();
    await portFreed(port);
  };
  return { base: `http://localhost:${port}`, port, data, env, stop, close };
};

/** Studio with one member already signed in, `token` is the session cookie. */
export const startSignedIn = async options => {
  const studio = await startStudio(options);
  return { ...studio, token: signIn(studio.env) };
};
