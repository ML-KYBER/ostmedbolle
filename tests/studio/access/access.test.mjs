import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { setTimeout as pause } from 'node:timers/promises';
import {
  check,
  data,
  failures,
  finish,
  onError,
  otherPort,
  port,
  server,
  serverLog,
  site,
} from './common.mjs';
import { expiredAndReusedInvites, invitingAndRegistering } from './joining-by-invitation.mjs';
import { loggingIn, sessionsEnd, steppingUp } from './logging-in-and-staying-in.mjs';
import { limitingAttempts } from './attempts-are-limited.mjs';
import { devicesAndRemoval, rotatingTheKeys } from './devices-and-key-rotation.mjs';

const TEST_ACTIONS = `<?php
declare(strict_types=1);
return [
    'test-ind' => ['method' => 'GET', 'needs' => 'session', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['medlem' => $s['medlem'], 'passkey' => $s['passkey']]],
    'test-trin' => ['method' => 'POST', 'needs' => 'stepup', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['tal' => $b['tal'] ?? null]],
];
`;

fs.writeFileSync(path.join(site, 'app/actions/zz-test.php'), TEST_ACTIONS);

const otherOpen = () =>
  new Promise(resolve => {
    const socket = net.connect(otherPort, '::1', () => resolve(socket.end() && true));
    socket.on('error', () => resolve(false));
  });

const otherServer = spawn(
  'php',
  [
    '-S',
    `[::1]:${otherPort}`,
    '-t',
    path.join(site, 'public'),
    path.join(ROOT, 'tests/support/studio/router.php'),
  ],
  {
    env: {
      ...process.env,
      STUDIO_DATA: data,
      STUDIO_PORT: String(port),
      PHP_CLI_SERVER_WORKERS: '2',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: true,
  },
);

otherServer.stderr.on('data', onError);

for (let i = 0; i < 100 && !(await otherOpen()); i++) await pause(100);

try {
  await invitingAndRegistering();
  await expiredAndReusedInvites();
  await loggingIn();
  await steppingUp();
  await sessionsEnd();
  await limitingAttempts();
  await devicesAndRemoval();
  await rotatingTheKeys();
} catch (error) {
  check('no exception', false, String(error?.stack ?? error));
} finally {
  await server.close();
  try {
    process.kill(-otherServer.pid, 'SIGKILL');
  } catch {}
}

if (failures() > 0 && serverLog.includes('studio:'))
  console.log(
    serverLog
      .split('\n')
      .filter(line => line.includes('studio:'))
      .slice(-5)
      .join('\n'),
  );

finish();
