import fs from 'node:fs';
import path from 'node:path';
import { startStudio, studioCopy } from '../../support/studio/server.mjs';
import { setTimeout as pause } from 'node:timers/promises';
import { createStudioClient } from '../../support/studio/client.mjs';
import { createStudioSite } from '../../support/studio/site.mjs';
import { RESUME_ACTIONS, check, importPlaces } from './common.mjs';

const begin = page =>
  page.evaluate(() =>
    import('/assets/js/publish/publish.js').then(module => {
      window.__done = window.__done ?? [];
      const index = window.__done.length;
      window.__done.push(null);
      module.publishNow().then(
        value => (window.__done[index] = { ok: true, value }),
        error => (window.__done[index] = { ok: false, code: error?.code ?? null }),
      );
      return index;
    }),
  );

const confirmSheet = async page => {
  await page.waitForSelector('.udgiv-ark', { timeout: 30000 });
  await page.click('.udgiv-ark .knapper .btn:not(.papir)');
  await page.waitForSelector('.udgiv-ark', { state: 'detached', timeout: 30000 });
};

const settle = async (page, index) => {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const now = await page.evaluate(
      at => ({
        done: window.__done[at],
        sheet: Boolean(document.querySelector('.udgiv-ark')),
        sheets: window.__sheets,
        steps: window.__steps,
      }),
      index,
    );
    if (now.done) return now;
    if (now.sheet) {
      await page.click('.udgiv-ark .knapper .btn.papir');
      await page.waitForSelector('.udgiv-ark', { state: 'detached', timeout: 30000 });
    }
    await pause(100);
  }
  return { done: null };
};

export async function resumeIn(engine, launcher, port) {
  const site = createStudioSite(`studio-publish-resume-${engine}`);
  const copy = studioCopy();
  fs.writeFileSync(path.join(copy, 'app/actions/zz-test.php'), RESUME_ACTIONS);
  check(`resume ${engine}: import of 119 places`, importPlaces(site).code === 0);
  const env = { STUDIO_MODE: 'test', STUDIO_NODE: process.execPath };
  const server = await startStudio({ build: copy, data: site.data, port, env });
  const { base } = server;
  const api = createStudioClient(port);
  const browser = await launcher.launch();
  try {
    const member = site.mint('Test A');
    const other = site.mint('Test B');
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addCookies([{ name: 'studio', value: member.cookie, url: base }]);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/`);
    await page.waitForSelector('body[data-vis="app"]', { timeout: 20000 });
    const unlocked = await page.evaluate(async () => {
      const keys = await import('/assets/js/keys/e2e-keys.js');
      const apiClient = await import('/assets/js/core/api-client.js');
      window.__steps = 0;
      apiClient.onStepUp(async () => {
        await apiClient.post('test-trin');
        window.__steps += 1;
        return true;
      });
      window.__sheets = 0;
      new MutationObserver(records => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (
              node instanceof Element &&
              (node.matches('.udgiv-ark') || node.querySelector('.udgiv-ark'))
            ) {
              window.__sheets += 1;
            }
          }
        }
      }).observe(document.body, { childList: true, subtree: true });
      return keys.unlock(new Uint8Array(32).fill(7));
    });
    check(`resume ${engine}: the device unlocks`, unlocked === true);
    const places = ((await api.get('steder', member.cookie)).json?.steder ?? []).filter(
      place => place.besog > 0,
    );
    const edit = async (place, web) => {
      const fresh = (await api.get(`sted&id=${place.id}`, member.cookie)).json?.sted ?? place;
      return api.post('sted-gem', { sted: { id: place.id, rev: fresh.rev, web } }, member.cookie);
    };
    const first = await begin(page);
    await confirmSheet(page);
    const firstDone = await settle(page, first);
    check(
      `resume ${engine}: the first publish goes through`,
      firstDone.done?.ok === true,
      JSON.stringify(firstDone),
    );

    const editA = await edit(places[0], 'https://example.com/a');
    const sheetsA = await page.evaluate(() => window.__sheets);
    const runA = await begin(page);
    await page.waitForSelector('.udgiv-ark', { timeout: 30000 });
    site.advance(301);
    await page.click('.udgiv-ark .knapper .btn:not(.papir)');
    const doneA = await settle(page, runA);
    check(
      `resume ${engine}: start, sheet, Face ID stale at the tap, step-up, slut: published with one tap`,
      editA.status === 200 &&
        doneA.done?.ok === true &&
        doneA.done.value?.nr === 2 &&
        doneA.sheets - sheetsA === 1 &&
        doneA.steps === 1 &&
        JSON.parse(site.read() ?? '{}').nr === 2,
      JSON.stringify({ edit: editA.status, ...doneA, sheetsA }),
    );

    const editB = await edit(places[1], 'https://example.com/b');
    const sheetsB = await page.evaluate(() => window.__sheets);
    const runB = await begin(page);
    await page.waitForSelector('.udgiv-ark', { timeout: 30000 });
    const lineB = await api.post('ud', {}, other.cookie);
    await page.click('.udgiv-ark .knapper .btn:not(.papir)');
    const doneB = await settle(page, runB);
    check(
      `resume ${engine}: a Logbog line from another session while the sheet is open: published with one tap`,
      editB.status === 200 &&
        lineB.status === 200 &&
        doneB.done?.ok === true &&
        doneB.done.value?.nr === 3 &&
        doneB.sheets - sheetsB === 1 &&
        site.admin(['udgivet', 'tjek']).code === 0,
      JSON.stringify({ edit: editB.status, line: lineB.status, ...doneB, sheetsB }),
    );
    check(`resume ${engine}: no page errors`, errors.length === 0, errors.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    await server.close();
  }
}
