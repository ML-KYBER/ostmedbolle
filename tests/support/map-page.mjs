export const gotoMap = async (page, address, hash = '') => {
  await page.goto(`${address}/kort/${hash}`);
  await page.waitForSelector('html.klar', { timeout: 30000 });
};

/** Runs in the page before its own scripts, by way of addInitScript. */
export const fakeSharing = stub => {
  if (stub) {
    window.__shared = [];
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async data => {
        window.__shared.push(data);
      },
    });
  } else if ('share' in navigator) {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  }
};
