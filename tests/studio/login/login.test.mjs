import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '../../support/browsers.mjs';
import { startStudio, studioAdmin, studioCopy } from '../../support/studio-server.mjs';
import { check, finish, shared } from './common.mjs';
import { joiningByInvitation, loggingOut } from './joining-and-logging-out.mjs';
import { steppingUp } from './step-up.mjs';
import { sessionsEnd } from './sessions-end.mjs';
import { nothingLeaks } from './nothing-leaks.mjs';

const TEST_ACTIONS = `<?php
declare(strict_types=1);
return [
    'test-trin' => ['method' => 'POST', 'needs' => 'stepup', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['tal' => $b['tal'] ?? null]],
];
`;

async function main() {
  const site = studioCopy();
  fs.writeFileSync(path.join(site, 'app/actions/zz-test.php'), TEST_ACTIONS);
  const studio = await startStudio({ build: site });
  const { data } = studio;
  shared.base = studio.base;

  let offset = 0;
  shared.advance = seconds => {
    offset += seconds;
    fs.writeFileSync(path.join(data, 'test-offset'), String(offset));
  };
  shared.cli = (...args) => {
    const run = studioAdmin(studio.env, args, { timeout: 30000 });
    return { code: run.status, out: run.stdout ?? '' };
  };

  shared.record = {
    bodies: [],
    logout: [],
    errors: [],
    console: [],
    prf: [],
    violations: [],
    gets: 0,
  };
  shared.browser = await chromium.launch();
  try {
    await joiningByInvitation();
    await loggingOut();
    await steppingUp();
    await sessionsEnd();
    await nothingLeaks();
  } catch (error) {
    check('no exception', false, error?.stack ?? error);
  } finally {
    await shared.browser.close();
  }
  finish();
}

main();
