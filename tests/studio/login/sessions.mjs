import { setTimeout as pause } from 'node:timers/promises';
import { check, shared, trackPage } from './common.mjs';
import { addAuthenticator } from '../../support/studio/member-page.mjs';

export async function sessionsEnd() {
  const expired = await shared.page.evaluate(() =>
    import('/assets/js/core/api-client.js').then(api =>
      api.post('trin-start').then(
        () => 'passed',
        error => error.code,
      ),
    ),
  );
  await shared.page.waitForSelector('body[data-vis="login"]', { timeout: 5000 });
  check(
    'idle: after 30 minutes the next request is 401 and login shows',
    expired === 'ind' && (await shared.page.getAttribute('#login', 'data-tilstand')) === 'ude',
  );
  await shared.page.click('#ind-knap');
  await shared.page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
  check('idle: logging in again returns to the app', await shared.page.locator('#app').isVisible());

  let alive = true;
  for (let step = 0; step < 25; step += 1) {
    shared.advance(1700);
    const me = await shared.page.evaluate(() =>
      fetch('/api.php?h=mig').then(response => response.json()),
    );
    alive = alive && me.inde === true;
  }
  check('12 hours: an active session lives', alive);
  shared.advance(1700);
  await shared.page.reload();
  await shared.page.waitForSelector('body[data-klar]', { timeout: 10000 });
  check(
    '12 hours: then login shows',
    (await shared.page.getAttribute('body', 'data-vis')) === 'login',
  );

  shared.advance(3601);
  await shared.page.evaluate(() => {
    window.__studioHold = null;
    navigator.credentials.get = () =>
      new Promise((resolve, reject) => {
        window.__studioHold = reject;
      });
  });
  await shared.page.click('#ind-knap');
  await shared.page.waitForSelector('#login[data-tilstand="venter"]', { timeout: 5000 });
  check(
    'waiting: says it waits for Face ID',
    (await shared.page.textContent('#ind-besked')) === 'Venter på Face ID.' &&
      (await shared.page.locator('#ind-knap').isDisabled()),
  );
  await pause(700);
  await shared.page.evaluate(() =>
    window.__studioHold(new DOMException('Afbrudt', 'NotAllowedError')),
  );
  await shared.page.waitForSelector('#login[data-tilstand="afbrudt"]', { timeout: 5000 });
  check(
    'cancelled: plain message and the button works again',
    (await shared.page.textContent('#ind-besked')).startsWith('Det blev afbrudt') &&
      (await shared.page.locator('#ind-knap').isEnabled()),
  );

  await shared.page.reload();
  await shared.page.waitForSelector('body[data-klar]', { timeout: 10000 });
  await shared.page.click('#ind-knap');
  await shared.page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
  const refusedRemoval = shared.cli('fjern', 'Test A');
  check(
    'fjern: the only copy of the team key is not removed by accident',
    refusedRemoval.code === 1 && refusedRemoval.out.includes('den eneste kopi af holdets nøgle'),
    refusedRemoval.out,
  );
  const removed = shared.cli('fjern', 'Test A', '--alligevel');
  const afterRemove = await shared.page.evaluate(() =>
    import('/assets/js/core/api-client.js').then(api =>
      api.post('trin-start').then(
        () => 'passed',
        error => `${error.status} ${error.code}`,
      ),
    ),
  );
  await shared.page.waitForSelector('body[data-vis="login"]', { timeout: 5000 });
  check(
    'fjern: the removed member gets 401 on the next request',
    removed.code === 0 && afterRemove === '401 ind',
  );
  await shared.page.click('#ind-knap');
  await shared.page.waitForSelector('#login[data-tilstand="fejl"]', { timeout: 15000 });
  check(
    'failed: a removed passkey gets a plain failure',
    (await shared.page.textContent('#ind-besked')) === 'Det lykkedes ikke. Prøv igen.',
  );

  const bare = await shared.browser.newContext({ viewport: { width: 390, height: 844 } });
  const empty = await bare.newPage();
  trackPage(empty, shared.record);
  await addAuthenticator(empty);
  await empty.goto(`${shared.base}/`);
  await empty.waitForSelector('body[data-klar]', { timeout: 10000 });
  await empty.click('#ind-knap');
  await empty.waitForSelector('#login:not([data-tilstand="venter"]):not([data-tilstand="klar"])', {
    timeout: 20000,
  });
  check(
    'no passkeys: says this device has none',
    (await empty.getAttribute('#login', 'data-tilstand')) === 'ingen',
    await empty.textContent('#ind-besked'),
  );
  await bare.close();

  const bad = await shared.browser.newContext({ viewport: { width: 390, height: 844 } });
  const wrong = await bad.newPage();
  trackPage(wrong, shared.record);
  await addAuthenticator(wrong);
  await wrong.goto(`${shared.base}/#invit=${shared.code}`);
  await wrong.waitForSelector('body[data-klar]', { timeout: 10000 });
  check(
    'a used invite shows a plain message',
    (await wrong.getAttribute('#login', 'data-tilstand')) === 'invit-fejl' &&
      (await wrong.locator('#invit').isHidden()),
  );
  await bad.close();
  await shared.context.close();
}
