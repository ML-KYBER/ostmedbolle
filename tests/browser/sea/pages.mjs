import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RESULTS } from '../../support/paths.mjs';
import { check, finish, launch, open, seaTools } from './lib.mjs';
import { probe, sunButton } from './measure.mjs';

const SHEETS = path.join(RESULTS, 'havet/byg');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'hav-sider-'));
const FFMPEG = 'ffmpeg';
const AXE = fs.readFileSync(
  'axe-core/axe.min.js',
  'utf8',
);
const SIZES = [
  { name: '320x568', size: [320, 568] },
  { name: '390x844', size: [390, 844] },
  { name: '390x844-nat', size: [390, 844], night: true },
  { name: '390x844-stor', size: [390, 844], big: '200%' },
  { name: '430x932', size: [430, 932] },
  { name: '844x390', size: [844, 390] },
  { name: '768x1024', size: [768, 1024] },
  { name: '1024x768', size: [1024, 768] },
  { name: '1440x900', size: [1440, 900] },
  { name: '1920x1080', size: [1920, 1080] },
];
const ONLY = process.argv.slice(2).filter(value => !value.startsWith('http'));
const store = {
  'bmo-ostebank': '75',
  'bmo-hav': {
    trips: 1,
    met: true,
    found: ['havn', 'fyr', 'ost', 'vrag', 'sael'],
    done: { fyr: {}, ost: {} },
    animals: ['marsvin'],
  },
};

const sheet = (name, files, [width, height]) => {
  const columns = width > height ? 3 : 6,
    cell = Math.min(width, Math.floor(2200 / columns)),
    tall = Math.round((cell * height) / width),
    inputs = files.flatMap(file => ['-i', file]),
    scaled = files.map((_, i) => `[${i}]scale=${cell - 6}:${tall - 6},pad=${cell}:${tall}[p${i}]`),
    layout = files.map((_, i) => `${(i % columns) * cell}_${Math.floor(i / columns) * tall}`),
    stack = `${files.map((_, i) => `[p${i}]`).join('')}xstack=inputs=${files.length}:layout=${layout.join('|')}:fill=0x888888`;
  execFileSync(FFMPEG, [
    ...['-v', 'error', '-y', ...inputs],
    ...['-filter_complex', [...scaled, stack].join(';'), '-frames:v', '1', '-q:v', '4'],
    path.join(SHEETS, `p1-${name}.jpg`),
  ]);
};

const accessible = async ({ page }, root) => {
  await page.evaluate(AXE);
  return page.evaluate(async root => {
    const { violations } = await window.axe.run(document.querySelector(root), {
      resultTypes: ['violations'],
    });
    return violations.flatMap(({ id, nodes }) =>
      nodes.slice(0, 3).map(node => `${id} ${node.target.join(' ')} ${node.any[0]?.message ?? ''}`),
    );
  }, root);
};

const visit = async (browser, { name, size, night, big }) => {
  const shots = [],
    session = await open(browser, { size, night, big, store }),
    { page } = session,
    tools = seaTools(page),
    wait = ms => page.waitForTimeout(ms);
  const scene = async (label, root) => {
    const found = await page.evaluate(probe, root);
    check(`${name} ${label}: nothing sticks out`, !found.wide.length, found.wide.join(' | '));
    check(
      `${name} ${label}: buttons inside, uncovered`,
      !found.hidden.length,
      found.hidden.join(' | '),
    );
    check(`${name} ${label}: targets 44 px`, !found.small.length, found.small.join(' | '));
    check(`${name} ${label}: no text cut off`, !found.cut.length, found.cut.join(' | '));
    const faults = await accessible(session, root);
    check(`${name} ${label}: axe finds nothing`, !faults.length, faults.join(' | '));
    if (label === 'quay' || label === 'captain') {
      const sun = await page.evaluate(sunButton);
      check(`${name} ${label}: the sun button is whole and uncovered, or out of view`, !sun, sun);
    }
    const file = path.join(WORK, `${name}-${shots.length}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
  };
  const card = async (label, opener) => {
    await opener();
    await page.waitForSelector('dialog[open]');
    await wait(350);
    await scene(label, 'dialog[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[open]', { state: 'detached' });
  };
  try {
    await page.waitForSelector('.kaj-stop button');
    await wait(1200);
    await scene('quay', 'body');
    await page.locator('.stop-kaptajn').dispatchEvent('click');
    await page.waitForSelector('.dialogue, .talk, [role="dialog"]:visible');
    await wait(2200);
    await scene('captain', 'body');
    await page.keyboard.press('Escape');
    await card('chart', () => page.keyboard.press('k'));
    await card('board', () => page.locator('.stop-tavle').dispatchEvent('click'));
    await card('shop', () => page.locator('.stop-baadhus').dispatchEvent('click'));
    await tools.cast();
    await tools.put(98, -135, 0, 0);
    await tools.run(
      `(window.havet.radio.say('Mågens siger, det er den vej.', { urgent: true }), 1)`,
    );
    await tools.sim(1.5);
    await tools.put(98, -168 + 34, 0, 0);
    await tools.dock('ost');
    await tools.offered('land');
    await page.evaluate(() => window.havet.voyage().start());
    await wait(900);
    await scene('sailing', 'body');
    await card('what now', () => page.click('#maal'));
    await page.locator('#knap-kikkert').dispatchEvent('click');
    await wait(600);
    await scene('binoculars', 'body');
    await page.locator('#knap-kikkert').dispatchEvent('click');
    await tools.sim(0.5);
    await page.evaluate(() => void window.havet.voyage().finish('smoer', { perfect: true }));
    await wait(600);
    await scene('reward', '#praemie');
    await page.click('#praemie button');
    await page.waitForSelector('#praemie', { state: 'hidden' });
    await tools.dock('ost');
    check(`${name}: landing is offered again`, await tools.pick('land'));
    await tools.sim(4, `document.body.dataset.sted === 'land'`);
    await page.waitForSelector('#land .fl-tilbage');
    await page.waitForSelector('#soen', { state: 'hidden' });
    await wait(900);
    await scene('land mission', '#land');
    const errors = session.errors.filter(text => !text.startsWith('Applying inline style'));
    check(`${name}: no console errors`, !errors.length, errors.slice(0, 2).join(' | '));
  } catch (error) {
    check(
      `${name}: ran to the end`,
      false,
      error.message
        .split('\n')
        .slice(0, process.env.TIDER ? 25 : 1)
        .join(' / '),
    );
  }
  await session.context.close();
  if (shots.length) sheet(name, shots, size);
};

(async () => {
  fs.mkdirSync(SHEETS, { recursive: true });
  const browser = await launch(),
    queue = SIZES.filter(entry => !ONLY.length || ONLY.includes(entry.name)),
    lane = async () => {
      while (queue.length) await visit(browser, queue.shift());
    };
  await Promise.all([lane(), lane(), lane(), lane()]);
  await browser.close();
  fs.rmSync(WORK, { recursive: true, force: true });
  finish();
})();
