import { chromium, webkit } from '../../support/browsers.mjs';
import { startSignedIn } from '../../support/studio/server.mjs';
import { report, shared, step } from './common.mjs';
import { signingIn, theChecksLoad } from './signing-in-and-home.mjs';
import { publishingNow } from './publishing-from-the-shell.mjs';
import { focusAndTheme, movingBetweenScreens } from './moving-between-screens.mjs';
import { sheetsAndBars, toastsAndShortcuts } from './toasts-sheets-and-bars.mjs';
import {
  besideTheNotch,
  phoneEdges,
  ringsAndResizing,
  screensThatFail,
  theServersOwnAnswers,
} from './safe-areas-and-resizing.mjs';

async function suite(label, browser, server, viewport) {
  shared.viewport = viewport;
  shared.label = label;
  shared.browser = browser;
  shared.server = server;
  await signingIn();
  await theChecksLoad();
  await publishingNow();
  await movingBetweenScreens();
  await focusAndTheme();
  await toastsAndShortcuts();
  await sheetsAndBars();
  await phoneEdges();
  await ringsAndResizing();
  await screensThatFail();
  await theServersOwnAnswers();
}

(async () => {
  const server = await startSignedIn();
  try {
    const chrome = await chromium.launch();
    try {
      await suite('chromium 1440', chrome, server, { width: 1440, height: 900 });
      await suite('chromium 1100', chrome, server, { width: 1100, height: 700 });
      await step('phone held sideways', () => besideTheNotch(chrome, server));
    } finally {
      await chrome.close();
    }
    const safari = await webkit.launch();
    try {
      await suite('webkit 390', safari, server, { width: 390, height: 844 });
    } finally {
      await safari.close();
    }
  } finally {
    server.stop();
  }
  report();
})();
