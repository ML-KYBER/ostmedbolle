import { createStudioSuite } from '../../support/studio/suite.mjs';

export const { check, finish } = createStudioSuite();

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

export const shared = {};

export const failedOut = url => url.searchParams.get('h') === 'ud';
