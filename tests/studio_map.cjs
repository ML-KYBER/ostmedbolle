'use strict';

const { spawn, spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const root = path.resolve(__dirname, '..');
const build = path.resolve(process.env.STUDIO_BUILD || path.join(root, 'studio', 'dist'));
const ONLY = process.env.STUDIO_ONLY || '';
const START = { lat: 55.693209, lon: 12.55229 };
const FAR = { lat: 55.7101, lon: 12.5902 };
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
    const where = String(error.stack)
      .split('\n')
      .filter(line => line.includes('studio_map.cjs'))
      .map(line => line.replace(/^.*studio_map\.cjs:/, '').replace(')', ''))
      .join(' ');
    console.log(`FAIL ${name}: ${String(error.message).split('\n')[0]} at ${where}`);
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
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-map-'));
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(build, 'public'),
      path.join(root, 'tests', 'studio_router.php'),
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
    token: execFileSync('php', [path.join(root, 'tests', 'studio_session.php'), 'Test A'], {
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
  const text = execFileSync('node', [path.join(root, 'studio', 'places-to-json.mjs')], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-map-seed-'));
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
  return reply.json();
}

async function poll(fn, ms = 15000) {
  const end = Date.now() + ms;
  let last;
  for (;;) {
    last = await fn();
    if (last) return last;
    if (Date.now() > end) return last;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

async function newPage(browser, server, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1000, height: 900 },
    ...options,
  });
  await context.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const seen = { problems: [], requests: [], statuses: [] };
  page.on(
    'console',
    message =>
      message.type() === 'error' &&
      !/status of 40[39]/.test(message.text()) &&
      seen.problems.push(message.text()),
  );
  page.on('pageerror', error => seen.problems.push(`pageerror ${error.message}`));
  page.on('requestfailed', request => seen.problems.push(`failed ${request.url()}`));
  page.on('request', request => seen.requests.push(new URL(request.url()).pathname));
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.pathname.startsWith('/assets/map/')) {
      seen.statuses.push(`${response.status()} ${url.pathname}`);
    }
  });
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.violations.push(
        `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}`,
      );
    });
  });
  return { context, page, seen };
}

async function open(page, server, hash) {
  await page.goto('about:blank');
  await page.goto(`${server.base}/${hash}`, { waitUntil: 'load' });
  await page.waitForSelector('body[data-klar]', { timeout: 8000 });
}

const mapRequests = seen => seen.requests.filter(url => url.startsWith('/assets/map/'));

async function drawn(page, which) {
  let last = null;
  const found = await poll(async () => {
    last = await page.evaluate(
      name =>
        new Promise(resolve => {
          const map = name === 'picker' ? window.picker.map : window[name].node.map;
          map.once('render', () => {
            const gl = map.getCanvas().getContext('webgl2');
            const width = gl.drawingBufferWidth;
            const height = gl.drawingBufferHeight;
            const pixels = new Uint8Array(width * height * 4);
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            const counts = new Map();
            for (let index = 0; index < pixels.length; index += 16) {
              const key =
                ((pixels[index] >> 4) << 8) |
                ((pixels[index + 1] >> 4) << 4) |
                (pixels[index + 2] >> 4);
              counts.set(key, (counts.get(key) ?? 0) + 1);
            }
            const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
            resolve({ colours: counts.size, top: Math.max(...counts.values()) / total });
          });
          map.triggerRepaint();
        }),
      which,
    );
    return last.colours >= 8 && last.top < 0.93;
  });
  return { found, last };
}

async function mountPicker(page, point, opened = true, width = 420) {
  return page.evaluate(
    async ({ point, width, opened }) => {
      const { pinPicker } = await import('/assets/js/studio-map.js');
      window.moves = [];
      const host = document.createElement('div');
      host.id = 'harness';
      host.style.setProperty('width', `${width}px`);
      host.style.setProperty('margin', '20px');
      document.querySelector('#indhold').prepend(host);
      const picker = pinPicker({ ...point, onChange: next => window.moves.push(next) });
      window.picker = picker;
      host.append(picker);
      if (opened) await picker.open();
      return true;
    },
    { point, width, opened },
  );
}

const centerOf = page =>
  page.evaluate(() => {
    const { lat, lng } = window.picker.map.getCenter();
    return { lat, lon: lng };
  });

const near = (a, b, eps = 1e-5) => Math.abs(a.lat - b.lat) < eps && Math.abs(a.lon - b.lon) < eps;

async function pickerSuite(engine, server, browser) {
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
    await open(page, server, '#hjem');
    await mountPicker(page, START, false);
    await page.waitForTimeout(400);
    check(
      `${engine}: a closed picker asks for no map file`,
      mapRequests(seen).length === 0,
      mapRequests(seen),
    );
    const opener = page.locator('#harness .pinvaelger button', { hasText: 'Vis kortet' });
    check(`${engine}: a closed picker offers the map`, await opener.isVisible());
    await page.evaluate(point => window.picker.setPoint(point), FAR);
    check(
      `${engine}: setPoint works on a closed picker`,
      near(await page.evaluate(() => window.picker.getPoint()), FAR, 1e-9),
    );
    await page.evaluate(point => window.picker.setPoint(point), START);
    await opener.click();
    await page.locator('#harness .pin-knap').waitFor({ timeout: 15000 });
    check(`${engine}: the map files load when the map is opened`, mapRequests(seen).length > 0);
    check(`${engine}: the offer is gone once open`, await opener.isHidden());
    await poll(() => page.evaluate(() => Boolean(window.picker.map)));
    const result = await drawn(page, 'picker');
    check(`${engine}: the map draws`, result.found, JSON.stringify(result.last));
    check(
      `${engine}: the worker came from the allowed path`,
      seen.requests.includes('/assets/map/maplibre-gl-worker.mjs'),
    );
    check(
      `${engine}: tiles came by range`,
      seen.statuses.some(line => /^206 \/assets\/map\/tiles\//.test(line)),
      seen.statuses.slice(0, 5),
    );
    check(
      `${engine}: every map file answered`,
      seen.statuses.every(line => /^(200|206) /.test(line)),
      seen.statuses.filter(line => !/^(200|206) /.test(line)).slice(0, 5),
    );
    check(
      `${engine}: pin node has setPoint`,
      await page.evaluate(() => typeof window.picker.setPoint === 'function'),
    );

    const pin = page.locator('#harness .pin-knap');
    check(`${engine}: the pin is on the map`, (await pin.count()) === 1);
    const before = await pin.boundingBox();
    const frame = await page.locator('#harness .kortflade').boundingBox();
    check(
      `${engine}: the pin starts in the middle`,
      Math.abs(before.x + before.width / 2 - (frame.x + frame.width / 2)) < 3 &&
        Math.abs(before.y + before.height / 2 - (frame.y + frame.height / 2)) < 3,
      JSON.stringify([before, frame]),
    );
    const startX = before.x + before.width / 2;
    const startY = before.y + before.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 30, startY + 20, { steps: 4 });
    await page.mouse.move(startX + 70, startY + 45, { steps: 6 });
    check(
      `${engine}: nothing is reported while the pin is held`,
      (await page.evaluate(() => window.moves.length)) === 0,
    );
    await page.mouse.up();
    const dragged = await poll(() => page.evaluate(() => window.moves.at(-1)), 5000);
    check(`${engine}: dragging the pin reports one new point`, Boolean(dragged));
    check(
      `${engine}: east and south of the start`,
      dragged && dragged.lon > START.lon && dragged.lat < START.lat,
      JSON.stringify(dragged),
    );
    check(
      `${engine}: one object with lat and lon`,
      dragged && Object.keys(dragged).sort().join() === 'lat,lon',
    );
    check(
      `${engine}: the map did not pan under the drag`,
      near(await centerOf(page), START, 1e-4),
      JSON.stringify(await centerOf(page)),
    );
    const after = await pin.boundingBox();
    check(
      `${engine}: the pin sits where it was dropped`,
      Math.abs(after.x + after.width / 2 - (startX + 70)) < 4 &&
        Math.abs(after.y + after.height / 2 - (startY + 45)) < 4,
      JSON.stringify(after),
    );

    const count = await page.evaluate(() => window.moves.length);
    await pin.focus();
    for (let press = 0; press < 3; press += 1) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    const moved = await poll(
      () => page.evaluate(count => window.moves.length > count, count),
      5000,
    );
    check(`${engine}: the keyboard moves the pin`, moved);
    await page.waitForTimeout(900);
    const settled = await page.evaluate(() => window.moves.length);
    check(`${engine}: a run of keys reports once`, settled === count + 1, `${count} ${settled}`);
    const keyed = await page.evaluate(() => window.moves.at(-1));
    check(
      `${engine}: right and up moved east and north`,
      keyed.lon > dragged.lon && keyed.lat > dragged.lat,
      JSON.stringify([dragged, keyed]),
    );
    check(`${engine}: the arrow keys did not pan the map`, near(await centerOf(page), START, 1e-4));
    check(
      `${engine}: the node reports the same point`,
      await page.evaluate(point => {
        const now = window.picker.getPoint();
        return now.lat === point.lat && now.lon === point.lon;
      }, keyed),
    );

    const zoomed = await page.evaluate(() => window.picker.map.getZoom());
    await page.keyboard.press('+');
    check(
      `${engine}: plus zooms in`,
      await poll(
        () => page.evaluate(zoom => window.picker.map.getZoom() > zoom + 0.5, zoomed),
        5000,
      ),
    );
    await page.keyboard.press('-');
    check(
      `${engine}: minus zooms out`,
      await poll(
        () => page.evaluate(zoom => window.picker.map.getZoom() < zoom + 0.5, zoomed),
        5000,
      ),
    );
    check(
      `${engine}: the map canvas is not a tab stop`,
      (await page.evaluate(() => window.picker.map.getCanvas().tabIndex)) === -1,
    );
    const reported = await page.evaluate(() => window.moves.length);
    await page.evaluate(point => window.picker.setPoint(point), FAR);
    const arrived = await poll(async () => near(await centerOf(page), FAR), 5000);
    check(
      `${engine}: setPoint brings the map to the typed point`,
      arrived,
      JSON.stringify(await centerOf(page)),
    );
    const fieldsPin = await page.evaluate(() => window.picker.getPoint());
    check(
      `${engine}: setPoint moves the pin`,
      near(fieldsPin, FAR, 1e-5),
      JSON.stringify(fieldsPin),
    );
    check(
      `${engine}: setPoint reports nothing back`,
      (await page.evaluate(() => window.moves.length)) === reported,
    );
    check(
      `${engine}: no policy violation`,
      (await page.evaluate(() => window.violations)).length === 0,
      JSON.stringify(await page.evaluate(() => window.violations)),
    );
    check(`${engine}: no console error`, seen.problems.length === 0, seen.problems.slice(0, 3));
  });
  await page.context().close();
}

async function motionSuite(engine, server, browser) {
  const calm = await newPage(browser, server, { reducedMotion: 'reduce' });
  await step(`${engine}: reduced motion`, async () => {
    await open(calm.page, server, '#hjem');
    await mountPicker(calm.page, START);
    await calm.page.evaluate(() => {
      window.frames = 0;
      window.picker.map.on('move', () => (window.frames += 1));
    });
    await calm.page.evaluate(point => window.picker.setPoint(point), FAR);
    check(
      `${engine}: reduced motion jumps at once`,
      near(await centerOf(calm.page), FAR, 1e-6),
      JSON.stringify(await centerOf(calm.page)),
    );
    await calm.page.waitForTimeout(700);
    check(
      `${engine}: reduced motion makes one move and no fly`,
      (await calm.page.evaluate(() => window.frames)) === 1,
      await calm.page.evaluate(() => window.frames),
    );
  });
  await calm.context.close();
  const lively = await newPage(browser, server);
  await step(`${engine}: normal motion glides`, async () => {
    await open(lively.page, server, '#hjem');
    await mountPicker(lively.page, START);
    await lively.page.evaluate(point => window.picker.setPoint(point), FAR);
    check(`${engine}: normal motion does not jump`, !near(await centerOf(lively.page), FAR, 1e-6));
    check(
      `${engine}: normal motion arrives`,
      await poll(async () => near(await centerOf(lively.page), FAR, 1e-6), 5000),
    );
  });
  await lively.context.close();
}

async function previewSuite(engine, server, browser, places) {
  const { page, seen } = await newPage(browser, server);
  await step(`${engine}: the preview map`, async () => {
    await open(page, server, '#hjem');
    const shown = await page.evaluate(
      async ({ texts }) => {
        const { previewMap } = await import('/assets/js/studio-map.js');
        const host = document.createElement('div');
        host.id = 'preview';
        host.style.setProperty('margin', '20px');
        document.querySelector('#indhold').prepend(host);
        window.preview = previewMap(host, texts);
        await window.preview.node.ready;
        return true;
      },
      { texts: places.map(place => JSON.stringify(place)) },
    );
    check(`${engine}: the preview mounts`, shown);
    const result = await drawn(page, 'preview');
    check(`${engine}: the preview draws`, result.found, JSON.stringify(result.last));
    const features = await poll(
      () =>
        page.evaluate(
          () =>
            window.preview.node.map.queryRenderedFeatures({ layers: ['boller', 'bunker'] }).length,
        ),
      10000,
    );
    check(`${engine}: the places show as pins`, features > 0, features);
    check(
      `${engine}: no card before a tap`,
      await page.locator('#preview .forhaandskort-kort').isHidden(),
    );
    await page.evaluate(() => window.preview.remove());

    await page.evaluate(
      async ({ one }) => {
        const { previewMap } = await import('/assets/js/studio-map.js');
        const host = document.createElement('div');
        host.id = 'single';
        host.style.setProperty('margin', '20px');
        document.querySelector('#indhold').prepend(host);
        window.single = previewMap(host, [one]);
        await window.single.node.ready;
      },
      { one: places[0] },
    );
    const spot = await poll(
      () =>
        page.evaluate(
          ({ lat, lon }) => {
            const { map } = window.single.node;
            if (!map.queryRenderedFeatures({ layers: ['boller'] }).length) return null;
            const at = map.project([lon, lat]);
            const box = map.getCanvas().getBoundingClientRect();
            return { x: box.left + at.x + 6, y: box.top + at.y - 14 };
          },
          { lat: places[0].lat, lon: places[0].lon },
        ),
      10000,
    );
    check(`${engine}: one place shows as a pin`, Boolean(spot));
    if (spot) {
      await page.mouse.click(spot.x, spot.y);
      const name = await poll(
        () =>
          page
            .locator('#single .forhaandskort-kort h3.o-navn')
            .innerText()
            .catch(() => ''),
        5000,
      );
      check(`${engine}: a tap opens the place card`, name === places[0].navn, name);
      await page.locator('#single .forhaandskort-kort button', { hasText: 'Luk' }).click();
      check(
        `${engine}: the card closes`,
        await page.locator('#single .forhaandskort-kort').isHidden(),
      );
    }
    check(
      `${engine}: the preview raised no violation`,
      (await page.evaluate(() => window.violations)).length === 0,
      JSON.stringify(await page.evaluate(() => window.violations)),
    );
    check(
      `${engine}: the preview raised no console error`,
      seen.problems.length === 0,
      seen.problems.slice(0, 3),
    );
  });
  await page.context().close();
}

async function wiredSuite(engine, server, browser) {
  const { page, seen } = await newPage(browser, server);
  await step(`${engine}: the review flow map`, async () => {
    await open(page, server, '#ny');
    await page.getByRole('button', { name: 'Nyt sted' }).click();
    const offer = page.locator('#nyt-form .pin button', { hasText: 'Vis kortet' });
    await offer.waitFor({ timeout: 8000 });
    check(`${engine}: the new place form offers the map`, true);
    check(
      `${engine}: the form asks for no map file before it is opened`,
      mapRequests(seen).length === 0,
      mapRequests(seen),
    );
    await page.fill('#f-lat', '55.7012');
    await page.fill('#f-lon', '12.5521');
    await page.locator('#f-lon').blur();
    await offer.click();
    await page.locator('#nyt-form .pin .pin-knap').waitFor({ timeout: 15000 });
    check(`${engine}: the new place form holds a map`, true);
    await page.locator('#nyt-form .pin .maplibregl-canvas').waitFor();
    const pinNode = '#nyt-form .pin .pinvaelger';
    await poll(() => page.evaluate(sel => Boolean(document.querySelector(sel)?.map), pinNode));
    const opened = await page.evaluate(sel => document.querySelector(sel).getPoint(), pinNode);
    check(
      `${engine}: the map opens on the typed point`,
      Math.abs(opened.lat - 55.7012) < 1e-6 && Math.abs(opened.lon - 12.5521) < 1e-6,
      JSON.stringify(opened),
    );
    await page.fill('#f-lat', '55.7112');
    await page.fill('#f-lon', '12.5421');
    await page.locator('#f-lon').blur();
    const followed = await poll(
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
    await poll(() =>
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
    const lon = await poll(async () => {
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
    const places = (await api(server, 'steder')).steder;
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
    await poll(() => page.evaluate(sel => Boolean(document.querySelector(sel)?.map), editorNode));
    check(`${engine}: the editor holds a map`, true);
    const field = page
      .locator('#indhold > section[data-skaerm="sted"]')
      .getByLabel('Breddegrad', { exact: true });
    await field.fill('55,7');
    await field.blur();
    const followed = await poll(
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

const frameBoxes = (page, host) =>
  page.evaluate(selector => {
    const rect = node => {
      const box = node.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
    };
    const frame = document.querySelector(`${selector} .kortramme`);
    const surface = document.querySelector(`${selector} .kortflade`);
    const canvas = document.querySelector(`${selector} canvas.maplibregl-canvas`);
    if (!frame || !surface || !canvas) return null;
    return { frame: rect(frame), surface: rect(surface), canvas: rect(canvas) };
  }, host);

const inside = (inner, outer) =>
  inner.left >= outer.left - 0.5 &&
  inner.top >= outer.top - 0.5 &&
  inner.right <= outer.right + 0.5 &&
  inner.bottom <= outer.bottom + 0.5;

const fills = (canvas, surface) =>
  canvas.right - canvas.left >= surface.right - surface.left - 1.5 &&
  canvas.bottom - canvas.top >= surface.bottom - surface.top - 1.5;

async function frameSuite(engine, server, browser) {
  const { page } = await newPage(browser, server);
  const places = (await api(server, 'steder')).steder;
  const longest = places.reduce((a, b) => (b.navn.length > a.navn.length ? b : a));
  const views = [
    {
      name: 'new place step',
      hash: '#ny',
      host: '#nyt-form .pin',
      prepare: () => page.getByRole('button', { name: 'Nyt sted' }).click(),
    },
    {
      name: 'place editor',
      hash: `#sted/${longest.id}`,
      host: '.sted-pin',
      prepare: async () => {},
    },
  ];
  const sizes = [
    ['computer', 1440, 900],
    ['narrow computer', 1100, 800],
    ['phone', 390, 844],
    ['computer again', 1440, 900],
  ];
  for (const view of views) {
    await step(`${engine}: the ${view.name} map frame`, async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, server, view.hash);
      await view.prepare();
      await page.locator(`${view.host} button`, { hasText: 'Vis kortet' }).click();
      await page.locator(`${view.host} .pin-knap`).waitFor({ timeout: 15000 });
      await poll(() =>
        page.evaluate(
          selector => document.querySelector(`${selector} .pinvaelger`).map?.loaded() === true,
          view.host,
        ),
      );
      for (const [label, width, height] of sizes) {
        await page.setViewportSize({ width, height });
        const offer = page.locator(`${view.host} button`, { hasText: 'Vis kortet' });
        const settled = await poll(async () => {
          if (await offer.isVisible()) await offer.click();
          const boxes = await frameBoxes(page, view.host);
          return (
            Boolean(boxes) &&
            fills(boxes.canvas, boxes.surface) &&
            inside(boxes.canvas, boxes.frame)
          );
        }, 8000);
        const boxes = await frameBoxes(page, view.host);
        check(
          `${engine}: ${view.name} at ${label}: the canvas lies inside the frame and fills it`,
          settled,
          JSON.stringify(boxes),
        );
      }
    });
  }
  await page.context().close();
}

async function engineRun(name, launcher, places) {
  const browser = await launcher.launch(
    name === 'chromium' ? { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
  );
  const server = await startServer();
  try {
    if (!ONLY || ONLY === 'module') {
      await pickerSuite(name, server, browser);
      await motionSuite(name, server, browser);
      await previewSuite(name, server, browser, places);
    }
    if (!ONLY || ONLY === 'wired') {
      seed(server);
      await wiredSuite(name, server, browser);
      await frameSuite(name, server, browser);
    }
  } finally {
    await browser.close();
    server.stop();
  }
}

async function run() {
  const module = await import(
    pathToFileURL(path.join(root, 'coming-soon', 'kort', 'steder.js')).href
  );
  const places = module.steder
    .filter(item => item.lat > 55.62 && item.lat < 55.75 && item.lon > 12.45 && item.lon < 12.65)
    .slice(0, 12);
  try {
    await engineRun('chromium', chromium, places);
    await engineRun('webkit', webkit, places);
  } catch (error) {
    fail += 1;
    console.log(`FAIL run: ${String(error.stack).split('\n').slice(0, 3).join(' | ')}`);
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
}

run();
