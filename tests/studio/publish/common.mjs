import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { startStudio, studioBuild } from '../../support/studio/server.mjs';
import { createStudioSuite } from '../../support/studio/suite.mjs';
import { setTimeout as pause } from 'node:timers/promises';

export const { check, finish } = createStudioSuite();

export const b64u = bytes => Buffer.from(bytes).toString('base64url');

export const build = studioBuild();

const NODE = process.execPath;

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

export const iso = unix => new Date(unix * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');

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

export const startServer = async (port, site, extra = {}) => {
  const env = { STUDIO_TEST: '1', STUDIO_NODE: process.execPath, ...extra };
  return (await startStudio({ port, data: site.data, env })).close;
};

export const refused = (reply, status, code, field) =>
  reply?.status === status &&
  reply.json?.ok === false &&
  reply.json.fejl === code &&
  (field === undefined || reply.json.felt === field);

export const shared = {};

export const withOne = size => b64u(Buffer.concat([Buffer.of(1), crypto.randomBytes(size - 1)]));

export const flipHex = text => (text[0] === '0' ? '1' : '0') + text.slice(1);

export const poll = async (read, test, tries = 300) => {
  let last = null;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    last = await read();
    if (test(last)) return last;
    await pause(100);
  }
  return last;
};

export const stateOf = page =>
  page.evaluate(() =>
    import('/assets/js/core/state.js').then(({ state }) => ({
      locked: state.locked,
      reason: state.lockReason ?? null,
      pending: state.pending,
    })),
  );

export const call = (page, h, body) =>
  page.evaluate(
    ([action, payload]) =>
      fetch(
        `/api.php?h=${action}`,
        payload === null
          ? {}
          : {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            },
      ).then(async response => ({ status: response.status, body: await response.json() })),
    [h, body ?? null],
  );

export const begin = page =>
  page.evaluate(() =>
    import('/assets/js/publish/publish.js').then(module => {
      window.__raw = window.__raw ?? [];
      window.__runs = window.__runs ?? [];
      const raw = module.publishNow();
      window.__raw.push(raw);
      window.__runs.push(
        raw.then(
          value => ({ ok: true, value }),
          error => ({ ok: false, code: error?.code ?? null, name: error?.name ?? null }),
        ),
      );
      return window.__runs.length - 1;
    }),
  );

export const outcome = (page, index) => page.evaluate(at => window.__runs[at], index);

export const sheet = async page => {
  await page.waitForSelector('.udgiv-ark', { timeout: 30000 });
  return page.evaluate(() => ({
    text: document.querySelector('.udgiv-ark').textContent,
    items: [...document.querySelectorAll('.udgiv-ark li')].map(item => item.textContent),
    sheets: document.querySelectorAll('.udgiv-ark').length,
    problem: document.querySelector('.udgiv-ark .besked')?.textContent ?? '',
  }));
};

export const settle = page =>
  page.waitForSelector('.udgiv-ark', { state: 'detached', timeout: 30000 });

export const confirm = async page => {
  await page.click('.udgiv-ark .knapper .btn:not(.papir)');
  await settle(page);
};

export const cancel = async page => {
  await page.click('.udgiv-ark .knapper .btn.papir');
  await settle(page);
};

export const verify = (page, text, keys) =>
  page.evaluate(
    ([fileText, pinned]) =>
      import('/assets/js/publish/publish.js').then(module =>
        module.verifySnapshot(fileText, pinned),
      ),
    [text, keys],
  );

export const edit = async (page, place, change) => {
  const fresh = (await call(page, 'sted?id=' + place.id)).body.sted ?? place;
  return call(page, 'sted-gem', { sted: { id: place.id, rev: fresh.rev, ...change } });
};

export const flipSig = (text, at) => {
  const bytes = Buffer.from(text, 'base64url');
  bytes[at] ^= 1;
  return bytes.toString('base64url');
};

export const RESUME_ACTIONS = `<?php
declare(strict_types=1);
return [
    'test-trin' => ['method' => 'POST', 'needs' => 'session', 'limit' => null, 'run' => static function (array $b, ?array $s): array {
        tx(static function () use ($s): void {
            stepup_mark();
            log_append('trin', $s['medlem'], ['passkey' => $s['passkey']]);
        });
        return [];
    }],
];
`;
