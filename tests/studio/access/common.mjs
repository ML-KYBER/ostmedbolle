import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { startStudio, studioCopy } from '../../support/studio/server.mjs';
import { createStudioSuite } from '../../support/studio/suite.mjs';
import { createStudioClient } from '../../support/studio/client.mjs';

export const { check, finish, failures } = createStudioSuite();

export const site = studioCopy();

export let serverLog = '';

export const onError = chunk => (serverLog = (serverLog + chunk).slice(-4000));

export const server = await startStudio({ build: site, onError });

export const { port, data, base: origin } = server;

export const otherPort = await new Promise(resolve => {
  const probe = net.createServer().listen(0, '::1', () => {
    const { port: free } = probe.address();
    probe.close(() => resolve(free));
  });
});

export const otherAddress = { host: '::1', port: otherPort };

const client = createStudioClient(port);

export const request = (h, { method = 'POST', body, ...options } = {}) =>
  client.request(`h=${h}`, { method, body: body ?? {}, ...options });

export const getRoute = (h, cookie, headers) => request(h, { method: 'GET', cookie, headers });

/** Whether the answer says this and nothing more. */
export const failure = (response, status, code, extra = {}) =>
  response.status === status &&
  response.text === JSON.stringify({ ok: false, fejl: code, ...extra });

let offset = 0;

export const advance = seconds => {
  offset += seconds;
  fs.writeFileSync(path.join(data, 'test-offset'), String(offset));
};

export const freshWindow = () => advance(3601);

export const secrets = new Set();

export function cli(...args) {
  return cliWith({}, ...args);
}

export function cliWith(env, ...args) {
  const run = spawnSync('php', [path.join(site, 'app/studio_admin.php'), ...args], {
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, STUDIO_DATA: data, STUDIO_MODE: 'test', ...env },
  });
  return { code: run.status, signal: run.signal, out: run.stdout ?? '', err: run.stderr ?? '' };
}

export const refusalLines = () =>
  Number(
    spawnSync(
      'php',
      [
        '-r',
        'require getenv("STUDIO_APP") . "/start.php"; echo db_run("SELECT COUNT(*) FROM logbog WHERE art = \'afvist\'")->fetchColumn();',
      ],
      {
        encoding: 'utf8',
        env: { ...process.env, STUDIO_DATA: data, STUDIO_APP: path.join(site, 'app') },
      },
    ).stdout,
  );

export const sessionRows = () =>
  Number(
    spawnSync(
      'php',
      [
        '-r',
        'require getenv("STUDIO_APP") . "/start.php"; echo db_run("SELECT COUNT(*) FROM session")->fetchColumn();',
      ],
      {
        encoding: 'utf8',
        env: { ...process.env, STUDIO_DATA: data, STUDIO_APP: path.join(site, 'app') },
      },
    ).stdout,
  );

export function invite(command, name) {
  const run = cli(command, name);
  const match = /#invit=([A-Za-z0-9_-]{43})\n/.exec(run.out);
  if (match) secrets.add(match[1]);
  return { ...run, code: match ? match[1] : null, exit: run.code };
}

export const strip = answer => {
  const copy = structuredClone(answer);
  if (copy.clientExtensionResults?.prf) delete copy.clientExtensionResults.prf.results;
  return copy;
};

export const remember = response => {
  if (response.cookie) secrets.add(response.cookie);
  return response;
};

export async function register(authenticator, code, prf = true) {
  const start = await request('opret-start', { body: { kode: code } });
  const answer = authenticator.register(start.json.valg);
  secrets.add(start.json.valg.challenge);
  return remember(await request('opret-slut', { body: { kode: code, svar: strip(answer), prf } }));
}

export async function login(authenticator, tweak = {}, cookie) {
  const start = await request('ind-start');
  secrets.add(start.json.valg.challenge);
  const answer = authenticator.assert(start.json.valg, tweak);
  return remember(await request('ind-slut', { body: { svar: strip(answer) }, cookie }));
}

export async function stepUp(authenticator, cookie, tweak = {}, handling = 'ret') {
  const start = await request('trin-start', { cookie, body: { handling } });
  secrets.add(start.json.valg.challenge);
  const answer = authenticator.assert(start.json.valg, tweak);
  return request('trin-slut', { body: { svar: strip(answer), handling }, cookie });
}

export const shared = {};
