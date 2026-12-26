import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStudioSuite, poll } from '../../support/studio/suite.mjs';

export const { check, step, finish } = createStudioSuite();

export const eventually = (ask, ms = 8000) => poll(ask, ms);

export const NO_ID = '0123456789abcdef';

export function jpegInfo(buffer) {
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

export function withExif(jpeg, orientation) {
  return Buffer.concat([jpeg.subarray(0, 2), exifSegment(orientation), jpeg.subarray(2)]);
}

export async function makeJpeg(page, width, height) {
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

export function expectedCaption(place, visit) {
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

export async function openContext(browser, server, options, { share = true } = {}) {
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

export async function openCard(page, server, hash) {
  await page.goto('about:blank');
  await page.goto(`${server.base}/${hash}`, { waitUntil: 'load' });
  await page.waitForSelector('canvas[data-format]', { timeout: 20000 });
}

export const canvasOf = page => page.locator('#indhold > section[data-skaerm="instagram"] canvas');

export const dataOf = async page => {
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

export const pixel = async (page, x, y) => {
  await page.evaluate(FLUSH);
  return canvasOf(page).evaluate(
    (canvas, [px, py]) => Array.from(canvas.getContext('2d').getImageData(px, py, 1, 1).data),
    [x, y],
  );
};

export const isRed = ([r, g, b]) => r > 190 && g < 90 && b < 90;

export const isBlue = ([r, g, b]) => b > 190 && r < 90 && g < 90;

export async function pickPhoto(page, buffer, name = 'foto.jpg') {
  await page.setInputFiles('input[type="file"]', { name, mimeType: 'image/jpeg', buffer });
  await page.waitForSelector('canvas[data-photo="ja"]');
  await eventually(async () => isRed(await pixel(page, 300, 600)));
}

export async function downloadOf(page, label) {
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

export async function mouseDrag(page, byCardPixels) {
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
