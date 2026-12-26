import { startSignedIn } from '../../support/studio/server.mjs';
import { check, finish, shared } from './common.mjs';
import { firstSteps, lastSteps, seedAndOpen } from './writing-a-review.mjs';
import { newPlace, startFromAPlace } from './from-a-place-or-a-new-one.mjs';
import {
  auditAddresses,
  computerStayedClean,
  previewStaysPut,
  sameHeight,
} from './the-card-stays-put.mjs';
import { onAPhone } from './on-a-phone.mjs';

async function run() {
  shared.server = await startSignedIn();
  shared.chromiumBrowser = null;
  shared.webkitBrowser = null;
  try {
    await seedAndOpen();
    await firstSteps();
    await lastSteps();
    await startFromAPlace();
    await newPlace();
    await previewStaysPut();
    await sameHeight();
    await auditAddresses();
    await computerStayedClean();
    await onAPhone();
  } finally {
    await shared.chromiumBrowser?.close();
    await shared.webkitBrowser?.close();
    shared.server.stop();
  }
  finish();
}

run().catch(error => {
  check('the suite runs to the end', false, error.message);
  finish();
});
