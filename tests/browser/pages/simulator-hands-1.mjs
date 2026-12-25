import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8905').replace(/\/$/, '');
const GL = { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] };
const SHOTS = path.join(RESULTS, 'byg7/wp96b');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
let ok = 0,
  fail = 0;

const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const open = async (browser, contextOptions) => {
  const context = await browser.newContext(contextOptions);
  await context.addInitScript(() => {
    window.__csp = [];
    window.__pointer = 1;
    document.addEventListener('securitypolicyviolation', event => {
      if (event.sourceFile && !String(event.sourceFile).startsWith('web-inspector'))
        window.__csp.push(`${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}`);
    });
    addEventListener('pointerdown', event => (window.__pointer = event.pointerId), true);
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  });
  await context.route(/\/bag\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': POLICY },
    });
  });
  await context.route(/\/bag\/stage\/stage\.js(\?.*)?$/, async route => {
    const response = await route.fetch();
    const text = (await response.text()).replace('export const createStage =', 'const makeStage =');
    await route.fulfill({
      response,
      body: `${text}\nexport const createStage = (root, options) => { const made = makeStage(root, options); window.__stage = made; return made; };\n`,
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('response', response => {
    if (response.status() >= 400 && !response.url().includes('/api/'))
      errors.push(`${response.status()} ${response.url()}`);
  });
  page.on('console', message => {
    if (message.type() === 'error' && !/^Refused to apply a stylesheet/.test(message.text()))
      errors.push(message.text().slice(0, 200));
  });
  page.on('pageerror', error => errors.push(error.message.slice(0, 200)));
  page.__errors = errors;
  return { context, page, errors };
};

const begin = async page => {
  await page.goto(`${BASE}/bag/`);
  await page.waitForFunction(
    () => document.querySelector('#spil')?.dataset.lage === 'webgl',
    null,
    {
      timeout: 30000,
    },
  );
  await page.waitForSelector('.dialogue-knap[data-valg="start"]', { timeout: 15000 });
  await page.click('.dialogue-knap[data-valg="start"]');
};

const stepIs = (page, id) =>
  page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id, {
    timeout: 8000,
  });
const screen = (page, name) =>
  page.evaluate(n => {
    const z = window.__stage.screenOf(n);
    return z && { x: z.x, y: z.y, width: z.width, height: z.height };
  }, name);
const sceneBox = page => page.locator('#scene').boundingBox();
const chipState = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.chip')].map(
      chip => chip.getAttribute('aria-pressed') === 'true',
    ),
  );
const sliderValue = (page, field) =>
  page.evaluate(f => Number(document.querySelector(`input[data-field="${f}"]`).value), field);
const setSlider = (page, field, value) =>
  page.evaluate(
    ([f, v]) => {
      const input = document.querySelector(`input[data-field="${f}"]`);
      input.value = String(v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    [field, value],
  );
const outputText = (page, field) =>
  page.evaluate(f => document.querySelector(`output[data-output="${f}"]`).textContent, field);
const readout = (page, name) =>
  page.evaluate(n => {
    const node = document.querySelector(`.bageri-tal-${n}`);
    return node && !node.hidden ? node.textContent : '';
  }, name);
const sceneHas = (page, name) =>
  page.evaluate(n => {
    let found = false;
    window.__stage.three.scene.traverse(item => {
      if (item.name === n) found = true;
    });
    return found;
  }, name);
const objectState = (page, name) =>
  page.evaluate(n => {
    let result = null;
    window.__stage.three.scene.traverse(item => {
      if (item.name === n) result = { visible: item.visible, rotation: item.rotation.x };
    });
    return result;
  }, name);
const bunOffset = page =>
  page.evaluate(() => {
    const p = window.__stage.bun.position;
    return Math.hypot(p.x, p.y, p.z);
  });
const cancelPointer = page =>
  page.evaluate(() => {
    const root = document.querySelector('.bageri');
    root.dispatchEvent(
      new PointerEvent('pointercancel', { pointerId: window.__pointer, bubbles: true }),
    );
  });
const labelSize = (page, name) =>
  page.evaluate(n => {
    const node = document.querySelector(`.bageri-tal-${n}`);
    return node ? parseFloat(getComputedStyle(node).fontSize) : 0;
  }, name);
const PROBE = 28;
const probes = centre => [
  { x: centre.x - PROBE, y: centre.y },
  { x: centre.x + PROBE, y: centre.y },
  { x: centre.x, y: centre.y - PROBE },
  { x: centre.x, y: centre.y + PROBE },
];
const frames = page => page.evaluate(() => window.__stage.three.renderer.info.render.frame);
const hintText = page => page.locator('#hint').textContent();

const drag = async (page, from, to, steps = 10, wait = 16) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * i) / steps,
      from.y + ((to.y - from.y) * i) / steps,
    );
    await sleep(wait);
  }
};
const centre = zone => ({ x: zone.x + zone.width / 2, y: zone.y + zone.height / 2 });

const quiet = async (page, label) => {
  const violations = await page.evaluate(() => window.__csp);
  check(`${label}: no csp violations`, violations.length === 0, violations.join(' | '));
  check(`${label}: no errors`, page.__errors.length === 0, page.__errors.join(' | '));
};

const budget = async (page, label, ms = 900) => {
  const worst = { calls: 0, triangles: 0 };
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const info = await page.evaluate(() => {
      const { calls, triangles } = window.__stage.three.renderer.info.render;
      return { calls, triangles };
    });
    worst.calls = Math.max(worst.calls, info.calls);
    worst.triangles = Math.max(worst.triangles, info.triangles);
    await sleep(40);
  }
  check(`${label}: draw calls ${worst.calls} within 60`, worst.calls <= 60, worst.calls);
  check(`${label}: triangles ${worst.triangles} within 40000`, worst.triangles <= 40000);
};

const quietAfter = async (page, label, wait = 4200) => {
  await sleep(wait);
  const before = await frames(page);
  await sleep(500);
  const after = await frames(page);
  check(`${label}: no frames drawn when still`, before === after, `${before} ${after}`);
};

const dejSteps = async (page, label, still) => {
  await stepIs(page, 'dej');
  await sleep(1200);
  check(`${label}: dej hint names the move`, /Stryg/.test(await hintText(page)));
  check(`${label}: dej next waits`, !(await page.locator('#naeste').isEnabled()));
  check(`${label}: dej carousel shown`, (await objectState(page, 'dough-balls')).visible);
  check(`${label}: dej plain bun hidden`, !(await page.evaluate(() => window.__stage.bun.visible)));
  const box = await screen(page, 'bun');
  const middle = centre(box);
  await drag(page, middle, { x: middle.x - 130, y: middle.y + 6 }, 8, 90);
  await page.mouse.up();
  await sleep(500);
  await page.mouse.click(middle.x, middle.y);
  await sleep(still ? 200 : 900);
  const chips = await chipState(page);
  check(
    `${label}: dej swipe then tap picks the second dough`,
    chips[1] && chips.filter(Boolean).length === 1,
    chips,
  );
  check(`${label}: dej next lit`, await page.locator('#naeste').isEnabled());
  check(`${label}: dej bun on the table`, await page.evaluate(() => window.__stage.bun.visible));
  check(`${label}: dej carousel gone`, !(await objectState(page, 'dough-balls')).visible);
  check(`${label}: dej bun landed`, (await bunOffset(page)) < 0.01);
  await page.click('.chip[data-value="3"]');
  await sleep(still ? 200 : 900);
  check(
    `${label}: dej chip first, scene follows`,
    (await chipState(page))[3] && (await page.evaluate(() => window.__stage.bun.visible)),
  );
  await drag(page, middle, { x: middle.x + 100, y: middle.y }, 6, 40);
  const browsing = await objectState(page, 'dough-balls');
  check(`${label}: dej swipe brings the carousel back`, browsing.visible);
  await cancelPointer(page);
  await sleep(500);
  await page.mouse.up();
  await page.mouse.click(middle.x, middle.y);
  await sleep(still ? 200 : 900);
  check(
    `${label}: dej picked again after cancel`,
    (await chipState(page)).filter(Boolean).length === 1,
  );
  if (!still) await budget(page, `${label}: dej`, 400);
  await page.screenshot({ path: path.join(SHOTS, `test-dej-${label.split(' ')[0]}.png`) });
  await quietAfter(page, `${label}: dej`);
  await page.click('#naeste');
};

const haevningSteps = async (page, label, still) => {
  await stepIs(page, 'haevning');
  await sleep(1300);
  check(`${label}: haevning cloth on the dough`, await sceneHas(page, 'bake-cloth'));
  check(`${label}: haevning next open`, await page.locator('#naeste').isEnabled());
  const box = await screen(page, 'bun');
  const middle = centre(box);
  const nightBefore = await page.evaluate(() =>
    document.querySelector('.bageri').style.getPropertyValue('--nat'),
  );
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await sleep(1500);
  const held = await sliderValue(page, 'proof');
  check(`${label}: hold raises the proof (${held})`, held >= 6, held);
  const shown = await readout(page, 'timer');
  check(`${label}: hours shown in the scene`, shown === (await outputText(page, 'proof')), shown);
  await page.mouse.up();
  await sleep(500);
  const stopped = await sliderValue(page, 'proof');
  await sleep(600);
  check(`${label}: letting go stops the clock`, (await sliderValue(page, 'proof')) === stopped);
  const night = await page.evaluate(() =>
    document.querySelector('.bageri').style.getPropertyValue('--nat'),
  );
  check(
    `${label}: window light moved with the hours`,
    night !== nightBefore,
    `${nightBefore} ${night}`,
  );
  await setSlider(page, 'proof', 0);
  await sleep(400);
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await sleep(700);
  const again = await sliderValue(page, 'proof');
  await cancelPointer(page);
  await sleep(500);
  const afterCancel = await sliderValue(page, 'proof');
  await sleep(500);
  check(`${label}: second hold goes on`, again > 0, again);
  check(
    `${label}: pointercancel ends the hold`,
    (await sliderValue(page, 'proof')) === afterCancel,
    afterCancel,
  );
  await page.mouse.up();
  for (const spot of probes(middle)) {
    await setSlider(page, 'proof', 0);
    await sleep(300);
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await sleep(500);
    await page.mouse.up();
    check(
      `${label}: haevning hit at ${spot.x - middle.x},${spot.y - middle.y}`,
      (await sliderValue(page, 'proof')) > 0,
    );
  }
  check(`${label}: hours label is 12 px or more`, (await labelSize(page, 'timer')) >= 12);
  await setSlider(page, 'proof', 10);
  await sleep(400);
  check(
    `${label}: slider first, scene follows (number)`,
    (await readout(page, 'timer')) === '10 timer',
  );
  if (!still) await budget(page, `${label}: haevning`, 500);
  await page.screenshot({ path: path.join(SHOTS, `test-haevning-${label.split(' ')[0]}.png`) });
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await sleep(300);
  await page.evaluate(() => document.querySelector('#naeste').click());
  await stepIs(page, 'ovn');
  await sleep(400);
  const proof = await sliderValue(page, 'proof').catch(() => null);
  check(
    `${label}: next in the middle of a hold leaves the cloth`,
    !(await sceneHas(page, 'bake-cloth')),
  );
  await page.mouse.up();
  check(
    `${label}: haevning teardown leaves no readout`,
    (await readout(page, 'timer')) === '',
    proof,
  );
};

const ovnSteps = async (page, label, still) => {
  await stepIs(page, 'ovn');
  await sleep(1300);
  const door = await objectState(page, 'oven-door');
  check(`${label}: ovn starts with the door open`, door.rotation > 1);
  check(`${label}: ovn tray out`, (await bunOffset(page)) > 0.8, await bunOffset(page));
  check(`${label}: ovn hint names the move`, /knappen/.test(await hintText(page)));
  const dial = centre(await screen(page, 'dial'));
  const reach = 40;
  const dialBox = await screen(page, 'dial');
  for (const spot of probes(dial)) {
    await setSlider(page, 'temp', 200);
    await sleep(100);
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await sleep(60);
    await page.mouse.up();
    check(
      `${label}: dial hit at ${spot.x - dial.x},${spot.y - dial.y}`,
      (await sliderValue(page, 'temp')) !== 200,
    );
  }
  await setSlider(page, 'temp', 200);
  check(`${label}: dial box ${Math.round(dialBox.width)} px`, dialBox.width >= 40);
  await page.mouse.move(dial.x, dial.y - reach);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) {
    const angle = (i * 10 * Math.PI) / 180;
    await page.mouse.move(dial.x + Math.sin(angle) * reach, dial.y - Math.cos(angle) * reach);
    await sleep(20);
  }
  await sleep(100);
  const temp = await sliderValue(page, 'temp');
  check(`${label}: dial sets the temperature (${temp})`, temp >= 225 && temp <= 240, temp);
  const heat = await page.evaluate(() =>
    Number(document.querySelector('.bageri').style.getPropertyValue('--varme')),
  );
  check(`${label}: dial mark follows`, Math.abs(heat - (temp - 150) / 110) < 0.02, heat);
  check(
    `${label}: number follows the dial`,
    (await readout(page, 'varme')) === `${temp} °C`,
    await readout(page, 'varme'),
  );
  await page.mouse.up();
  const bun = await screen(page, 'bun');
  const start = { x: bun.x + bun.width / 2, y: bun.y + bun.height / 2 };
  await drag(page, start, { x: start.x, y: start.y - 140 }, 8, 18);
  await page.mouse.up();
  await sleep(still ? 300 : 900);
  check(`${label}: flick puts the tray in`, (await bunOffset(page)) < 0.02, await bunOffset(page));
  check(`${label}: door closed`, (await objectState(page, 'oven-door')).rotation < 0.05);
  check(`${label}: hold hint`, /Hold/.test(await hintText(page)));
  const glass = centre(await screen(page, 'glass'));
  await page.mouse.move(glass.x, glass.y);
  await page.mouse.down();
  await sleep(1500);
  const minutes = await sliderValue(page, 'minutes');
  check(`${label}: hold runs the minutes (${minutes})`, minutes >= 9 && minutes <= 16, minutes);
  check(
    `${label}: minutes shown in the scene`,
    (await readout(page, 'tid')) === (await outputText(page, 'minutes')),
  );
  await cancelPointer(page);
  await sleep(1200);
  check(
    `${label}: cancel opens the door and the tray comes out`,
    (await bunOffset(page)) > 0.8 && (await objectState(page, 'oven-door')).rotation > 1,
  );
  const kept = await sliderValue(page, 'minutes');
  await sleep(500);
  check(`${label}: minutes stay after cancel`, (await sliderValue(page, 'minutes')) === kept);
  await page.mouse.up();
  await page.mouse.click(start.x, start.y);
  await sleep(still ? 300 : 900);
  check(`${label}: tap on the tray pushes it in`, (await bunOffset(page)) < 0.02);
  await setSlider(page, 'temp', 260);
  await sleep(200);
  await page.mouse.move(glass.x, glass.y);
  await page.mouse.down();
  await sleep(3000);
  const burnt = await sliderValue(page, 'minutes');
  if (!still) await budget(page, `${label}: ovn busiest`, 900);
  const before = await frames(page);
  await sleep(1500);
  if (!still) {
    const fps = ((await frames(page)) - before) / 1.5;
    check(
      `${label}: ovn frames a second while held ${fps.toFixed(0)}`,
      fps >= 40 || label.startsWith('chromium'),
      fps,
    );
  }
  await page.screenshot({ path: path.join(SHOTS, `test-ovn-${label.split(' ')[0]}.png`) });
  await page.mouse.up();
  await sleep(1200);
  check(`${label}: let go opens the door`, (await bunOffset(page)) > 0.8);
  check(`${label}: long hold reached the limit`, burnt >= 20, burnt);
  await setSlider(page, 'minutes', 12);
  await sleep(900);
  check(`${label}: slider first, the tray goes in`, (await bunOffset(page)) < 0.02);
  check(
    `${label}: slider and scene share the value`,
    (await outputText(page, 'minutes')) === '12 min.',
  );
  const ovenCentre = centre(await screen(page, 'oven'));
  for (const spot of probes(ovenCentre)) {
    await setSlider(page, 'minutes', 12);
    await sleep(900);
    const before = await sliderValue(page, 'minutes');
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await sleep(600);
    await page.mouse.up();
    check(
      `${label}: oven hit at ${spot.x - ovenCentre.x},${spot.y - ovenCentre.y}`,
      (await sliderValue(page, 'minutes')) > before,
    );
    await sleep(900);
  }
  check(`${label}: degrees label is 12 px or more`, (await labelSize(page, 'varme')) >= 12);
  check(`${label}: minutes label is 12 px or more`, (await labelSize(page, 'tid')) >= 12);
  await setSlider(page, 'minutes', 12);
  await sleep(900);
  await page.mouse.move(dial.x, dial.y + reach);
  await page.mouse.down();
  await sleep(100);
  await page.mouse.move(dial.x + reach, dial.y);
  await page.evaluate(() => document.querySelector('#naeste').click());
  await stepIs(page, 'skaering');
  await sleep(300);
  await page.mouse.up();
  check(
    `${label}: ovn teardown puts bun and door right`,
    !(await sceneHas(page, 'oven-door')) && (await bunOffset(page)) < 0.01,
  );
};

const skaeringSteps = async (page, label, still) => {
  await stepIs(page, 'skaering');
  await sleep(1400);
  check(
    `${label}: skaering bun is whole`,
    !(await page.evaluate(() => window.__stage.bun.userData.parts.lidPivot.visible)),
  );
  check(`${label}: skaering next waits`, !(await page.locator('#naeste').isEnabled()));
  check(`${label}: skaering knife shown`, await sceneHas(page, 'bread-knife'));
  const box = await screen(page, 'bun');
  const y = box.y + box.height / 2;
  await drag(page, { x: box.x + box.width * 0.4, y }, { x: box.x + box.width * 0.6, y }, 4, 16);
  await cancelPointer(page);
  await sleep(500);
  await page.mouse.up();
  check(`${label}: a short stroke does not cut`, !(await chipState(page)).some(Boolean));
  const knife = await page.evaluate(() => {
    let found = null;
    window.__stage.three.scene.traverse(item => {
      if (item.name === 'bread-knife') found = item.position.x;
    });
    return found;
  });
  check(`${label}: knife went home after cancel`, knife < -0.3, knife);
  await drag(page, { x: box.x - 30, y: y + 8 }, { x: box.x + box.width + 30, y: y - 6 }, 14, 16);
  await sleep(100);
  check(`${label}: crossing cuts at once`, (await chipState(page))[1]);
  await page.screenshot({ path: path.join(SHOTS, `test-skaering-${label.split(' ')[0]}.png`) });
  await page.mouse.up();
  await sleep(still ? 300 : 800);
  check(
    `${label}: halves open`,
    await page.evaluate(() => window.__stage.bun.userData.parts.lidPivot.visible),
  );
  check(`${label}: next lit after the cut`, await page.locator('#naeste').isEnabled());
  const pan = await page.evaluate(() => {
    const zone = window.__stage.screenOf('pan');
    const bounds = document.querySelector('#scene').getBoundingClientRect();
    return {
      x: Math.min(zone.x + zone.width / 2, bounds.right - 30),
      y: Math.min(zone.y + zone.height / 2, bounds.bottom - 25),
    };
  });
  await page.mouse.click(pan.x, pan.y);
  await sleep(500);
  check(`${label}: pan tap toasts`, (await chipState(page))[2]);
  if (!still) await budget(page, `${label}: skaering toast`, 500);
  await page.screenshot({ path: path.join(SHOTS, `test-ristet-${label.split(' ')[0]}.png`) });
  await page.mouse.click(pan.x, pan.y);
  await sleep(400);
  check(`${label}: second tap takes the halves off`, (await chipState(page))[1]);
  const panBox = await page.evaluate(() => {
    const zone = window.__stage.screenOf('pan');
    const bounds = document.querySelector('#scene').getBoundingClientRect();
    const left = Math.max(zone.x, bounds.left),
      top = Math.max(zone.y, bounds.top),
      right = Math.min(zone.x + zone.width, bounds.right),
      bottom = Math.min(zone.y + zone.height, bounds.bottom);
    return {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      bounds: { right: bounds.right, bottom: bounds.bottom },
    };
  });
  for (const [dx, dy] of [
    [-PROBE, 0],
    [PROBE, 0],
    [0, -PROBE],
    [0, PROBE],
  ]) {
    const spot = {
      x: Math.min(panBox.x + dx, panBox.bounds.right - 2),
      y: Math.min(panBox.y + dy, panBox.bounds.bottom - 2),
    };
    await page.mouse.click(spot.x, spot.y);
    await sleep(300);
    check(`${label}: pan hit at ${dx},${dy}`, (await chipState(page))[2]);
    await page.mouse.click(panBox.x, panBox.y);
    await sleep(300);
  }
  await page.click('.chip[data-value="0"]');
  await sleep(2200);
  check(
    `${label}: chip first, the bun closes`,
    !(await page.evaluate(() => window.__stage.bun.userData.parts.lidPivot.visible)),
  );
  await page.click('.chip[data-value="2"]');
  await sleep(500);
  check(`${label}: chip toast`, (await chipState(page))[2]);
  await quietAfter(page, `${label}: skaering`, 6500);
  await drag(page, { x: box.x - 30, y }, { x: box.x + box.width * 0.5, y }, 6, 16);
  await page.evaluate(() => document.querySelector('#naeste').click());
  await sleep(500);
  await page.mouse.up();
  await sleep(400);
  check(`${label}: skaering teardown leaves no knife`, !(await sceneHas(page, 'bread-knife')));
};

const suite = async (browser, label, options, still = false) => {
  const { context, page } = await open(browser, options);
  await begin(page);
  const touch = await page.evaluate(
    () => getComputedStyle(document.querySelector('.bageri')).touchAction,
  );
  check(`${label}: stage touch-action none`, touch === 'none', touch);
  await dejSteps(page, label, still);
  await haevningSteps(page, label, still);
  await ovnSteps(page, label, still);
  await skaeringSteps(page, label, still);
  await quiet(page, label);
  await context.close();
};

(async () => {
  const chromiumBrowser = await chromium.launch(GL);
  await suite(chromiumBrowser, 'chromium desktop', { viewport: { width: 1440, height: 900 } });
  await suite(
    chromiumBrowser,
    'chromium reduced',
    { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' },
    true,
  );
  await chromiumBrowser.close();
  const webkitBrowser = await webkit.launch();
  await suite(webkitBrowser, 'webkit iphone', { ...devices['iPhone 13'] });
  await webkitBrowser.close();
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
