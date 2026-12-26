import http from 'node:http';
import { chromium, webkit } from '../../support/browsers.mjs';
import {
  NO_ID,
  canvasOf,
  check,
  dataOf,
  downloadOf,
  eventually,
  expectedCaption,
  isBlue,
  isRed,
  jpegInfo,
  makeJpeg,
  mouseDrag,
  openCard,
  openContext,
  pickPhoto,
  pixel,
  step,
  withExif,
} from './common.mjs';
import { heightsCheck, pillsCheck } from './the-card-fits.mjs';
import { exportSuite } from './exporting-the-data.mjs';

export async function outputs(label, page) {
  const feed = await downloadOf(page, 'Hent billede');
  const feedInfo = jpegInfo(feed.buffer);
  check(
    `${label}: feed is a JPEG of 1080x1350`,
    feedInfo.valid && feedInfo.width === 1080 && feedInfo.height === 1350,
    `${feedInfo.width}x${feedInfo.height}`,
  );
  check(
    `${label}: feed has no EXIF segment`,
    !feedInfo.markers.includes(0xe1) && !feed.buffer.includes(Buffer.from('Exif')),
    feedInfo.markers.join(','),
  );
  check(`${label}: feed file name`, /^bmo-[a-z0-9-]+-opslag\.jpg$/.test(feed.name), feed.name);
  await page.getByRole('button', { name: 'Story 9:16' }).click();
  await page.waitForSelector('canvas[data-format="story"]');
  const story = await downloadOf(page, 'Hent billede');
  const storyInfo = jpegInfo(story.buffer);
  check(
    `${label}: story is a JPEG of 1080x1920`,
    storyInfo.valid && storyInfo.width === 1080 && storyInfo.height === 1920,
    `${storyInfo.width}x${storyInfo.height}`,
  );
  check(
    `${label}: story has no EXIF segment`,
    !storyInfo.markers.includes(0xe1) && !story.buffer.includes(Buffer.from('Exif')),
    storyInfo.markers.join(','),
  );
  check(`${label}: story file name`, /^bmo-[a-z0-9-]+-story\.jpg$/.test(story.name), story.name);
  const size = await dataOf(page);
  check(`${label}: story canvas size`, size.width === 1080 && size.height === 1920);
}

export async function shareAndCopy(label, page, caption, readBack) {
  await page.getByRole('button', { name: 'Del billedet' }).click();
  const shared = await eventually(() => page.evaluate(() => window.shared ?? null));
  check(
    `${label}: the share sheet gets a JPEG file`,
    shared &&
      shared.type === 'image/jpeg' &&
      /\.jpg$/.test(shared.name) &&
      shared.size > 1000 &&
      shared.head.join() === '255,216,255',
    JSON.stringify(shared),
  );
  await page.getByRole('button', { name: 'Kopiér' }).click();
  const copied = await eventually(() => page.evaluate(() => window.copied ?? null));
  check(`${label}: the caption is handed to the clipboard`, copied === caption, copied);
  const toast = await eventually(async () =>
    (await page.locator('#toast').innerText()).includes('kopieret'),
  );
  check(
    `${label}: the screen says it was copied`,
    toast === true,
    await page.locator('#toast').innerText(),
  );
  if (readBack) {
    const read = await readBack(page);
    check(`${label}: the caption is on the clipboard`, read === caption, read);
  }
  const shown = await page.locator('.tekstboks').innerText();
  check(`${label}: the caption on screen`, shown === caption, shown);
}

async function pasteBack(page) {
  await page.evaluate(() => {
    const field = document.createElement('textarea');
    field.id = 'paste-probe';
    document.body.append(field);
    field.focus();
  });
  await page.keyboard.press('ControlOrMeta+V');
  const read = await page.locator('#paste-probe').inputValue();
  await page.evaluate(() => document.querySelector('#paste-probe').remove());
  return read;
}

async function readFromOtherPage(page) {
  const probe = await new Promise(resolve => {
    const server = http.createServer((request, response) => {
      response.setHeader('Content-Type', 'text/html');
      response.end('<!doctype html><title>probe</title>');
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
  const origin = `http://localhost:${probe.address().port}`;
  try {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    const other = await page.context().newPage();
    await other.goto(origin);
    await other.bringToFront();
    const text = await other.evaluate(() => navigator.clipboard.readText());
    await other.close();
    return text;
  } finally {
    probe.close();
  }
}

export async function noExtraRequests(label, log, since) {
  const after = log.requests.slice(since);
  check(
    `${label}: nothing is requested while the photo is worked on`,
    after.length === 0,
    after.map(r => r.url).join(' '),
  );
}

export async function networkClean(label, server, log) {
  const strange = log.requests.filter(request => {
    const url = new URL(request.url);
    const same = url.origin === server.base;
    const assetOrApi =
      ['/', '/api.php', '/manifest.webmanifest'].includes(url.pathname) ||
      url.pathname.startsWith('/assets/');
    return !same || !assetOrApi || request.method !== 'GET' || request.body !== null;
  });
  check(
    `${label}: only same-origin GETs for the page, its files and the API`,
    strange.length === 0,
    strange.map(r => `${r.method} ${r.url}`).join(' '),
  );
  const bytes = log.requests.filter(
    request => request.body && request.body.includes(Buffer.from([0xff, 0xd8, 0xff])),
  );
  check(`${label}: no request holds image bytes`, bytes.length === 0);
  const calls = log.requests.filter(request => request.url.includes('/api.php'));
  check(
    `${label}: the API calls are JSON reads`,
    calls.every(request => request.type === 'fetch'),
    calls.map(r => r.type).join(','),
  );
}

export async function objectUrlsClean(label, page) {
  const done = await eventually(
    () =>
      page.evaluate(() => {
        const { made, revoked } = window.objectUrls;
        return made.length > 0 && made.every(url => revoked.includes(url));
      }),
    16000,
  );
  const counts = await page.evaluate(() => [
    window.objectUrls.made.length,
    window.objectUrls.revoked.length,
  ]);
  check(`${label}: every object URL is revoked`, done, counts.join('/'));
}

export async function mainSuite(engine, server, visit, place, red) {
  const caption = expectedCaption(place, visit);
  const browser = await (engine === 'chromium' ? chromium : webkit).launch();
  try {
    const { context, page, log } = await openContext(browser, server, {
      viewport: { width: 1280, height: 900 },
      acceptDownloads: true,
    });
    if (engine === 'chromium')
      await context.grantPermissions(['clipboard-write'], { origin: server.base });
    const label = `${engine} desktop`;
    await step(`${label}: the card`, async () => {
      await openCard(page, server, `#instagram/${visit.id}`);
      const first = await dataOf(page);
      check(
        `${label}: starts as a 1080x1350 post`,
        first.width === 1080 &&
          first.height === 1350 &&
          first.format === 'opslag' &&
          first.photo === 'nej',
        JSON.stringify(first),
      );
      check(
        `${label}: the canvas takes no scroll or zoom gestures`,
        first.touchAction === 'none',
        first.touchAction,
      );
      const title = await page.locator('section[data-skaerm="instagram"] .top h2').innerText();
      check(`${label}: the heading names the place`, title.startsWith(place.navn), title);
      check(
        `${label}: the back link goes to the place`,
        (await page.locator('section[data-skaerm="instagram"] .top a').getAttribute('href')) ===
          `#sted/${place.id}`,
      );
      const hints = await page.locator('.ig-plads').isVisible();
      check(`${label}: the photo hint shows before a photo`, hints);
      check(
        `${label}: the zoom slider waits for a photo`,
        !(await page.locator('.ig-zoom input').isVisible()),
      );
      await heightsCheck(label, page);
      await pillsCheck(label, page, 'opslag');
      await page.getByRole('button', { name: 'Story 9:16' }).click();
      await page.waitForSelector('canvas[data-format="story"]');
      await pillsCheck(label, page, 'story');
      await page.getByRole('button', { name: 'Opslag 4:5' }).click();
      await page.waitForSelector('canvas[data-format="opslag"]');
    });
    await step(`${label}: the photo`, async () => {
      await pickPhoto(page, red);
      const mark = log.requests.length;
      check(`${label}: the hint goes away`, !(await page.locator('.ig-plads').isVisible()));
      check(
        `${label}: left half red, right half blue`,
        isRed(await pixel(page, 300, 600)) && isBlue(await pixel(page, 780, 600)),
        JSON.stringify([await pixel(page, 300, 600), await pixel(page, 780, 600)]),
      );
      await mouseDrag(page, 200);
      const moved = await dataOf(page);
      check(`${label}: a mouse drag moves the photo`, moved.x > 0.5 && moved.x < 0.6, moved.x);
      check(
        `${label}: the photo follows the pointer`,
        isRed(await pixel(page, 600, 600)) && isBlue(await pixel(page, 800, 600)),
        JSON.stringify([await pixel(page, 600, 600), await pixel(page, 800, 600)]),
      );
      await mouseDrag(page, 400);
      const far = await dataOf(page);
      check(`${label}: the photo stops at the edge`, far.x === 1, far.x);
      const edges = [await pixel(page, 2, 600), await pixel(page, 1077, 600)];
      check(
        `${label}: no gap shows after a hard drag`,
        edges.every(value => value[3] === 255),
        JSON.stringify(edges),
      );
      await canvasOf(page).focus();
      await page.keyboard.press('ArrowLeft');
      check(`${label}: an arrow key moves the photo`, (await dataOf(page)).x < 1);
      await page.locator('.ig-zoom input').evaluate(input => {
        input.value = '2';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await eventually(async () => (await dataOf(page)).zoom === 2);
      check(`${label}: the slider zooms`, (await dataOf(page)).zoom === 2);
      const covered = [
        await pixel(page, 2, 600),
        await pixel(page, 1077, 600),
        await pixel(page, 540, 2),
      ];
      check(
        `${label}: zoomed in still covers the card`,
        covered.every(value => value[3] === 255),
        JSON.stringify(covered),
      );
      await outputs(label, page);
      await shareAndCopy(
        label,
        page,
        caption,
        engine === 'chromium' ? readFromOtherPage : pasteBack,
      );
      await noExtraRequests(label, log, mark);
      await objectUrlsClean(`${label} photo page`, page);
    });
    await step(`${label}: a photo with an EXIF orientation is turned upright`, async () => {
      const upright = await page.evaluate(
        async bytes => {
          const { loadPhoto } = await import('/assets/js/instagram/card-photo.js');
          const photo = await loadPhoto(
            new File([new Uint8Array(bytes)], 'v.jpg', { type: 'image/jpeg' }),
          );
          return [photo.width, photo.height];
        },
        Array.from(withExif(await makeJpeg(page, 40, 20), 6)),
      );
      check(
        `${label}: orientation 6 gives 20x40`,
        upright[0] === 20 && upright[1] === 40,
        upright.join('x'),
      );
      const cleaned = Buffer.from(
        await page.evaluate(async bytes => {
          const { stripMetadata } = await import('/assets/js/instagram/jpeg-clean.js');
          return Array.from(stripMetadata(new Uint8Array(bytes)));
        }, Array.from(red)),
      );
      const before = jpegInfo(red);
      const after = jpegInfo(cleaned);
      check(
        `${label}: stripping removes the GPS block and keeps the picture`,
        before.markers.includes(0xe1) &&
          !after.markers.includes(0xe1) &&
          after.width === 400 &&
          after.height === 300 &&
          !cleaned.includes(Buffer.from('Exif')),
        after.markers.join(','),
      );
      const decoded = await page.evaluate(async bytes => {
        const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }));
        const image = new Image();
        image.src = url;
        await image.decode();
        URL.revokeObjectURL(url);
        return [image.naturalWidth, image.naturalHeight];
      }, Array.from(cleaned));
      check(
        `${label}: the stripped JPEG still opens`,
        decoded[0] === 400 && decoded[1] === 300,
        decoded.join('x'),
      );
    });
    await step(`${label}: Eksport`, async () => exportSuite(label, page, server));
    await step(`${label}: a visit that does not exist`, async () => {
      await page.goto('about:blank');
      await page.goto(`${server.base}/#instagram/${NO_ID}`);
      await page.getByText('Den anmeldelse findes ikke.').waitFor();
      check(`${label}: no card for an unknown visit`, (await canvasOf(page).count()) === 0);
    });
    await step(`${label}: a place hint finds the visit quickly`, async () => {
      await page.goto('about:blank');
      const mark = log.requests.length;
      await page.goto(`${server.base}/#instagram/${visit.id}?sted=${place.id}`);
      await page.waitForSelector('canvas[data-format]', { timeout: 20000 });
      const calls = log.requests.slice(mark).filter(r => r.url.includes('h=steder'));
      check(`${label}: the hint skips the list`, calls.length === 0, calls.length);
    });
    await networkClean(label, server, log);
    const violations = await page.evaluate(() => window.violations);
    check(`${label}: no content policy violation`, violations.length === 0, violations.join(' | '));
    check(`${label}: no console errors`, log.problems.length === 0, log.problems.join(' | '));
    await context.close();

    const plain = await openContext(
      browser,
      server,
      { viewport: { width: 1280, height: 900 } },
      { share: false },
    );
    await plain.page.addInitScript(() =>
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }),
    );
    await step(`${label}: no share button without a share sheet`, async () => {
      await openCard(plain.page, server, `#instagram/${visit.id}`);
      check(
        `${label}: the share button is left out`,
        (await plain.page.getByRole('button', { name: 'Del billedet' }).count()) === 0,
      );
    });
    await plain.context.close();
  } finally {
    await browser.close();
  }
}
