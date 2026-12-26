import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';
import { webkit } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';
import { createStudioSuite } from '../../support/studio-suite.mjs';

export const { check, finish } = createStudioSuite();

export const counter = path.join(ROOT, 'site/api/lib/statistics.php');

export const PHONE = {
  REQUEST_METHOD: 'POST',
  HTTP_HOST: 'ostmedbolle.dk',
  HTTP_USER_AGENT:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0',
};

function sortDeep(value) {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, sortDeep(value[key])]),
    );
  }
  return value;
}

export const canon = value => JSON.stringify(sortDeep(value));

export const shared = {};

export const print = key =>
  createHash('sha256').update(Buffer.from(key, 'base64url')).digest('hex').slice(0, 16);

export const dummy = (nr = 1, size = 40) =>
  Buffer.concat([Buffer.from([1, nr]), randomBytes(size)]).toString('base64url');

export async function readSheet(page) {
  await page.waitForFunction(
    () =>
      /af \d tjek er grønne/.test(
        document.querySelector('[data-skaerm="sikkerhed"] .stor-status b')?.textContent ?? '',
      ) &&
      [...document.querySelectorAll('[data-skaerm="sikkerhed"] li.tjek')].some(
        item => item.querySelector('b')?.textContent === 'Statistik',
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
    })),
  }));
}

export async function webkitOpens({ base, php, studio, read }) {
  const browser = await webkit.launch();
  try {
    const page = await (await browser.newContext()).newPage();
    await page.goto(base);
    const seed = randomBytes(32).toString('base64url');
    const pk = await page.evaluate(async seedText => {
      const wrap = await import('/assets/js/keys/hybrid-wrap.js');
      const b64 = await import('/assets/js/core/base64url.js');
      window.__statsKey = await wrap.x25519Private(b64.decode(seedText));
      return b64.encode(await wrap.x25519Public(window.__statsKey));
    }, seed);
    const counts = { side: { forside: 3 }, kilde: { instagram: 1 }, andet: { 'æøå.dk': 1 } };
    const hour = 1764 * 1000000 + 3600 * 7;
    const sealers = {
      studio: `${studio} require_once getenv('STUDIO_APP') . '/stats.php'; ${read} echo b64u(stats_seal(b64u_decode($in[0]), $in[1], $in[2]));`,
      counter: `require '${counter}'; ${read} echo rtrim(strtr(base64_encode(seal_hour(base64_decode(strtr($in[0], '-_', '+/')), $in[1], $in[2])), '+/', '-_'), '=');`,
    };
    for (const [name, code] of Object.entries(sealers)) {
      const box = php(code, [pk, hour, counts]).trim();
      const opened = await page.evaluate(
        async ([boxText, t, pkText]) => {
          const b64 = await import('/assets/js/core/base64url.js');
          const subtle = crypto.subtle;
          const utf8 = text => new TextEncoder().encode(text);
          const box = b64.decode(boxText);
          const epk = box.slice(1, 33);
          const peer = await subtle.importKey('raw', epk, { name: 'X25519' }, false, []);
          const shared = await subtle.deriveBits(
            { name: 'X25519', public: peer },
            window.__statsKey,
            256,
          );
          const ikm = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
          const salt = new Uint8Array(64);
          salt.set(epk);
          salt.set(b64.decode(pkText), 32);
          const key = await subtle.deriveKey(
            { name: 'HKDF', hash: 'SHA-256', salt, info: utf8('bmo-stat/v1') },
            ikm,
            { name: 'AES-GCM', length: 256 },
            false,
            ['decrypt'],
          );
          const plain = await subtle.decrypt(
            { name: 'AES-GCM', iv: box.subarray(33, 45), additionalData: utf8(`bmo-stat/v1|${t}`) },
            key,
            box.subarray(45),
          );
          return JSON.parse(new TextDecoder().decode(plain));
        },
        [box, hour, pk],
      );
      check(
        `webkit: opens an hour sealed by the ${name}`,
        opened.v === 1 && opened.t === hour && canon(opened.taeller) === canon(counts),
        JSON.stringify(opened),
      );
    }
  } catch (error) {
    check('webkit: no exception', false, error?.stack ?? error);
  } finally {
    await browser.close();
  }
}
