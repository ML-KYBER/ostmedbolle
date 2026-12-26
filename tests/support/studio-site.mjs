import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { emptyFolder } from './server.mjs';
import { signInAsMember, studioAdmin, studioEnv } from './studio-server.mjs';

const parsed = run => {
  try {
    return JSON.parse(run.stdout);
  } catch {
    return { phpFejl: (run.stderr || run.stdout).slice(0, 400) };
  }
};

/**
 * One installation of Studio as a suite sees it from the command line: its data folder, its own
 * tools, its database and its published file.
 */
export const createStudioSite = (label, extra = {}) => {
  const data = emptyFolder(label);
  const env = studioEnv(data, undefined, { STUDIO_NODE: process.execPath, ...extra });
  const phpRaw = (code, args = [], input) =>
    spawnSync(
      'php',
      ['-r', `require getenv("STUDIO_APP") . "/start.php"; ${code}`, '--', ...args],
      {
        encoding: 'utf8',
        input,
        env,
        maxBuffer: 64 * 1024 * 1024,
      },
    );
  /** Runs PHP inside Studio and reads the JSON that it prints. */
  const php = (code, args = [], input) => parsed(phpRaw(code, args, input));
  const sql = (query, params = []) =>
    php('echo json_encode(db_run($argv[1], json_decode($argv[2], true))->fetchAll());', [
      query,
      JSON.stringify(params),
    ]);
  const admin = (args, more = {}) => {
    const run = studioAdmin({ ...env, ...more }, args, { timeout: 120000 });
    return { code: run.status, out: (run.stdout ?? '') + (run.stderr ?? '') };
  };
  const mint = name => signInAsMember(env, name);
  const renew = who =>
    php('echo json_encode(session_create($argv[1], $argv[2]));', [who.medlem, who.passkey]);
  let offset = 0;
  const advance = seconds => {
    offset += seconds;
    writeFileSync(path.join(data, 'test-offset'), String(offset), { mode: 0o600 });
  };
  const file = () => path.join(data, 'udgivet.json');
  const read = () => (existsSync(file()) ? readFileSync(file(), 'utf8') : null);
  return { data, env, phpRaw, php, sql, admin, mint, renew, advance, file, read };
};
