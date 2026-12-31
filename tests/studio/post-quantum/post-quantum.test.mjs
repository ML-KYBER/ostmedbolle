import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { startStudio, studioCopy, studioEnv } from '../../support/studio/server.mjs';
import { checkImportMap, checkVendorCopy } from './libraries.mjs';
import { checkAgreement, firstRound, laterRound, merge, nodeRound } from './engines.mjs';
import { chromiumRun, webkitFirst, webkitSecond } from './publishing.mjs';
import { check, finish } from './common.mjs';

async function startServer() {
  const site = studioCopy();
  const studio = await startStudio({ build: site, env: { STUDIO_NODE: process.execPath } });
  const env = studioEnv(studio.data, path.join(site, 'app'), { STUDIO_NODE: process.execPath });
  const php = (args, encoding = 'utf8') => execFileSync('php', args, { env, encoding }).trim();
  return {
    base: studio.base,
    site,
    env,
    mint: () =>
      JSON.parse(php([path.join(ROOT, 'tests/support/studio/session.php'), 'Test A', '--json'])),
    again: (member, passkey) =>
      php([
        '-r',
        "require getenv('STUDIO_APP') . '/start.php'; echo session_create($argv[1], $argv[2]);",
        '--',
        member,
        passkey,
      ]),
    renew: (kind = 'ret') =>
      php([
        '-r',
        "require getenv('STUDIO_APP') . '/start.php'; db_run('UPDATE session SET trin = ?, handling = ?', [now(), $argv[1]]);",
        '--',
        kind,
      ]),
    cli: (...args) =>
      spawnSync('php', [path.join(site, 'app/studio_admin.php'), ...args], {
        env,
        encoding: 'utf8',
      }),
    stop: studio.close,
  };
}

async function main() {
  const server = await startServer();
  const results = {};
  const minted = server.mint();
  const report = {
    tokenA: minted.cookie,
    tokenB: server.again(minted.medlem, minted.passkey),
    prf: crypto.randomBytes(32),
    draftId: crypto.randomBytes(16).toString('hex'),
  };
  try {
    checkImportMap();
    checkVendorCopy();
    results.node = nodeRound(firstRound('node', results, []));
    await webkitFirst(server, results, report);
    await chromiumRun(server, results, report);
    await webkitSecond(server, results);
    merge(results.node, nodeRound(laterRound('node', results, ['chromium', 'noble'])));
    checkAgreement(results);
    const times = [...(results.noble?.times ?? [])].sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)];
    check(
      'webkit: an ML-DSA-87 signature takes under a second',
      times.length === 5 && times.at(-1) < 1000 && report.webkitPublishMs < 1000,
      times.join(','),
    );
    console.log(
      `webkit ML-DSA-87 sign: median ${median?.toFixed(1)} ms, max ${times.at(-1)?.toFixed(1)} ms over ${times.length}, in the publish ${report.webkitPublishMs?.toFixed(1)} ms`,
    );
  } catch (error) {
    check('no exception', false, error?.stack ?? error);
  } finally {
    await server.stop();
  }
  finish();
}

main();
