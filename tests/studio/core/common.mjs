import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { startStudio, studioCopy } from '../../support/studio/server.mjs';
import { createStudioSuite } from '../../support/studio/suite.mjs';
import { createStudioClient } from '../../support/studio/client.mjs';

export const { check, finish } = createStudioSuite();

export const site = studioCopy();

export let serverLog = '';

export const server = await startStudio({
  build: site,
  workers: 8,
  onError: chunk => (serverLog = (serverLog + chunk).slice(-4000)),
});

export const { port, data } = server;

export const { request } = createStudioClient(port);

export const call = (h, options) => request(`h=${h}`, options);

/** Whether the answer says this and nothing more. */
export const failure = (response, status, code, extra = {}) =>
  response.status === status &&
  response.text === JSON.stringify({ ok: false, fejl: code, ...extra });

export function php(script, args, env, input) {
  return spawnSync('php', [script, ...args], {
    input,
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, STUDIO_NODE: process.execPath, ...env },
  });
}

export const driver = (folder, op, extra = {}, env = {}) => {
  const result = php(
    path.join(ROOT, 'tests/support/studio/core-run.php'),
    [],
    { STUDIO_MODE: 'test', STUDIO_DATA: folder, STUDIO_APP: path.join(site, 'app'), ...env },
    JSON.stringify({ op, ...extra }),
  );
  try {
    return JSON.parse(result.stdout);
  } catch {
    return { driverFejl: (result.stderr || result.stdout).slice(0, 400) };
  }
};

export const driverLater = (folder, op, extra = {}) =>
  new Promise(resolve => {
    const child = spawn('php', [path.join(ROOT, 'tests/support/studio/core-run.php')], {
      env: {
        ...process.env,
        STUDIO_NODE: process.execPath,
        STUDIO_MODE: 'test',
        STUDIO_DATA: folder,
        STUDIO_APP: path.join(site, 'app'),
      },
    });
    let out = '';
    let err = '';
    child.stdout.on('data', chunk => (out += chunk));
    child.stderr.on('data', chunk => (err += chunk));
    child.on('close', () => {
      try {
        resolve(JSON.parse(out));
      } catch {
        resolve({ driverFejl: (err || out).slice(0, 400) });
      }
    });
    child.stdin.end(JSON.stringify({ op, ...extra }));
  });

export const admin = (folder, args, env = {}) =>
  php(path.join(site, 'app/studio_admin.php'), args, { STUDIO_DATA: folder, ...env });

export const setOffset = seconds =>
  fs.writeFileSync(path.join(data, 'test-offset'), String(seconds), { mode: 0o600 });

export const shared = {};

export const filler = size => `{"x":"${'a'.repeat(size - 8)}"}`;

export const nest = levels => '{"a":'.repeat(levels - 1) + '{}' + '}'.repeat(levels - 1);

export const fresh = () =>
  JSON.parse(
    php(path.join(ROOT, 'tests/support/studio/session.php'), ['--json'], {
      STUDIO_MODE: 'test',
      STUDIO_DATA: data,
      STUDIO_APP: path.join(site, 'app'),
    }).stdout,
  );
