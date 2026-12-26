import { createStudioSuite } from '../../support/studio/suite.mjs';

export const { check, finish } = createStudioSuite();

const AUTHENTICATOR = {
  protocol: 'ctap2',
  ctap2Version: 'ctap2_1',
  transport: 'internal',
  hasResidentKey: true,
  hasUserVerification: true,
  isUserVerified: true,
  hasPrf: true,
  automaticPresenceSimulation: true,
};

export function trackPage(page, record) {
  page.on('request', request => {
    record.bodies.push(`${request.url()}\n${request.postData() ?? ''}`);
  });
  page.on('response', async response => {
    if (!response.url().includes('h=ud')) return;
    const headers = await response.allHeaders().catch(() => ({}));
    record.logout.push(headers['clear-site-data'] ?? '');
  });
  page.on('pageerror', error => record.errors.push(`${error.message} ${error.stack ?? ''}`));
  page.on('console', message => {
    if (message.type() === 'error') record.console.push(message.text());
  });
}

export async function addAuthenticator(context, page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: AUTHENTICATOR,
  });
  return { cdp, authenticatorId };
}

export const shared = {};

export const failedOut = url => url.searchParams.get('h') === 'ud';
