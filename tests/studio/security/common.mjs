import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { comesTrue } from '../../support/comes-true.mjs';
import { webkit } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';
import { startStudio } from '../../support/studio/server.mjs';
import { createStudioSuite } from '../../support/studio/suite.mjs';
import { publicationMessage, rootHex } from '../../support/studio/team.mjs';

export const { check, finish } = createStudioSuite();

export const b64u = bytes => Buffer.from(bytes).toString('base64url');

const NODE = process.execPath;

export const IDS = [
  'forbindelse',
  'login',
  'data',
  'e2e',
  'udgivelser',
  'logbog',
  'backup',
  'statistik',
];

export const LABELS = [
  'Forbindelse',
  'Login',
  'Data på serveren',
  'Ende til ende',
  'Udgivelser',
  'Logbog',
  'Backup',
  'Statistik',
];

export const AUTHENTICATOR = {
  protocol: 'ctap2',
  ctap2Version: 'ctap2_1',
  transport: 'internal',
  hasResidentKey: true,
  hasUserVerification: true,
  isUserVerified: true,
  hasPrf: true,
  automaticPresenceSimulation: true,
};

export const sha = (...parts) => crypto.createHash('sha256').update(Buffer.concat(parts)).digest();

const iso = unix => new Date(unix * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');

export function importPlaces(site) {
  const text = execFileSync(NODE, [path.join(ROOT, 'studio/places-to-json.mjs')], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const target = path.join(site.data, 'import.json');
  fs.writeFileSync(target, text);
  const run = site.admin(['importer', target]);
  fs.rmSync(target);
  return run;
}

export const startServer = async (port, site) => {
  const env = { STUDIO_TEST: '1', STUDIO_NODE: process.execPath };
  return (await startStudio({ port, data: site.data, env })).close;
};

export const refused = (reply, status, code) =>
  reply?.status === status && reply.json?.ok === false && reply.json.fejl === code;

export async function publishWith(api, cookie, team) {
  const start = await api.post('udgiv-start', {}, cookie);
  if (start.status !== 200) return { start, finish: null };
  const rod = rootHex(start.json.blade);
  const text = publicationMessage(
    start.json.nr,
    iso(start.json.tid),
    start.json.noegle,
    rod,
    start.json.log,
  );
  const finish = await api.post(
    'udgiv-slut',
    { nr: start.json.nr, rod, ed: team.ed(text), ml: team.ml(text) },
    cookie,
  );
  return { start, finish };
}

export const rowMap = reply =>
  Object.fromEntries((reply.json?.tjek ?? []).map(row => [row.id, row]));

export const greens = reply => (reply.json?.tjek ?? []).filter(row => row.ok === true).length;

export const withOne = size => b64u(Buffer.concat([Buffer.of(1), crypto.randomBytes(size - 1)]));

export async function readSheet(page) {
  await page.waitForFunction(
    () =>
      /af \d tjek er grønne/.test(
        document.querySelector('[data-skaerm="sikkerhed"] .stor-status b')?.textContent ?? '',
      ),
    null,
    { timeout: 30000 },
  );
  return page.evaluate(() => ({
    banner: document.querySelector('[data-skaerm="sikkerhed"] .stor-status b').textContent,
    rows: [...document.querySelectorAll('[data-skaerm="sikkerhed"] li.tjek')].map(item => ({
      label: item.querySelector('b').textContent,
      mark: item.querySelector('.ok').getAttribute('aria-label'),
      stat: item.querySelector('.stat').textContent,
      unlock: item.querySelector('button') !== null,
    })),
  }));
}

export async function webkitPass(base, cookie, expectedGreen) {
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies([{ name: 'studio', value: cookie, url: base }]);
    const errors = [];
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/#sikkerhed`);
    const sheet = await readSheet(page);
    const byLabel = Object.fromEntries(sheet.rows.map(row => [row.label, row]));
    check(
      'webkit: banner counts the green rows',
      sheet.banner === `${expectedGreen} af 8 tjek er grønne`,
      sheet.banner,
    );
    check(
      'webkit: Udgivelser is green and says the browser checked it too',
      byLabel.Udgivelser?.mark === 'Grøn' && /igen i browseren/.test(byLabel.Udgivelser.stat),
      JSON.stringify(byLabel.Udgivelser),
    );
    check(
      'webkit: Ende til ende is grey with an unlock button on a locked device',
      byLabel['Ende til ende']?.mark === 'Grå' && byLabel['Ende til ende'].unlock,
      JSON.stringify(byLabel['Ende til ende']),
    );
    await page.fill('.bevis input', 'a');
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('#bevis-steder option')].map(o => o.value),
    );
    check('webkit: the proof card lists the published places', names.length >= 100, names.length);
    await page.fill('.bevis input', names[0]);
    await page.click('.bevis .btn');
    check(
      'webkit: the proof for a place matches the signed root',
      await comesTrue(page.waitForSelector('.bevis-svar .tag.groen', { timeout: 20000 })),
    );
    check('webkit: no page errors', errors.length === 0, errors.join('|'));
    await context.close();
  } finally {
    await browser.close();
  }
}

export const shared = {};

export function pathLength(count, index) {
  if (count === 1) return 0;
  let size = 1;
  while (size * 2 < count) size *= 2;
  return index < size ? 1 + pathLength(size, index) : 1 + pathLength(count - size, index - size);
}
