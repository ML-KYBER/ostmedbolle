import fs from 'node:fs';
import { chromium, webkit } from '../../support/browsers.mjs';
import { freePort } from '../../support/server.mjs';
import { createStudioClient } from '../../support/studio/client.mjs';
import { createStudioSite } from '../../support/studio/site.mjs';
import { check, finish, shared } from './common.mjs';
import { apiKeepsCount, apiPublishes, apiSetsUp } from './publication.mjs';
import { commandLineCatchesTampering } from './command-line.mjs';
import { failedPublications, overlappingPublications } from './failures.mjs';
import { apiAfterARotation, apiCountsWhatWaits, apiRefuses } from './refusals.mjs';
import {
  faceIdBeforePublishing,
  firstPublishFromTheScreen,
  nothingLeftToPublish,
  theSheetSaysWhatChanged,
} from './screen.mjs';
import { aWaitingDevice, othersVerifyTheFile } from './verification.mjs';
import { resumeIn } from './interruption.mjs';

async function runApi(port) {
  shared.port = port;
  shared.site = createStudioSite('studio-publish-api');
  shared.api = createStudioClient(shared.port);
  shared.stop = async () => {};
  try {
    await apiSetsUp();
    await apiPublishes();
    await apiKeepsCount();
    await commandLineCatchesTampering();
    await apiRefuses();
    await apiCountsWhatWaits();
    return await apiAfterARotation();
  } finally {
    await shared.stop();
    fs.rmSync(shared.site.data, { recursive: true, force: true });
  }
}

async function runBrowser(port, fromApi) {
  shared.port = port;
  shared.site = createStudioSite('studio-publish-ui');
  shared.base = `http://localhost:${shared.port}`;
  shared.errors = [];
  shared.violations = [];
  shared.contexts = [];
  shared.stop = async () => {};
  shared.browser = await chromium.launch();
  try {
    shared.fromApi = fromApi;
    await firstPublishFromTheScreen();
    await theSheetSaysWhatChanged();
    await faceIdBeforePublishing();
    await othersVerifyTheFile();
    await aWaitingDevice();
    await nothingLeftToPublish();
  } finally {
    for (const context of shared.contexts) await context.close().catch(() => {});
    await shared.browser.close();
    await shared.stop();
    fs.rmSync(shared.site.data, { recursive: true, force: true });
  }
}

async function main() {
  const port = await freePort();
  let fromApi = null;
  try {
    fromApi = await runApi(port);
  } catch (error) {
    check('api: no exception', false, error?.stack ?? error);
  }
  try {
    await failedPublications(port);
    await overlappingPublications(port);
  } catch (error) {
    check('failures: no exception', false, error?.stack ?? error);
  }
  try {
    await runBrowser(port, fromApi);
  } catch (error) {
    check('browser: no exception', false, error?.stack ?? error);
  }
  for (const [engine, launcher] of [
    ['chromium', chromium],
    ['webkit', webkit],
  ]) {
    try {
      await resumeIn(engine, launcher, port);
    } catch (error) {
      check(`resume ${engine}: no exception`, false, error?.stack ?? error);
    }
  }
  finish();
}

main();
