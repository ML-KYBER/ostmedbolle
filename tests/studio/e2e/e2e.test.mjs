import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '../../support/browsers.mjs';
import * as ref from '../../support/studio/e2e-reference.mjs';
import {
  renewSessions,
  startStudio,
  studioAdmin,
  studioCopy,
} from '../../support/studio/server.mjs';
import {
  addAuthenticator,
  call,
  join,
  stateOf,
  waitState,
} from '../../support/studio/member-page.mjs';
import { check, finish, shared } from './common.mjs';
import { capture, lookingForLeaks } from './leaks.mjs';
import { makingTheTeamKey, savingADraft } from './team-key.mjs';
import {
  changingBytes,
  readingItInNode,
  signingPostQuantum,
  wrappingKeys,
} from './second-implementation.mjs';
import { reloadingAndNoPrf, steppingUp } from './step-up-and-locked-devices.mjs';

async function main() {
  const site = studioCopy();
  const studio = await startStudio({ build: site });
  const { base, data } = studio;
  let offset = 0;
  const advance = seconds => {
    offset += seconds;
    fs.writeFileSync(path.join(data, 'test-offset'), String(offset));
  };
  const cli = (...args) => {
    const run = studioAdmin(studio.env, args, { timeout: 30000 });
    return { code: run.status, out: run.stdout ?? '' };
  };
  const inviteCode = (...args) => /#invit=([A-Za-z0-9_-]{43})/.exec(cli(...args).out)?.[1];
  const php = (code, ...args) =>
    spawnSync(
      'php',
      ['-r', 'require getenv("STUDIO_APP") . "/start.php"; ' + code, '--', ...args],
      {
        encoding: 'utf8',
        env: studio.env,
      },
    ).stdout ?? '';

  const record = {
    bodies: [],
    captured: [],
    gets: { A: 0, B: 0, C: 0 },
    errors: [],
    violations: [],
  };
  const browser = await chromium.launch();
  const contexts = [];
  const open = async (who, device) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    contexts.push(context);
    await context.exposeBinding('__e2eTest', (source, kind, value) => {
      if (kind === 'get') record.gets[who] += 1;
      else if (kind === 'violation') record.violations.push(value);
      else record.captured.push({ who, kind, hex: value });
    });
    await context.addInitScript(capture);
    const page = await context.newPage();
    page.on('request', request => {
      record.bodies.push({ who, url: request.url(), body: request.postData() ?? '' });
    });
    page.on('pageerror', error =>
      record.errors.push(`${who}: ${error.message} ${error.stack ?? ''}`),
    );
    await addAuthenticator(page, device);
    return page;
  };
  const keys = (page, fn, arg) =>
    page.evaluate(`(async () => {
      const m = window.__e2eModules ?? (window.__e2eModules = {
        keys: await import('/assets/js/keys/e2e-keys.js'),
        wrap: await import('/assets/js/keys/hybrid-wrap.js'),
        pq: await import('/assets/js/keys/post-quantum.js'),
        b64: await import('/assets/js/core/base64url.js'),
        api: await import('/assets/js/core/api-client.js'),
        grant: await import('/assets/js/keys/grant.js'),
        reasons: await import('/assets/js/keys/lock-reasons.js'),
      });
      return (${fn.toString()})(m, ${JSON.stringify(arg ?? null)});
    })()`);
  const faceId = async page => {
    await page.waitForSelector('.trin-ark', { timeout: 10000 });
    await page.click('.trin-ark .knapper .btn:not(.papir)');
  };
  const sent = (who, h) =>
    record.bodies.filter(item => item.who === who && new URL(item.url).searchParams.get('h') === h);
  const lastBody = (who, h) => JSON.parse(sent(who, h).at(-1)?.body || '{}');
  const buf = text => Buffer.from(text, 'base64url');

  try {
    await run({
      ref,
      open,
      join: (page, code) => join(page, base, code),
      cli,
      inviteCode,
      php,
      renew: kind => renewSessions(studio.env, kind),
      advance,
      stateOf,
      waitState,
      call,
      keys,
      faceId,
      sent,
      lastBody,
      buf,
      record,
      data,
    });
  } catch (error) {
    check('no exception', false, error?.stack ?? error);
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    await browser.close();
  }
  finish();
}

async function run(t) {
  shared.t = t;
  await makingTheTeamKey();
  await savingADraft();
  await readingItInNode();
  await changingBytes();
  await wrappingKeys();
  await signingPostQuantum();
  await steppingUp();
  await reloadingAndNoPrf();
  await lookingForLeaks();
}

main();
