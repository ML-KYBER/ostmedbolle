import fs from 'node:fs';
import { chromium } from '../../support/browsers.mjs';
import { freePort } from '../../support/server.mjs';
import { createStudioClient } from '../../support/studio-client.mjs';
import { createStudioSite } from '../../support/studio-site.mjs';
import { check, finish, shared } from './common.mjs';
import { apiAsksWho, apiStaysGreen, apiTurnsGreen } from './the-checks-answer.mjs';
import { apiShowsTheLog, apiTellsNoSecrets } from './nothing-secret-in-the-answers.mjs';
import { uiExplainsEachRow, uiShowsEightRows } from './the-security-screen.mjs';
import { uiHelps, uiShowsTheLog, uiWarns } from './the-logbook-on-screen.mjs';
import { runSmall } from './a-small-database.mjs';

async function runApi(port) {
  shared.port = port;
  shared.site = createStudioSite('studio-security-api');
  shared.api = createStudioClient(shared.port);
  shared.stop = async () => {};
  try {
    await apiAsksWho();
    await apiStaysGreen();
    await apiTurnsGreen();
    await apiTellsNoSecrets();
    await apiShowsTheLog();
  } finally {
    await shared.stop();
    fs.rmSync(shared.site.data, { recursive: true, force: true });
  }
}

async function runBrowser(port) {
  shared.port = port;
  shared.site = createStudioSite('studio-security-ui');
  shared.base = `http://localhost:${shared.port}`;
  shared.errors = [];
  shared.violations = [];
  shared.stop = async () => {};
  shared.browser = await chromium.launch();
  try {
    await uiShowsEightRows();
    await uiExplainsEachRow();
    await uiShowsTheLog();
    await uiWarns();
    await uiHelps();
  } finally {
    await shared.browser.close();
    await shared.stop();
    fs.rmSync(shared.site.data, { recursive: true, force: true });
  }
}

async function main() {
  const port = await freePort();
  for (const [name, run] of [
    ['api', runApi],
    ['small', runSmall],
    ['ui', runBrowser],
  ]) {
    try {
      await run(port);
    } catch (error) {
      check(`${name}: no exception`, false, error?.stack ?? error);
    }
  }
  finish();
}

main();
