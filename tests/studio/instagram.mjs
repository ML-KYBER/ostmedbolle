import { spawn, spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit, devices } from '../support/browsers.mjs';
import { ROOT } from '../support/paths.mjs';

const build = path.resolve(process.env.STUDIO_BUILD || path.join(ROOT, 'studio', 'dist'));
const NO_ID = '0123456789abcdef';
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${String(detail).slice(0, 300)}`}`);
}

async function step(name, fn) {
  try {
    await fn();
  } catch (error) {
    fail += 1;
    console.log(`FAIL ${name}: ${String(error.message).split('\n')[0]}`);
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function startServer() {
  const port = await freePort();
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-instagram-'));
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(build, 'public'),
      path.join(ROOT, 'tests/support/studio-router.php'),
    ],
    {
      env: {
        ...process.env,
        STUDIO_DATA: data,
        STUDIO_PORT: String(port),
        PHP_CLI_SERVER_WORKERS: '4',
      },
      stdio: 'ignore',
      detached: true,
    },
  );
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const reachable = await new Promise(resolve => {
      const socket = net.connect(port, '127.0.0.1', () => {
        socket.destroy();
        resolve(true);
      });
      socket.on('error', () => resolve(false));
    });
    if (reachable) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const env = {
    ...process.env,
    STUDIO_TEST: '1',
    STUDIO_DATA: data,
    STUDIO_APP: path.join(build, 'app'),
  };
  return {
    base: `http://localhost:${port}`,
    data,
    env,
    token: execFileSync('php', [path.join(ROOT, 'tests/support/studio-session.php'), 'Test A'], {
      env,
      encoding: 'utf8',
    }).trim(),
    stop() {
      process.kill(-child.pid, 'SIGTERM');
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
}

function seed(server) {
  const text = execFileSync('node', [path.join(ROOT, 'studio', 'places-to-json.mjs')], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-instagram-seed-'));
  const file = path.join(folder, 'steder.json');
  fs.writeFileSync(file, text);
  const result = spawnSync('php', [path.join(build, 'app', 'studio_admin.php'), 'importer', file], {
    env: server.env,
    encoding: 'utf8',
  });
  fs.rmSync(folder, { recursive: true, force: true });
  if (result.status !== 0)
    throw new Error(`importer: ${(result.stdout + result.stderr).slice(0, 160)}`);
}

async function api(server, handling, query = '') {
  const reply = await fetch(`${server.base}/api.php?h=${handling}${query}`, {
    headers: { 'Sec-Fetch-Site': 'same-origin', Cookie: `studio=${server.token}` },
  });
  return { status: reply.status, body: await reply.json() };
}

async function poll(fn, ms = 8000) {
  const end = Date.now() + ms;
  let last;
  for (;;) {
    last = await fn();
    if (last) return last;
    if (Date.now() > end) return last;
    await new Promise(resolve => setTimeout(resolve, 80));
  }
}

function jpegInfo(buffer) {
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) return { valid: false, markers: [] };
  const markers = [];
  let width = 0;
  let height = 0;
  let at = 2;
  while (at + 4 <= buffer.length) {
    if (buffer[at] !== 0xff) break;
    const marker = buffer[at + 1];
    if (marker === 0xd9) break;
    const length = buffer.readUInt16BE(at + 2);
    markers.push(marker);
    const frame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (frame) {
      height = buffer.readUInt16BE(at + 5);
      width = buffer.readUInt16BE(at + 7);
    }
    if (marker === 0xda) break;
    at += 2 + length;
  }
  return { valid: true, width, height, markers };
}

function exifSegment(orientation) {
  const tiff = Buffer.alloc(92);
  tiff.write('II', 0, 'latin1');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(2, 8);
  tiff.writeUInt16LE(0x0112, 10);
  tiff.writeUInt16LE(3, 12);
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt16LE(orientation, 18);
  tiff.writeUInt16LE(0x8825, 22);
  tiff.writeUInt16LE(4, 24);
  tiff.writeUInt32LE(1, 26);
  tiff.writeUInt32LE(38, 30);
  tiff.writeUInt32LE(0, 34);
  tiff.writeUInt16LE(2, 38);
  tiff.writeUInt16LE(1, 40);
  tiff.writeUInt16LE(2, 42);
  tiff.writeUInt32LE(2, 44);
  tiff.write('N\0', 48, 'latin1');
  tiff.writeUInt16LE(2, 52);
  tiff.writeUInt16LE(5, 54);
  tiff.writeUInt32LE(3, 56);
  tiff.writeUInt32LE(68, 60);
  tiff.writeUInt32LE(0, 64);
  [
    [55, 1],
    [40, 1],
    [1234, 100],
  ].forEach(([top, bottom], index) => {
    tiff.writeUInt32LE(top, 68 + index * 8);
    tiff.writeUInt32LE(bottom, 72 + index * 8);
  });
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

function withExif(jpeg, orientation) {
  return Buffer.concat([jpeg.subarray(0, 2), exifSegment(orientation), jpeg.subarray(2)]);
}

async function makeJpeg(page, width, height) {
  const base64 = await page.evaluate(
    async ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(0, 0, w / 2, h);
      ctx.fillStyle = '#0000ff';
      ctx.fillRect(w / 2, 0, w / 2, h);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let text = '';
      for (const byte of bytes) text += String.fromCharCode(byte);
      return btoa(text);
    },
    [width, height],
  );
  return Buffer.from(base64, 'base64');
}

const number = value => String(value).replace('.', ',');
function expectedCaption(place, visit) {
  const scores = [
    ['Bolle', visit.bolle],
    ['Ost', visit.ost],
    ['Smør', visit.smor],
    ['Kaffe', visit.kaffe],
    ['Sødt', visit.sodt],
  ]
    .map(([label, value]) => `${label} ${number(value)}.`)
    .join(' ');
  const lines = [
    `${place.navn}, ${place.by}`,
    scores,
    `BMO-score: ${number(visit.bmo.toFixed(1))} ud af 6.`,
  ];
  if (visit.pris !== null) {
    const text = Number.isInteger(visit.pris) ? String(visit.pris) : visit.pris.toFixed(2);
    lines.push(`En bolle med ost koster ${number(text)} kr.`);
  }
  return lines.join('\n');
}

const INIT = `
window.violations = [];
document.addEventListener('securitypolicyviolation', event => {
  window.violations.push(event.violatedDirective + ' ' + event.blockedURI);
});
window.objectUrls = { made: [], revoked: [] };
const make = URL.createObjectURL.bind(URL);
URL.createObjectURL = object => {
  const url = make(object);
  window.objectUrls.made.push(url);
  return url;
};
const revoke = URL.revokeObjectURL.bind(URL);
URL.revokeObjectURL = url => {
  window.objectUrls.revoked.push(url);
  return revoke(url);
};
if (navigator.clipboard) {
  const write = navigator.clipboard.writeText.bind(navigator.clipboard);
  navigator.clipboard.writeText = async text => {
    window.copied = text;
    return write(text);
  };
}
`;

const FLUSH = () =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

const SHARE = `
Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
Object.defineProperty(navigator, 'share', {
  configurable: true,
  value: async data => {
    const file = data.files[0];
    const bytes = new Uint8Array(await file.arrayBuffer());
    window.shared = { name: file.name, type: file.type, size: file.size, head: Array.from(bytes.slice(0, 3)) };
  },
});
`;

async function openContext(browser, server, options, { share = true } = {}) {
  const context = await browser.newContext(options);
  await context.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
  await context.addInitScript(INIT);
  if (share) await context.addInitScript(SHARE);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const log = { problems: [], requests: [] };
  page.on(
    'console',
    message =>
      message.type() === 'error' &&
      !/status of 40[34]/.test(message.text()) &&
      log.problems.push(message.text()),
  );
  page.on('pageerror', error => log.problems.push(`pageerror ${error.message}`));
  page.on('requestfailed', request => log.problems.push(`failed ${request.url()}`));
  page.on(
    'request',
    request =>
      !request.url().startsWith('blob:') &&
      log.requests.push({
        url: request.url(),
        method: request.method(),
        type: request.resourceType(),
        body: request.postDataBuffer(),
      }),
  );
  return { context, page, log };
}

async function openCard(page, server, hash) {
  await page.goto('about:blank');
  await page.goto(`${server.base}/${hash}`, { waitUntil: 'load' });
  await page.waitForSelector('canvas[data-format]', { timeout: 20000 });
}

const canvasOf = page => page.locator('#indhold > section[data-skaerm="instagram"] canvas');
const dataOf = async page => {
  await page.evaluate(FLUSH);
  return canvasOf(page).evaluate(canvas => ({
    width: canvas.width,
    height: canvas.height,
    format: canvas.dataset.format,
    photo: canvas.dataset.photo,
    x: Number(canvas.dataset.x),
    y: Number(canvas.dataset.y),
    zoom: Number(canvas.dataset.zoom),
    touchAction: getComputedStyle(canvas).touchAction,
  }));
};
const pixel = async (page, x, y) => {
  await page.evaluate(FLUSH);
  return canvasOf(page).evaluate(
    (canvas, [px, py]) => Array.from(canvas.getContext('2d').getImageData(px, py, 1, 1).data),
    [x, y],
  );
};
const isRed = ([r, g, b]) => r > 190 && g < 90 && b < 90;
const isBlue = ([r, g, b]) => b > 190 && r < 90 && g < 90;

async function pickPhoto(page, buffer, name = 'foto.jpg') {
  await page.setInputFiles('input[type="file"]', { name, mimeType: 'image/jpeg', buffer });
  await page.waitForSelector('canvas[data-photo="ja"]');
  await poll(async () => isRed(await pixel(page, 300, 600)));
}

async function downloadOf(page, label) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: label }).click(),
  ]);
  const file = path.join(
    os.tmpdir(),
    `studio-instagram-${process.pid}-${download.suggestedFilename()}`,
  );
  await download.saveAs(file);
  const buffer = fs.readFileSync(file);
  fs.rmSync(file, { force: true });
  return { name: download.suggestedFilename(), buffer };
}

async function mouseDrag(page, byCardPixels) {
  const box = await canvasOf(page).boundingBox();
  const scale = 1080 / box.width;
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 3;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  const distance = byCardPixels / scale;
  await page.mouse.move(startX + distance / 2, startY, { steps: 4 });
  await page.mouse.move(startX + distance, startY, { steps: 4 });
  await page.mouse.up();
}

async function outputs(label, page) {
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

async function shareAndCopy(label, page, caption, readBack) {
  await page.getByRole('button', { name: 'Del billedet' }).click();
  const shared = await poll(() => page.evaluate(() => window.shared ?? null));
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
  const copied = await poll(() => page.evaluate(() => window.copied ?? null));
  check(`${label}: the caption is handed to the clipboard`, copied === caption, copied);
  const toast = await poll(async () =>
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

async function noExtraRequests(label, log, since) {
  const after = log.requests.slice(since);
  check(
    `${label}: nothing is requested while the photo is worked on`,
    after.length === 0,
    after.map(r => r.url).join(' '),
  );
}

async function networkClean(label, server, log) {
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

async function objectUrlsClean(label, page) {
  const done = await poll(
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

async function mainSuite(engine, server, visit, place, red) {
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
      await poll(async () => (await dataOf(page)).zoom === 2);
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

async function pillsCheck(label, page, format) {
  const found = await page.evaluate(
    async ([name]) => {
      const { cardLayout } = await import('/assets/js/instagram/card-draw.js');
      const layout = cardLayout(name);
      const canvas = document.querySelector('#indhold > section[data-skaerm="instagram"] canvas');
      const ctx = canvas.getContext('2d');
      const { u } = layout;
      const rowsOf = (from, to) => {
        const top = Math.round(from);
        const height = Math.max(1, Math.round(to) - top);
        const data = ctx.getImageData(0, top, canvas.width, height).data;
        const rows = [];
        for (let row = 0; row < height; row += 1) {
          let dark = 0;
          for (let x = 0; x < canvas.width; x += 1) {
            const at = (row * canvas.width + x) * 4;
            if (data[at] < 110 && data[at + 1] < 110 && data[at + 2] < 110 && data[at + 3] === 255)
              dark += 1;
          }
          rows.push(dark);
        }
        return { top, rows };
      };
      const above = rowsOf(layout.logoBottom + 2 * u, layout.pillsTop - u);
      let lowest = -1;
      above.rows.forEach((dark, row) => {
        if (dark > 0) lowest = row;
      });
      const pills = rowsOf(layout.pillsTop + u, layout.pillsBottom - u);
      const gapZone = rowsOf(layout.pillsTop - 3 * u, layout.pillsTop - u);
      return {
        u,
        format: canvas.dataset.format,
        bunGap: lowest < 0 ? null : layout.pillsTop - (above.top + lowest),
        pillPixels: pills.rows.reduce((sum, value) => sum + value, 0),
        gapPixels: gapZone.rows.reduce((sum, value) => sum + value, 0),
        bunPixels: above.rows.reduce((sum, value) => sum + value, 0),
      };
    },
    [format],
  );
  check(`${label}: ${format} card is drawn in that format`, found.format === format, found.format);
  check(`${label}: ${format} pills are drawn`, found.pillPixels > 200, found.pillPixels);
  check(
    `${label}: ${format} pills sit on one row with nothing above them`,
    found.gapPixels === 0,
    found.gapPixels,
  );
  check(
    `${label}: ${format} bun is clear of the pills`,
    found.bunPixels > 500 && found.bunGap !== null && found.bunGap >= 3 * found.u,
    JSON.stringify(found),
  );
}

async function heightsCheck(label, page) {
  const names = ['Vælg foto', 'Hent billede', 'Del billedet'];
  const heights = [];
  heights.push((await page.locator('.ig-to .seg').boundingBox()).height);
  for (const name of names) {
    const button = page.getByRole('button', { name });
    if ((await button.count()) > 0) heights.push((await button.boundingBox()).height);
  }
  check(
    `${label}: the switch and the buttons have one height`,
    heights.length >= 3 && Math.max(...heights) - Math.min(...heights) <= 1,
    heights.join('/'),
  );
}

async function nightSuite(server) {
  const browser = await chromium.launch();
  try {
    const { context, page } = await openContext(
      browser,
      server,
      {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        colorScheme: 'dark',
      },
      { share: false },
    );
    await context.addInitScript(() => localStorage.setItem('studio-tema', 'dark'));
    const label = 'chromium phone at night';
    await step(`${label}: Eksport text`, async () => {
      await page.goto(`${server.base}/#eksport`);
      await page.waitForSelector('section[data-skaerm="eksport"] h1');
      const found = await page.evaluate(() => {
        const section = document.querySelector('section[data-skaerm="eksport"]');
        const style = element => getComputedStyle(element);
        const body = style(document.body);
        const lead = section.querySelector(':scope > .eksport-tekst');
        const cardText = section.querySelector('.kort .eksport-tekst');
        const h1 = section.querySelector('h1');
        return {
          dark: document.documentElement.classList.contains('dark'),
          bodySize: body.fontSize,
          bodyColor: body.color,
          leadSize: style(lead).fontSize,
          leadColor: style(lead).color,
          cardSize: style(cardText).fontSize,
          cardColor: style(cardText).color,
          gap: lead.getBoundingClientRect().top - h1.getBoundingClientRect().bottom,
          standard: parseFloat(style(h1).marginBottom),
          single: section.querySelectorAll('.eksport-liste .kort').length === 2,
        };
      });
      check(`${label}: the night theme is on`, found.dark, JSON.stringify(found));
      check(
        `${label}: the lead is in the app's text size and colour`,
        found.leadSize === found.bodySize && found.leadColor === found.bodyColor,
        JSON.stringify(found),
      );
      check(
        `${label}: the card text is in the app's text size and colour`,
        found.cardSize === found.bodySize && found.cardColor === found.bodyColor,
        JSON.stringify(found),
      );
      check(
        `${label}: the lead has the app's gap under the title`,
        Math.abs(found.gap - found.standard) <= 1,
        `${found.gap} vs ${found.standard}`,
      );
    });
    await context.close();
  } finally {
    await browser.close();
  }
}

async function columnsCheck(label, page, wide) {
  const boxes = async () => {
    const cards = page.locator('section[data-skaerm="eksport"] .eksport-liste .kort');
    await cards.first().waitFor();
    return [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox()];
  };
  for (const width of wide) {
    await page.setViewportSize({ width, height: 900 });
    const [a, b] = await poll(async () => {
      const pair = await boxes();
      return Math.abs(pair[0].y - pair[1].y) <= 1 ? pair : null;
    }, 3000).then(pair => pair || boxes());
    check(
      `${label}: at ${width} px the two cards sit side by side`,
      Math.abs(a.y - b.y) <= 1 && b.x >= a.x + a.width && Math.abs(a.height - b.height) <= 1,
      JSON.stringify([a, b]),
    );
    const buttons = [
      await page.getByRole('button', { name: 'Hent CSV' }).boundingBox(),
      await page.getByRole('button', { name: 'Hent JSON' }).boundingBox(),
    ];
    check(
      `${label}: at ${width} px the two buttons line up`,
      Math.abs(buttons[0].y - buttons[1].y) <= 1,
      JSON.stringify(buttons),
    );
    const pane = await page.locator('#indhold').boundingBox();
    const used = b.x + b.width - pane.x;
    check(
      `${label}: at ${width} px the cards fill most of the pane`,
      used >= Math.min(pane.width, 64 * 16) * 0.85,
      `${used} of ${pane.width}`,
    );
  }
}

async function exportSuite(label, page, server) {
  await page.goto('about:blank');
  await page.goto(`${server.base}/#eksport`);
  await page.waitForSelector('section[data-skaerm="eksport"] h1');
  await columnsCheck(label, page, [1200, 1440]);
  await page.setViewportSize({ width: 390, height: 844 });
  const [one, two] = [
    await page.locator('.eksport-liste .kort').nth(0).boundingBox(),
    await page.locator('.eksport-liste .kort').nth(1).boundingBox(),
  ];
  check(
    `${label}: at 390 px the cards stay in one column`,
    Math.abs(one.x - two.x) <= 1 && two.y >= one.y + one.height,
    JSON.stringify([one, two]),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  const reply = (await api(server, 'eksport', '&format=csv')).body;
  const rows = reply.indhold.trimEnd().split('\n').length - 1;
  const csv = await downloadOf(page, 'Hent CSV');
  const text = csv.buffer.toString('utf8');
  check(`${label}: the CSV is what the server sent`, text === reply.indhold, text.slice(0, 80));
  check(
    `${label}: the CSV file name`,
    /^bmo-anmeldelser-\d{4}-\d{2}-\d{2}\.csv$/.test(csv.name),
    csv.name,
  );
  const status = page.locator('section[data-skaerm="eksport"] [role="status"]').first();
  await poll(async () => (await status.innerText()).includes('Hentet'));
  const said = await status.innerText();
  check(`${label}: the CSV card counts the reviews`, said.includes(`${rows} anmeldelser`), said);

  const fake = JSON.stringify({
    v: 1,
    nr: 7,
    tid: '2026-12-03T14:02:00Z',
    noegle: 1,
    rod: 'ab'.repeat(32),
    log: 'cd'.repeat(32),
    sig: { ed25519: 'x', mldsa87: 'y' },
    hash: ['00', '01'],
    blade: [
      JSON.stringify({ navn: 'Test A', besog: [{ dato: '2026-12-01' }, { dato: '2026-11-01' }] }),
      JSON.stringify({ navn: 'Test B', besog: [{ dato: '2026-10-01' }] }),
    ],
  });
  const signedPath = path.join(server.data, 'udgivet.json');
  fs.writeFileSync(signedPath, fake);
  const live = await api(server, 'udgivet');
  const real = live.status === 200 && live.body.fil === fake;
  if (!real) {
    await page.route('**/api.php?h=udgivet', route =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, fil: fake }),
      }),
    );
  }
  const signed = await downloadOf(page, 'Hent JSON');
  const body = signed.buffer.toString('utf8');
  check(`${label}: the signed file is passed on untouched`, body === fake, body.slice(0, 60));
  check(
    `${label}: the signed file name carries the number`,
    signed.name === 'bmo-udgivet-7.json',
    signed.name,
  );
  const second = page.locator('section[data-skaerm="eksport"] [role="status"]').nth(1);
  await poll(async () => (await second.innerText()).includes('Hentet'));
  const line = await second.innerText();
  check(
    `${label}: the signed card counts reviews and places`,
    line.includes('3 anmeldelser') && line.includes('2 steder') && line.includes('udgivelse 7'),
    line,
  );
  if (!real) await page.unroute('**/api.php?h=udgivet');
  fs.rmSync(signedPath, { force: true });
  await page.route('**/api.php?h=udgivet', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, fil: null }),
    }),
  );
  await page.getByRole('button', { name: 'Hent JSON' }).click();
  await page.getByText('Der er ikke udgivet noget endnu.').waitFor();
  check(`${label}: nothing published says so`, true);
  await page.unroute('**/api.php?h=udgivet');

  await objectUrlsClean(`${label} export page`, page);

  const formats = await page.evaluate(async () => {
    const { formatCsv } = await import('/assets/js/core/csv-format.js');
    const sample = 'Navn,By,Bolle,Ost\n"A; B, C",C,5.5,4\n';
    const plain = formatCsv(sample);
    const danish = formatCsv(sample, { separator: ';', decimal: ',', byteOrderMark: true });
    return { same: plain.text === sample, rows: plain.rows.length, danish: danish.text };
  });
  check(`${label}: the CSV keeps its text by default`, formats.same && formats.rows === 2);
  check(
    `${label}: the CSV can switch to semicolon, decimal comma and a byte order mark`,
    formats.danish === '\ufeffNavn;By;Bolle;Ost\n"A; B, C";C;5,5;4\n',
    JSON.stringify(formats.danish),
  );
}

async function touchSuite(engine, server, visit, red) {
  const browser = await (engine === 'chromium' ? chromium : webkit).launch();
  try {
    const options =
      engine === 'webkit'
        ? { ...devices['iPhone 13'], acceptDownloads: true }
        : {
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            isMobile: true,
            acceptDownloads: true,
          };
    const { context, page, log } = await openContext(browser, server, options);
    if (engine === 'chromium')
      await context.grantPermissions(['clipboard-write'], { origin: server.base });
    const label = `${engine} phone`;
    await step(`${label}: touch drag`, async () => {
      await openCard(page, server, `#instagram/${visit.id}`);
      await heightsCheck(label, page);
      await pickPhoto(page, red);
      const before = await dataOf(page);
      check(
        `${label}: touch-action is none on the canvas`,
        before.touchAction === 'none',
        before.touchAction,
      );
      const mark = log.requests.length;
      const box = await canvasOf(page).boundingBox();
      const y = box.y + box.height / 3;
      const from = box.x + box.width * 0.75;
      const to = box.x + box.width * 0.25;
      const scrolled = await page.evaluate(() => window.scrollY);
      if (engine === 'chromium') {
        const cdp = await context.newCDPSession(page);
        const send = (type, x) =>
          cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
          });
        await send('touchStart', from);
        for (let step = 1; step <= 6; step += 1)
          await send('touchMove', from + ((to - from) * step) / 6);
        await send('touchEnd', to);
      } else {
        await page.evaluate(
          ([x0, x1, py]) => {
            const canvas = document.querySelector('canvas');
            const fire = (type, x) =>
              canvas.dispatchEvent(
                new PointerEvent(type, {
                  pointerId: 41,
                  pointerType: 'touch',
                  isPrimary: true,
                  bubbles: true,
                  cancelable: true,
                  clientX: x,
                  clientY: py,
                  button: 0,
                  buttons: type === 'pointerup' ? 0 : 1,
                }),
              );
            fire('pointerdown', x0);
            for (let step = 1; step <= 6; step += 1)
              fire('pointermove', x0 + ((x1 - x0) * step) / 6);
            fire('pointerup', x1);
          },
          [from, to, y],
        );
      }
      const moved = await poll(async () => {
        const now = await dataOf(page);
        return now.x < -0.3 ? now : null;
      });
      check(
        `${label}: a touch drag moves the photo`,
        moved !== null && moved !== undefined,
        JSON.stringify(await dataOf(page)),
      );
      check(
        `${label}: the page does not scroll under the finger`,
        (await page.evaluate(() => window.scrollY)) === scrolled,
      );
      check(
        `${label}: dragging left shows more of the blue half`,
        isBlue(await pixel(page, 600, 600)),
        JSON.stringify(await pixel(page, 600, 600)),
      );
      await noExtraRequests(label, log, mark);
    });
    await step(`${label}: outputs and caption`, async () => {
      await outputs(label, page);
      await shareAndCopy(label, page, expectedCaption(visit.place, visit), null);
    });
    await networkClean(label, server, log);
    const violations = await page.evaluate(() => window.violations);
    check(`${label}: no content policy violation`, violations.length === 0, violations.join(' | '));
    check(`${label}: no console errors`, log.problems.length === 0, log.problems.join(' | '));
    await objectUrlsClean(label, page);
    await context.close();
  } finally {
    await browser.close();
  }
}

async function run() {
  const server = await startServer();
  try {
    seed(server);
    const places = (await api(server, 'steder')).body.steder;
    let chosen = null;
    for (const entry of places) {
      const full = (await api(server, 'sted', `&id=${entry.id}`)).body.sted;
      const priced = full.besog.find(item => item.pris !== null);
      if (priced) {
        chosen = { place: full, visit: priced };
        break;
      }
    }
    if (!chosen) throw new Error('no priced visit in the data');
    const { place, visit } = chosen;
    visit.place = place;
    const probe = await chromium.launch();
    const scratch = await probe.newPage();
    const plain = await makeJpeg(scratch, 400, 300);
    await probe.close();
    const red = withExif(plain, 1);
    check(
      'the test photo carries a GPS block',
      red.includes(Buffer.from('Exif')) && jpegInfo(red).markers.includes(0xe1),
    );
    await mainSuite('chromium', server, visit, place, red);
    await mainSuite('webkit', server, visit, place, red);
    await touchSuite('chromium', server, visit, red);
    await touchSuite('webkit', server, visit, red);
    await nightSuite(server);
  } finally {
    server.stop();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}

run().catch(error => {
  console.log(`FAIL run: ${error.message}`);
  console.log(`ok ${ok}, fail ${fail + 1}`);
  process.exit(1);
});
