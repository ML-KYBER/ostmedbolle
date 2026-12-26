import { spawn } from 'node:child_process';
import path from 'node:path';
import { chromium } from '../support/browsers.mjs';
import { ROOT } from '../support/paths.mjs';
import { emptyFolder, freePort } from '../support/server.mjs';
import { addAuthenticator, call, join } from '../support/studio/member-page.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

const port = String(await freePort());
const data = path.join(emptyFolder('start'), 'studio');
const command = spawn('node', [
  path.join(ROOT, 'studio/start.mjs'),
  '--port',
  port,
  '--data',
  data,
]);
process.on('exit', () => command.kill());

let printed = '';
for await (const text of command.stdout.setEncoding('utf8')) {
  printed += text;
  if (printed.includes('#invit=')) break;
}
const [, code] = /#invit=(\S+)/.exec(printed) ?? [];
check('the command prints an invitation', Boolean(code), printed);

const browser = await chromium.launch();
const page = await browser.newPage();
await addAuthenticator(page);
await join(page, `http://localhost:${port}`, code);
const { status, body } = await call(page, 'steder');
check('whoever opens the link is a member', status === 200, status);
check("and finds the site's places", body.steder?.length > 80, body.steder?.length);

await browser.close();
finish();
