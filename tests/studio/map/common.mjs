import { createStudioSuite, poll } from '../../support/studio-suite.mjs';

export const { check, step, finish } = createStudioSuite();

export const eventually = (ask, ms = 15000) => poll(ask, ms);

export const START = { lat: 55.693209, lon: 12.55229 };

export const FAR = { lat: 55.7101, lon: 12.5902 };

export async function newPage(browser, server, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1000, height: 900 },
    ...options,
  });
  await context.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const seen = { problems: [], requests: [], statuses: [] };
  page.on(
    'console',
    message =>
      message.type() === 'error' &&
      !/status of 40[39]/.test(message.text()) &&
      seen.problems.push(message.text()),
  );
  page.on('pageerror', error => seen.problems.push(`pageerror ${error.message}`));
  // The map drops the tiles it no longer needs when it moves, so a cancelled request is no error.
  page.on('requestfailed', request => {
    const { errorText } = request.failure();
    if (!/cancel|abort/i.test(errorText)) {
      seen.problems.push(`failed ${request.url()} ${errorText}`);
    }
  });
  page.on('request', request => seen.requests.push(new URL(request.url()).pathname));
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.pathname.startsWith('/assets/map/')) {
      seen.statuses.push(`${response.status()} ${url.pathname}`);
    }
  });
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.violations.push(
        `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}`,
      );
    });
  });
  return { context, page, seen };
}

export async function open(page, server, hash) {
  await page.goto('about:blank');
  await page.goto(`${server.base}/${hash}`, { waitUntil: 'load' });
  await page.waitForSelector('body[data-klar]', { timeout: 8000 });
}

export const mapRequests = seen => seen.requests.filter(url => url.startsWith('/assets/map/'));

export async function drawn(page, which) {
  let last = null;
  const found = await eventually(async () => {
    last = await page.evaluate(
      name =>
        new Promise(resolve => {
          const map = name === 'picker' ? window.picker.map : window[name].node.map;
          map.once('render', () => {
            const gl = map.getCanvas().getContext('webgl2');
            const width = gl.drawingBufferWidth;
            const height = gl.drawingBufferHeight;
            const pixels = new Uint8Array(width * height * 4);
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            const counts = new Map();
            for (let index = 0; index < pixels.length; index += 16) {
              const key =
                ((pixels[index] >> 4) << 8) |
                ((pixels[index + 1] >> 4) << 4) |
                (pixels[index + 2] >> 4);
              counts.set(key, (counts.get(key) ?? 0) + 1);
            }
            const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
            resolve({ colours: counts.size, top: Math.max(...counts.values()) / total });
          });
          map.triggerRepaint();
        }),
      which,
    );
    return last.colours >= 8 && last.top < 0.93;
  });
  return { found, last };
}

export async function mountPicker(page, point, opened = true, width = 420) {
  return page.evaluate(
    async ({ point, width, opened }) => {
      const { pinPicker } = await import('/assets/js/places/studio-map.js');
      window.moves = [];
      const host = document.createElement('div');
      host.id = 'harness';
      host.style.setProperty('width', `${width}px`);
      host.style.setProperty('margin', '20px');
      document.querySelector('#indhold').prepend(host);
      const picker = pinPicker({ ...point, onChange: next => window.moves.push(next) });
      window.picker = picker;
      host.append(picker);
      if (opened) await picker.open();
      return true;
    },
    { point, width, opened },
  );
}

export const centerOf = page =>
  page.evaluate(() => {
    const { lat, lng } = window.picker.map.getCenter();
    return { lat, lon: lng };
  });

export const near = (a, b, eps = 1e-5) =>
  Math.abs(a.lat - b.lat) < eps && Math.abs(a.lon - b.lon) < eps;
