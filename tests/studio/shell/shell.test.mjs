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
} from './safe-areas-and-resizing.mjs';

async function routeExists(server, handling) {
  const reply = await fetch(`${server.base}/api.php?h=${handling}`, {
    headers: { 'Sec-Fetch-Site': 'same-origin', Cookie: `studio=${server.token}` },
  });
  return reply.status !== 404;
}

async function suite(label, browser, server, viewport, real) {
  shared.viewport = viewport;
  shared.label = label;
  shared.real = real;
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
}

(async () => {
  const server = await startSignedIn();
  const real = { mig: await routeExists(server, 'mig'), hjem: await routeExists(server, 'hjem') };
  console.log(
    `routes: mig ${real.mig ? 'real' : 'mocked'}, hjem ${real.hjem ? 'real' : 'mocked'}, other screens: stubs or real as built`,
  );
  try {
    const chrome = await chromium.launch();
    try {
      await suite(
        'chromium 1440',
        chrome,
        server,
        { width: 1440, height: 900 },
        real.mig && real.hjem,
      );
      await suite('chromium 1100', chrome, server, { width: 1100, height: 700 }, false);
      await step('phone held sideways', () => besideTheNotch(chrome, server));
    } finally {
      await chrome.close();
    }
    const safari = await webkit.launch();
    try {
      await suite('webkit 390', safari, server, { width: 390, height: 844 }, real.mig && real.hjem);
    } finally {
      await safari.close();
    }
  } finally {
    server.stop();
  }
  report();
})();
