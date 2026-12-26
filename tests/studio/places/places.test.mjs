import { chromium, webkit } from '../../support/browsers.mjs';
import { importPlaces, startSignedIn } from '../../support/studio-server.mjs';
import { callAsMember } from '../../support/studio-client.mjs';
import { check, finish, newPage } from './common.mjs';
import { listSuite } from './the-list-of-places.mjs';
import { polishSuite } from './small-things-that-hold.mjs';
import { fieldsSuite } from './editing-is-checked-and-saved.mjs';
import { hoursSuite } from './opening-hours.mjs';
import { visitsSuite } from './visits-of-a-place.mjs';
import { scriptSuite } from './typed-text-is-never-run.mjs';
import { binSuite, deleteSuite } from './deleting-and-the-bin.mjs';
import { faceIdCase } from './face-id-before-a-change.mjs';

const ONLY = process.env.STUDIO_ONLY || '';

async function engineRun(name, launcher) {
  const server = await startSignedIn();
  const browser = await launcher.launch();
  const counters = { renewals: 0 };
  try {
    importPlaces(server.env);
    const { context, page, problems, dialogs } = await newPage(browser, server, counters);
    const rondo = (await callAsMember(server, 'steder')).steder.find(
      item => item.navn === 'Rondo',
    ).id;
    if (!ONLY || ONLY === 'list') await listSuite(name, server, page);
    if (!ONLY || ONLY === 'polish') {
      await polishSuite(name, server, browser, counters, page, rondo);
    }
    if (!ONLY || ONLY === 'fields') await fieldsSuite(name, server, page, rondo);
    if (!ONLY || ONLY === 'hours') await hoursSuite(name, server, page, rondo);
    if (!ONLY || ONLY === 'visits') await visitsSuite(name, server, page, rondo);
    if (!ONLY || ONLY === 'script') await scriptSuite(name, server, page);
    if (!ONLY || ONLY === 'delete') await deleteSuite(name, server, page, counters);
    if (!ONLY || ONLY === 'bin') await binSuite(name, server, page);
    check(`${name}: no page errors`, problems.length === 0, problems.join(' | '));
    check(`${name}: no dialogs`, dialogs.length === 0, dialogs.join(' | '));
    const violations = await page.evaluate(() => window.violations);
    check(`${name}: no policy violations`, violations.length === 0, violations.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    server.stop();
  }
}

async function run() {
  if (ONLY !== 'faceid') {
    await engineRun('webkit', webkit);
    await engineRun('chromium', chromium);
  }
  if (!ONLY || ONLY === 'faceid') await faceIdCase();
  finish();
}

run().catch(error => {
  check('the suite runs to the end', false, error.stack);
  finish();
});
