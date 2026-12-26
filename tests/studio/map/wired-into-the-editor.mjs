import { comesTrue } from '../../support/comes-true.mjs';
import { callAsMember } from '../../support/studio/client.mjs';
import { check, eventually, mapRequests, newPage, open, step } from './common.mjs';

export async function wiredSuite(engine, server, browser) {
  const { page, seen } = await newPage(browser, server);
  await step(`${engine}: the review flow map`, async () => {
    await open(page, server, '#ny');
    await page.getByRole('button', { name: 'Nyt sted' }).click();
    const offer = page.locator('#nyt-form .pin button', { hasText: 'Vis kortet' });
    check(
      `${engine}: the new place form offers the map`,
      await comesTrue(offer.waitFor({ timeout: 8000 })),
    );
    check(
      `${engine}: the form asks for no map file before it is opened`,
      mapRequests(seen).length === 0,
      mapRequests(seen),
    );
    await page.fill('#f-lat', '55.7012');
    await page.fill('#f-lon', '12.5521');
    await page.locator('#f-lon').blur();
    await offer.click();
    check(
      `${engine}: the new place form holds a map`,
      await comesTrue(page.locator('#nyt-form .pin .pin-knap').waitFor({ timeout: 15000 })),
    );
    await page.locator('#nyt-form .pin .maplibregl-canvas').waitFor();
    const pinNode = '#nyt-form .pin .pinvaelger';
    await eventually(() =>
      page.evaluate(sel => Boolean(document.querySelector(sel)?.map), pinNode),
    );
    const opened = await page.evaluate(sel => document.querySelector(sel).getPoint(), pinNode);
    check(
      `${engine}: the map opens on the typed point`,
      Math.abs(opened.lat - 55.7012) < 1e-6 && Math.abs(opened.lon - 12.5521) < 1e-6,
      JSON.stringify(opened),
    );
    await page.fill('#f-lat', '55.7112');
    await page.fill('#f-lon', '12.5421');
    await page.locator('#f-lon').blur();
    const followed = await eventually(
      () =>
        page.evaluate(sel => {
          const point = document.querySelector(sel).getPoint();
          return Math.abs(point.lat - 55.7112) < 1e-6 && Math.abs(point.lon - 12.5421) < 1e-6;
        }, pinNode),
      5000,
    );
    check(`${engine}: typed fields move the pin`, followed);
    const before = await page.evaluate(
      sel => document.querySelector(sel).map._container.id,
      pinNode,
    );
    await page.fill('#f-lat', '55.6900');
    await page.locator('#f-lat').blur();
    await eventually(() =>
      page.evaluate(sel => document.querySelector(sel).getPoint().lat === 55.69, pinNode),
    );
    const same = await page.evaluate(
      sel => document.querySelectorAll(`${sel} .maplibregl-canvas`).length,
      pinNode,
    );
    check(`${engine}: typing keeps one map`, same === 1 && before === '', `${same} ${before}`);
    const pin = page.locator('#nyt-form .pin .pin-knap');
    await pin.focus();
    for (let press = 0; press < 5; press += 1) await page.keyboard.press('ArrowRight');
    const lon = await eventually(async () => {
      const value = Number(await page.inputValue('#f-lon'));
      return value > 12.5421 ? value : 0;
    }, 5000);
    check(`${engine}: the pin moves the longitude field`, lon > 12.5421, lon);
    check(
      `${engine}: the review map raised no violation`,
      (await page.evaluate(() => window.violations)).length === 0,
    );
  });
  await step(`${engine}: the place editor map`, async () => {
    const places = (await callAsMember(server, 'steder')).steder;
    const rondo = places.find(item => item.slug === 'rondo') ?? places[0];
    const before = mapRequests(seen).length;
    await open(page, server, `#sted/${rondo.id}`);
    const editorOffer = page.locator('.sted-pin button', { hasText: 'Vis kortet' });
    await editorOffer.waitFor({ timeout: 8000 });
    await page.waitForTimeout(300);
    check(
      `${engine}: the editor asks for no map file before it is opened`,
      mapRequests(seen).length === before,
      mapRequests(seen).slice(before),
    );
    await editorOffer.click();
    await page.locator('.sted-pin .pin-knap').waitFor({ timeout: 15000 });
    const editorNode = '.sted-pin .pinvaelger';
    check(
      `${engine}: the editor holds a map`,
      await eventually(() =>
        page.evaluate(sel => Boolean(document.querySelector(sel)?.map), editorNode),
      ),
    );
    const field = page
      .locator('#indhold > section[data-skaerm="sted"]')
      .getByLabel('Breddegrad', { exact: true });
    await field.fill('55,7');
    await field.blur();
    const followed = await eventually(
      () => page.evaluate(sel => document.querySelector(sel).getPoint().lat === 55.7, editorNode),
      6000,
    );
    check(`${engine}: a typed latitude moves the editor pin`, followed);
    check(
      `${engine}: the editor kept one map`,
      (await page.locator('.sted-pin .maplibregl-canvas').count()) === 1,
    );
  });
  check(
    `${engine}: the wired screens raised no console error`,
    seen.problems.length === 0,
    seen.problems.slice(0, 3),
  );
  await page.context().close();
}
