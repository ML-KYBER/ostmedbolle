import { randomBytes } from 'node:crypto';
import { check, failedOut, shared, trackPage } from './common.mjs';
import { addAuthenticator } from '../../support/studio/member-page.mjs';

export async function joiningByInvitation() {
  shared.context = await shared.browser.newContext({ viewport: { width: 1280, height: 800 } });
  await shared.context.exposeBinding('__studioTest', (source, kind, value) => {
    if (kind === 'prf') shared.record.prf.push(value);
    if (kind === 'violation') shared.record.violations.push(value);
    if (kind === 'get') shared.record.gets += 1;
  });
  await shared.context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', event =>
      window.__studioTest('violation', `${event.violatedDirective} ${event.blockedURI}`),
    );
    const container = navigator.credentials;
    if (!container) return;
    const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    const grab = credential => {
      const first = credential?.getClientExtensionResults?.()?.prf?.results?.first;
      if (first) {
        const bytes = ArrayBuffer.isView(first)
          ? new Uint8Array(first.buffer, first.byteOffset, first.byteLength)
          : new Uint8Array(first);
        window.__studioTest('prf', hex(bytes));
      }
      return credential;
    };
    const create = container.create.bind(container);
    const get = container.get.bind(container);
    container.create = options => create(options).then(grab);
    container.get = options => {
      window.__studioTest('get', '');
      return get(options).then(grab);
    };
  });
  shared.page = await shared.context.newPage();
  trackPage(shared.page, shared.record);
  await addAuthenticator(shared.page);

  const invite = shared.cli('inviter', 'Test A');
  shared.code = /#invit=([A-Za-z0-9_-]{43})/.exec(invite.out)?.[1];
  check('cli: inviter prints a link', invite.code === 0 && shared.code, invite.out);
  const planted = randomBytes(32).toString('base64url');
  await shared.context.addCookies([{ name: 'studio', value: planted, url: shared.base }]);

  await shared.page.goto(`${shared.base}/#invit=${shared.code}`);
  await shared.page.waitForSelector('#invit:not([hidden])', { timeout: 10000 });
  check(
    'invite: names the invitee',
    (await shared.page.textContent('#invit-navn')) === 'Velkommen, Test A',
  );
  check(
    'invite: the code leaves the address bar',
    !shared.page.url().includes('invit'),
    shared.page.url(),
  );
  check('invite: the login button gives way', await shared.page.locator('#ind-knap').isHidden());
  await shared.page.click('#invit-knap');
  await shared.page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
  check('register: the app shows', await shared.page.locator('#app').isVisible());
  const cookies = await shared.context.cookies(shared.base);
  const session = cookies.find(cookie => cookie.name === 'studio');
  check(
    'register: a new session cookie, not the planted one',
    session && session.value !== planted && session.httpOnly && session.sameSite === 'Strict',
    JSON.stringify(session),
  );
  const chip = shared.page.locator('#medlem-chip .navn');
  const shellBuilt = (await chip.count()) > 0;
  if (shellBuilt)
    check('register: the shell shows the member', (await chip.textContent()) === 'Test A');
  else console.log('note: the shell is a stub, member chip not checked');

  await shared.page.reload();
  await shared.page.waitForSelector('body[data-klar]', { timeout: 10000 });
  check('reload: stays logged in', (await shared.page.getAttribute('body', 'data-vis')) === 'app');

  shared.logoutLink = shared.page.locator('#medlem-chip a[href="#login"]');
}

export async function loggingOut() {
  const clickLogout = async () => {
    if ((await shared.logoutLink.count()) > 0) await shared.logoutLink.click();
    else {
      console.log('note: no member chip, logout through a synthetic #login link');
      await shared.page.evaluate(() => {
        const link = document.createElement('a');
        link.href = '#login';
        document.body.append(link);
        link.click();
      });
    }
  };
  await shared.page.route(failedOut, route =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: '{"ok":false,"fejl":"server"}',
    }),
  );
  await clickLogout();
  const saidSo = await shared.page
    .waitForSelector('#login[data-tilstand="ud-fejl"]', { timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  check(
    'logout: a failed ud says so plainly and leaves the app',
    saidSo &&
      (await shared.page.getAttribute('body', 'data-vis')) === 'login' &&
      /ikke logget ud/.test(await shared.page.textContent('#ind-besked')),
    await shared.page.textContent('#ind-besked'),
  );
  await shared.page.unroute(failedOut);
  await shared.page.reload();
  await shared.page.waitForSelector('body[data-klar]', { timeout: 10000 });
  check(
    'logout: after a failed ud the session is still there, as the message said',
    (await shared.page.getAttribute('body', 'data-vis')) === 'app',
  );
  await shared.page.evaluate(() => {
    localStorage.setItem('studio-holdnoegle', '7');
    localStorage.setItem('andet', 'x');
  });
  const navigation = shared.page.waitForNavigation({ timeout: 15000 });
  await clickLogout();
  await navigation;
  await shared.page.waitForSelector('body[data-klar]', { timeout: 10000 });
  check(
    'logout: back on the login screen',
    (await shared.page.getAttribute('body', 'data-vis')) === 'login' &&
      (await shared.page.getAttribute('#login', 'data-tilstand')) === 'klar',
  );
  check(
    'logout: Clear-Site-Data sent',
    shared.record.logout.includes('"cache", "cookies", "storage"'),
    shared.record.logout.join(' | '),
  );
  check(
    'logout: the cookie is gone',
    !(await shared.context.cookies(shared.base)).some(
      cookie => cookie.name === 'studio' && cookie.value,
    ),
  );
  check('ready: no message', (await shared.page.textContent('#ind-besked')) === '');
  const left = await shared.page.evaluate(() => JSON.stringify({ ...localStorage }));
  check(
    'logout: only the number of the team key is left on the phone',
    left === '{"studio-holdnoegle":"7"}',
    left,
  );

  const before = shared.record.gets;
  await shared.page.click('#ind-knap');
  await shared.page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
  check(
    'login: one tap, one Face ID',
    shared.record.gets === before + 1,
    shared.record.gets - before,
  );

  shared.firstTry = await shared.page.evaluate(() =>
    import('/assets/js/core/api-client.js').then(api => api.post('test-trin', { tal: 1 })),
  );
}
