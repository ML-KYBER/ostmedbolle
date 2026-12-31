import { setTimeout as pause } from 'node:timers/promises';
import { check, shared } from './common.mjs';

export async function steppingUp() {
  check('step-up: a fresh login passes', shared.firstTry.tal === 1);
  shared.advance(301);
  const trinRequests = () =>
    shared.record.bodies.filter(body => body.includes('h=test-trin')).length;
  const sentBefore = trinRequests();
  const pending = shared.page.evaluate(() =>
    import('/assets/js/core/api-client.js').then(api => api.post('test-trin', { tal: 2 })),
  );
  await shared.page.waitForSelector('.trin-ark', { timeout: 10000 });
  check(
    'step-up: the Face ID sheet traps the page',
    await shared.page.evaluate(() => document.getElementById('app').inert),
  );
  await shared.page.click('.trin-ark .knapper .btn:not(.papir)');
  const stepped = await pending;
  check(
    'step-up: the request is repeated once and passes',
    stepped.tal === 2 && trinRequests() === sentBefore + 2,
    trinRequests() - sentBefore,
  );
  const stepUpBodies = shared.record.bodies.filter(body => body.includes('h=trin-start'));
  check(
    'step-up: asks for the kind the server named',
    stepUpBodies.at(-1)?.includes('"handling":"ret"'),
    stepUpBodies.at(-1),
  );
  check(
    'step-up: the sheet closes',
    (await shared.page.locator('.trin-ark').count()) === 0 &&
      !(await shared.page.evaluate(() => document.getElementById('app').inert)),
  );

  shared.advance(301);
  const cancelled = shared.page.evaluate(() =>
    import('/assets/js/core/api-client.js')
      .then(api => api.post('test-trin', { tal: 3 }))
      .then(
        () => 'passed',
        error => `${error.status} ${error.code}`,
      ),
  );
  await shared.page.waitForSelector('.trin-ark', { timeout: 10000 });
  await shared.page.click('.trin-ark .btn.papir');
  check('step-up: cancel gives 403 trin to the caller', (await cancelled) === '403 trin');

  shared.advance(301);
  await shared.page.reload();
  await shared.page.waitForSelector('body[data-klar]', { timeout: 10000 });
  const trinOf = () =>
    shared.page.evaluate(() => fetch('/api.php?h=mig').then(response => response.json()));
  const staleTrin = (await trinOf()).trin;
  const getsBefore = shared.record.gets;
  const both = shared.page.evaluate(() =>
    import('/assets/js/keys/step-up.js').then(keys =>
      Promise.all([keys.stepUp('ret'), keys.stepUp('ret')]),
    ),
  );
  await shared.page.waitForSelector('.trin-ark', { timeout: 10000 });
  check(
    'stepUp(): a second call shares the open sheet',
    (await shared.page.locator('.trin-ark').count()) === 1,
  );
  await shared.page.click('.trin-ark .knapper .btn:not(.papir)');
  const results = await both;
  const freshTrin = (await trinOf()).trin;
  check(
    'stepUp(): after a reload one assertion makes trin fresh',
    JSON.stringify(results) === '[true,true]' &&
      (await trinOf()).handling === 'ret' &&
      shared.record.gets === getsBefore + 1 &&
      staleTrin >= 301 &&
      freshTrin <= 2,
    JSON.stringify({ results, gets: shared.record.gets - getsBefore, staleTrin, freshTrin }),
  );
  const declined = shared.page.evaluate(() =>
    import('/assets/js/keys/step-up.js').then(keys => keys.stepUp('ret')),
  );
  await shared.page.waitForSelector('.trin-ark', { timeout: 10000 });
  await shared.page.click('.trin-ark .btn.papir');
  check(
    'stepUp(): cancel resolves false and closes the sheet',
    (await declined) === false && (await shared.page.locator('.trin-ark').count()) === 0,
  );

  shared.advance(301);
  await shared.page.evaluate(() => {
    const passkeys = navigator.credentials;
    const realGet = passkeys.get;
    window.__studioLate = { signal: false, aborted: false, release: null };
    passkeys.get = options => {
      const { signal, ...rest } = options;
      window.__studioLate.signal = signal instanceof AbortSignal;
      signal?.addEventListener('abort', () => {
        window.__studioLate.aborted = true;
      });
      return realGet.call(passkeys, rest).then(
        credential =>
          new Promise(resolve => {
            window.__studioLate.release = () => resolve(credential);
          }),
      );
    };
    window.__studioLate.restore = () => {
      passkeys.get = realGet;
    };
  });
  const lateSlutBefore = shared.record.bodies.filter(body => body.includes('h=trin-slut')).length;
  const lateTrinBefore = (await trinOf()).trin;
  const late = shared.page.evaluate(() =>
    import('/assets/js/keys/step-up.js').then(keys => keys.stepUp('ret')),
  );
  await shared.page.waitForSelector('.trin-ark', { timeout: 10000 });
  await shared.page.click('.trin-ark .knapper .btn:not(.papir)');
  await shared.page.waitForFunction(() => window.__studioLate.release !== null, null, {
    timeout: 10000,
  });
  await shared.page.click('.trin-ark .btn.papir');
  const lateResult = await late;
  const lateState = await shared.page.evaluate(() => {
    window.__studioLate.release();
    return { signal: window.__studioLate.signal, aborted: window.__studioLate.aborted };
  });
  await pause(500);
  await shared.page.evaluate(() => window.__studioLate.restore());
  check(
    'step-up: cancel aborts the passkey request',
    lateResult === false && lateState.signal && lateState.aborted,
    JSON.stringify({ lateResult, lateState }),
  );
  const lateTrinAfter = (await trinOf()).trin;
  check(
    'step-up: an answer that arrives after cancel is ignored',
    shared.record.bodies.filter(body => body.includes('h=trin-slut')).length === lateSlutBefore &&
      lateTrinBefore >= 301 &&
      lateTrinAfter >= 301,
    JSON.stringify({ lateTrinBefore, lateTrinAfter }),
  );

  shared.advance(1801);
}
