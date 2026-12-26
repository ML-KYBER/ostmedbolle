import { poll } from './suite.mjs';

// A phone with Face ID, as Chromium's developer tools can pretend to be one.
const PHONE = {
  protocol: 'ctap2',
  ctap2Version: 'ctap2_1',
  transport: 'internal',
  hasResidentKey: true,
  hasUserVerification: true,
  isUserVerified: true,
  hasPrf: true,
  automaticPresenceSimulation: true,
};

/** Gives the page a device that makes passkeys and always says yes. */
export const addAuthenticator = async (page, differences = {}) => {
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('WebAuthn.enable');
  const options = { ...PHONE, ...differences };
  const { authenticatorId } = await devtools.send('WebAuthn.addVirtualAuthenticator', { options });
  return { devtools, authenticatorId };
};

/** Opens an invitation as a new member, with the passkey of the browser's virtual device. */
export const join = async (page, base, code) => {
  await page.goto(`${base}/#invit=${code}`);
  await page.waitForSelector('#invit:not([hidden])', { timeout: 10000 });
  await page.click('#invit-knap');
  await page.waitForSelector('body[data-vis="app"]', { timeout: 20000 });
};

/** What the page itself knows: whether the device is locked and why, and what waits. */
export const stateOf = page =>
  page.evaluate(() =>
    import('/assets/js/core/state.js').then(({ state }) => ({
      locked: state.locked,
      reason: state.lockReason ?? null,
      pending: state.pending,
    })),
  );

/** The state as soon as it is right, or as it is when the time is up. */
export const waitState = (page, isRight) => poll(() => stateOf(page), 30000, isRight);

/** Calls the API from inside the page, with its own cookie and origin. */
export const call = (page, h, body = null, query = '') =>
  page.evaluate(
    ([url, payload]) => {
      const post = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      };
      return fetch(url, payload === null ? {} : post).then(async response => ({
        status: response.status,
        body: await response.json(),
      }));
    },
    [`/api.php?h=${h}${query}`, body],
  );
