import {
  FAR,
  START,
  centerOf,
  check,
  drawn,
  eventually,
  mapRequests,
  mountPicker,
  near,
  newPage,
  open,
  step,
} from './common.mjs';

const shared = {};

async function thePickerOpens() {
  await open(shared.page, shared.server, '#hjem');
  await mountPicker(shared.page, START, false);
  await shared.page.waitForTimeout(400);
  check(
    `${shared.engine}: a closed picker asks for no map file`,
    mapRequests(shared.seen).length === 0,
    mapRequests(shared.seen),
  );
  const opener = shared.page.locator('#harness .pinvaelger button', { hasText: 'Vis kortet' });
  check(`${shared.engine}: a closed picker offers the map`, await opener.isVisible());
  await shared.page.evaluate(point => window.picker.setPoint(point), FAR);
  check(
    `${shared.engine}: setPoint works on a closed picker`,
    near(await shared.page.evaluate(() => window.picker.getPoint()), FAR, 1e-9),
  );
  await shared.page.evaluate(point => window.picker.setPoint(point), START);
  await opener.click();
  await shared.page.locator('#harness .pin-knap').waitFor({ timeout: 15000 });
  check(
    `${shared.engine}: the map files load when the map is opened`,
    mapRequests(shared.seen).length > 0,
  );
  check(`${shared.engine}: the offer is gone once open`, await opener.isHidden());
  await eventually(() => shared.page.evaluate(() => Boolean(window.picker.map)));
  const result = await drawn(shared.page, 'picker');
  check(`${shared.engine}: the map draws`, result.found, JSON.stringify(result.last));
  check(
    `${shared.engine}: the worker came from the allowed path`,
    shared.seen.requests.includes('/assets/map/maplibre-gl-worker.mjs'),
  );
  check(
    `${shared.engine}: tiles came by range`,
    shared.seen.statuses.some(line => /^206 \/assets\/map\/tiles\//.test(line)),
    shared.seen.statuses.slice(0, 5),
  );
  check(
    `${shared.engine}: every map file answered`,
    shared.seen.statuses.every(line => /^(200|206) /.test(line)),
    shared.seen.statuses.filter(line => !/^(200|206) /.test(line)).slice(0, 5),
  );
  check(
    `${shared.engine}: pin node has setPoint`,
    await shared.page.evaluate(() => typeof window.picker.setPoint === 'function'),
  );

  shared.pin = shared.page.locator('#harness .pin-knap');
}

async function thePinIsMoved() {
  check(`${shared.engine}: the pin is on the map`, (await shared.pin.count()) === 1);
  const before = await shared.pin.boundingBox();
  const frame = await shared.page.locator('#harness .kortflade').boundingBox();
  check(
    `${shared.engine}: the pin starts in the middle`,
    Math.abs(before.x + before.width / 2 - (frame.x + frame.width / 2)) < 3 &&
      Math.abs(before.y + before.height / 2 - (frame.y + frame.height / 2)) < 3,
    JSON.stringify([before, frame]),
  );
  const startX = before.x + before.width / 2;
  const startY = before.y + before.height / 2;
  await shared.page.mouse.move(startX, startY);
  await shared.page.mouse.down();
  await shared.page.mouse.move(startX + 30, startY + 20, { steps: 4 });
  await shared.page.mouse.move(startX + 70, startY + 45, { steps: 6 });
  check(
    `${shared.engine}: nothing is reported while the pin is held`,
    (await shared.page.evaluate(() => window.moves.length)) === 0,
  );
  await shared.page.mouse.up();
  const dragged = await eventually(() => shared.page.evaluate(() => window.moves.at(-1)), 5000);
  check(`${shared.engine}: dragging the pin reports one new point`, Boolean(dragged));
  check(
    `${shared.engine}: east and south of the start`,
    dragged && dragged.lon > START.lon && dragged.lat < START.lat,
    JSON.stringify(dragged),
  );
  check(
    `${shared.engine}: one object with lat and lon`,
    dragged && Object.keys(dragged).sort().join() === 'lat,lon',
  );
  check(
    `${shared.engine}: the map did not pan under the drag`,
    near(await centerOf(shared.page), START, 1e-4),
    JSON.stringify(await centerOf(shared.page)),
  );
  const after = await shared.pin.boundingBox();
  check(
    `${shared.engine}: the pin sits where it was dropped`,
    Math.abs(after.x + after.width / 2 - (startX + 70)) < 4 &&
      Math.abs(after.y + after.height / 2 - (startY + 45)) < 4,
    JSON.stringify(after),
  );

  const count = await shared.page.evaluate(() => window.moves.length);
  await shared.pin.focus();
  for (let press = 0; press < 3; press += 1) await shared.page.keyboard.press('ArrowRight');
  await shared.page.keyboard.press('ArrowUp');
  const moved = await eventually(
    () => shared.page.evaluate(count => window.moves.length > count, count),
    5000,
  );
  check(`${shared.engine}: the keyboard moves the pin`, moved);
  await shared.page.waitForTimeout(900);
  const settled = await shared.page.evaluate(() => window.moves.length);
  check(
    `${shared.engine}: a run of keys reports once`,
    settled === count + 1,
    `${count} ${settled}`,
  );
  const keyed = await shared.page.evaluate(() => window.moves.at(-1));
  check(
    `${shared.engine}: right and up moved east and north`,
    keyed.lon > dragged.lon && keyed.lat > dragged.lat,
    JSON.stringify([dragged, keyed]),
  );
  check(
    `${shared.engine}: the arrow keys did not pan the map`,
    near(await centerOf(shared.page), START, 1e-4),
  );
  check(
    `${shared.engine}: the node reports the same point`,
    await shared.page.evaluate(point => {
      const now = window.picker.getPoint();
      return now.lat === point.lat && now.lon === point.lon;
    }, keyed),
  );

  shared.zoomed = await shared.page.evaluate(() => window.picker.map.getZoom());
  await shared.page.keyboard.press('+');
}

async function theMapFollows() {
  check(
    `${shared.engine}: plus zooms in`,
    await eventually(
      () => shared.page.evaluate(zoom => window.picker.map.getZoom() > zoom + 0.5, shared.zoomed),
      5000,
    ),
  );
  await shared.page.keyboard.press('-');
  check(
    `${shared.engine}: minus zooms out`,
    await eventually(
      () => shared.page.evaluate(zoom => window.picker.map.getZoom() < zoom + 0.5, shared.zoomed),
      5000,
    ),
  );
  check(
    `${shared.engine}: the map canvas is not a tab stop`,
    (await shared.page.evaluate(() => window.picker.map.getCanvas().tabIndex)) === -1,
  );
  const reported = await shared.page.evaluate(() => window.moves.length);
  await shared.page.evaluate(point => window.picker.setPoint(point), FAR);
  const arrived = await eventually(async () => near(await centerOf(shared.page), FAR), 5000);
  check(
    `${shared.engine}: setPoint brings the map to the typed point`,
    arrived,
    JSON.stringify(await centerOf(shared.page)),
  );
  const fieldsPin = await shared.page.evaluate(() => window.picker.getPoint());
  check(
    `${shared.engine}: setPoint moves the pin`,
    near(fieldsPin, FAR, 1e-5),
    JSON.stringify(fieldsPin),
  );
  check(
    `${shared.engine}: setPoint reports nothing back`,
    (await shared.page.evaluate(() => window.moves.length)) === reported,
  );
  check(
    `${shared.engine}: no policy violation`,
    (await shared.page.evaluate(() => window.violations)).length === 0,
    JSON.stringify(await shared.page.evaluate(() => window.violations)),
  );
  check(
    `${shared.engine}: no console error`,
    shared.seen.problems.length === 0,
    shared.seen.problems.slice(0, 3),
  );
}

export async function pickerSuite(engine, server, browser) {
  const { page, seen } = await newPage(browser, server);
  await step(`${engine}: no map file on screens without a map`, async () => {
    for (const hash of ['#hjem', '#papirkurv', '#mere', '#eksport']) {
      await open(page, server, hash);
      await page.waitForTimeout(300);
    }
    check(
      `${engine}: no map request on screens without a map`,
      mapRequests(seen).length === 0,
      mapRequests(seen),
    );
  });

  await step(`${engine}: the pin picker`, async () => {
    shared.page = page;
    shared.server = server;
    shared.engine = engine;
    shared.seen = seen;
    await thePickerOpens();
    await thePinIsMoved();
    await theMapFollows();
  });
  await page.context().close();
}
