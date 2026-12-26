import { devices, chromium, webkit } from '../browsers.mjs';
import { installColors } from '../colors.mjs';
import { walkTo } from '../town/walk.mjs';
import { openVisitor } from '../visitor.mjs';

const small = { ...devices['iPhone 13'], deviceScaleFactor: 1 };

export const DEVICES = {
  pc: { engine: chromium, options: { viewport: { width: 1440, height: 900 } } },
  iphone: { engine: webkit, options: small },
  se: { engine: webkit, options: { ...small, viewport: { width: 320, height: 568 } } },
};

/** A visitor in the town; `files` lists every path the page has asked for. */
export const openTown = async (browser, base, kind, { dark = false, calm = false } = {}) => {
  const visit = await openVisitor(browser, base, {
    device: { ...DEVICES[kind].options, reducedMotion: calm ? 'reduce' : 'no-preference' },
    dark,
    store: { 'bmo-herold': '1', 'bmo-by-ost': '["g1"]' },
  });
  const { page } = visit;
  const files = [];
  page.on('request', request => files.push(new URL(request.url()).pathname));
  await page.goto(`${base}/`);
  await page.waitForSelector('.gade.spil .by-chip');
  await page.evaluate(async () => {
    window.__disco = (await import('/assets/js/front/state.js')).disco;
  });
  return { ...visit, files };
};

export const standAt = async (page, stop) => {
  await walkTo(page, stop, true);
  await page.waitForFunction(
    to => document.querySelector('.gade').dataset.stop === String(to),
    stop,
  );
};

export const typeBmo = page => page.keyboard.type('bmo');

export const started = page =>
  page.waitForFunction(() => document.documentElement.classList.contains('disco'), null, {
    timeout: 5000,
  });

export const atSecond = (page, seconds) =>
  page.waitForFunction(wanted => window.__disco.on && window.__disco.t >= wanted, seconds, {
    polling: 50,
    timeout: 15000,
  });

export const ended = page =>
  page.waitForFunction(() => !window.__disco.on, null, { polling: 50, timeout: 15000 });

/** What the disco has left on the page: elements, classes, styles and running animations. */
export const traces = page =>
  page.evaluate(() => {
    const left = [];
    for (const element of document.querySelectorAll('[class*="disko"]'))
      left.push(`.${element.getAttribute('class')}`);
    if (document.documentElement.classList.contains('disco')) left.push('root.disco');
    if (document.querySelector('.gade').dataset.takt !== undefined) left.push('data-takt');
    for (const element of document.querySelectorAll('.logo img, .ring'))
      for (const property of ['scale', 'rotate', 'filter'])
        if (element.style[property])
          left.push(`${element.className || element.tagName} ${property}`);
    for (const animation of document.getAnimations())
      if (animation.effect?.getTiming().duration === 10000) left.push('animation');
    return left;
  });

/** A page of its own that reads the pixels of screenshots: `work` gets the decoded image. */
export const pictureReader = async browser => {
  const context = await browser.newContext();
  await installColors(context);
  const page = await context.newPage();
  const read = (buffer, work, argument) =>
    page.evaluate(
      async ([data, body, extra]) => {
        const picture = new Image();
        picture.src = `data:image/png;base64,${data}`;
        await picture.decode();
        const canvas = document.createElement('canvas');
        canvas.width = picture.width;
        canvas.height = picture.height;
        const drawing = canvas.getContext('2d', { willReadFrequently: true });
        drawing.drawImage(picture, 0, 0);
        const image = drawing.getImageData(0, 0, picture.width, picture.height);
        return new Function('image', 'argument', `return (${body})(image, argument)`)(image, extra);
      },
      [buffer.toString('base64'), work.toString(), argument],
    );
  return { read, close: () => context.close() };
};

export const meanColor = (image, box) => {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = Math.max(0, box[1] | 0); y < Math.min(image.height, box[3]); y += 2)
    for (let x = Math.max(0, box[0] | 0); x < Math.min(image.width, box[2]); x += 2) {
      const i = (y * image.width + x) * 4;
      r += image.data[i];
      g += image.data[i + 1];
      b += image.data[i + 2];
      n++;
    }
  return [r / n, g / n, b / n];
};

export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
