import { walkTo } from '../../../support/town/walk.mjs';
import { check, open, load, toStreet, LAST } from './common.mjs';

const footerOnTheRocks = async (view, page) => {
  const { label, phone } = view;
  await toStreet(page);
  await page.evaluate(() =>
    document
      .querySelector('.gade')
      .addEventListener('street:step', event => (window.__step = event.detail)),
  );
  const read = () =>
    page.evaluate(() => {
      const foot = document.querySelector('footer');
      return {
        cls: [...foot.classList]
          .filter(name => ['paa-klippe', 'delt', 'ved-brud'].includes(name))
          .join(','),
        brud: foot.style.getPropertyValue('--brud'),
        rock: document.querySelector('.gade').classList.contains('klippegrund'),
      };
    });
  const walk = async stop => {
    await walkTo(page, stop, true);
    await page.waitForTimeout(700);
    return read();
  };
  const recount = async () => {
    const before = await read();
    await page.evaluate(() =>
      document
        .querySelector('.gade')
        .dispatchEvent(new CustomEvent('street:step', { detail: window.__step })),
    );
    const after = await read();
    return JSON.stringify(before) === JSON.stringify(after);
  };
  const first = await walk(0);
  check(
    label + ' ground: no footer state at the first stop',
    first.cls === '' && first.brud === '' && !first.rock,
    JSON.stringify(first),
  );
  const seen = [];
  for (let stop = 12; stop <= LAST; stop++) seen.push([stop, await walk(stop)]);
  const names = seen.map(([, state]) => state.cls);
  check(
    label + ' ground: the footer warns, splits at the break and ends on the rock',
    names.includes('ved-brud') &&
      names[names.length - 1] === 'paa-klippe' &&
      names.indexOf('ved-brud') < names.lastIndexOf('paa-klippe') &&
      (phone ||
        (names.includes('delt') &&
          names.indexOf('ved-brud') < names.indexOf('delt') &&
          names.indexOf('delt') < names.lastIndexOf('paa-klippe'))),
    JSON.stringify(seen),
  );
  check(
    label + ' ground: the split carries its width in px',
    seen
      .filter(([, state]) => state.cls === 'delt')
      .every(([, state]) => /^\d+px$/.test(state.brud)),
    JSON.stringify(seen),
  );
  check(label + ' ground: the last stop holds its state', await recount());
  const size = page.viewportSize();
  for (const [width, height] of [
    [Math.round(size.width * 0.8), size.height],
    [size.width, Math.round(size.height * 0.8)],
    [size.width, size.height],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(900);
    check(
      label + ` ground: after a resize to ${width} by ${height} the state is current`,
      await recount(),
      JSON.stringify(await read()),
    );
  }
  await page.setViewportSize(size);
  await walk(14);
  check(label + ' ground: stop 14 is current after the resizes', await recount());
  const back = await walk(0);
  check(
    label + ' ground: walking back clears every state',
    back.cls === '' && back.brud === '' && !back.rock,
    JSON.stringify(back),
  );
};

const lifeInTheStreet = async (view, page) => {
  const { label } = view;
  const size = page.viewportSize();
  const ask = name =>
    page.evaluate(name => {
      document
        .querySelector('.gade')
        .dispatchEvent(new CustomEvent('street:life', { detail: name }));
    }, name);
  const cancel = () =>
    page.evaluate(() =>
      document
        .querySelectorAll('.liv-cykel, .liv-maage')
        .forEach(el => el.getAnimations().forEach(run => run.cancel())),
    );
  // The street's own gull may set off while we wait, and only one thing passes at a time.
  const clear = async () => {
    await cancel();
    await page.waitForTimeout(400);
    await cancel();
  };
  await clear();
  await ask('cykel');
  await page.waitForTimeout(300);
  check(
    label + ' life: a forced bike runs while the street is quiet',
    await page.evaluate(() => !!document.querySelector('.liv-cykel.koerer')),
    await page.evaluate(() =>
      ['html', '.gade', '.liv-cykel', '.liv-maage'].map(
        name => `${name}: ${document.querySelector(name)?.getAttribute('class')}`,
      ),
    ),
  );
  await clear();
  await page.evaluate(() => document.documentElement.classList.add('jagt'));
  await ask('maage');
  await page.waitForTimeout(300);
  check(
    label + ' life: a forced gull does nothing during a chase',
    await page.evaluate(() => !document.querySelector('.liv-maage.flyver')),
  );
  await page.evaluate(() => document.documentElement.classList.remove('jagt'));
  for (const [width, height] of [
    [size.width, size.height],
    [667, 375],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(900);
    await clear();
    await ask('maage');
    await page.waitForTimeout(300);
    const flights = [];
    for (let i = 0; i < 4; i++) {
      flights.push(
        await page.evaluate(() => {
          const bird = document.querySelector('.liv-maage.flyver svg');
          if (!bird) return null;
          const box = bird.getBoundingClientRect();
          return [Math.round(box.top), Math.round(box.bottom), innerHeight];
        }),
      );
      await page.waitForTimeout(400);
    }
    check(
      label + ` life: the gull flies and stays whole in the window at ${width} by ${height}`,
      flights.every(f => f && f[0] >= 0 && f[1] <= f[2]),
      JSON.stringify(flights),
    );
  }
};

export const ground = async view => {
  const { label, browser, options } = view;
  const { page, troubles, close } = await open(
    browser,
    options,
    new Date('2026-12-12T10:00:00+01:00'),
  );
  await load(page);
  await toStreet(page);
  await footerOnTheRocks(view, page);
  await lifeInTheStreet(view, page);
  check(label + ' ground: no errors', troubles.length === 0, troubles.join(' | '));
  await close();
};
