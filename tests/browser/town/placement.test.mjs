import { chromium, webkit } from '../../support/browsers.mjs';
import { overlaps, rectOf } from '../../support/geometry.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite, wanted } from '../../support/suite.mjs';
import { walkTo } from '../../support/town/walk.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();

const SIZES = [
  [chromium, 1440, 760],
  [chromium, 1440, 900],
  [chromium, 1920, 1080],
  [chromium, 1366, 650],
  [webkit, 390, 844],
  [webkit, 320, 568],
  [webkit, 844, 390],
];
const SMAGSPROFILEN = 3;
const BOLLETEKET = 4;
const KIOSKEN = 15;

const standAt = async (page, stop) => {
  await walkTo(page, stop, true);
  await page.waitForTimeout(900);
};

const lightSigns = page =>
  page.evaluate(async () => {
    for (const door of document.querySelectorAll('.borg :is(.sal, .sol-port)'))
      door.classList.add('vist');
    await new Promise(resolve => setTimeout(resolve, 900));
  });

const boxesOf = (page, selector) =>
  page.evaluate(
    name =>
      [...document.querySelectorAll(name)].map(el => {
        el.style.animation = 'none';
        const { left, right, top, bottom } = el.getBoundingClientRect();
        el.style.animation = '';
        return { shown: getComputedStyle(el).opacity === '1', left, right, top, bottom };
      }),
    selector,
  );

const wear = (page, hat) =>
  page.evaluate(async id => (await import('/assets/js/kiosk/hats.js')).wearHat(id), hat);

const cheese = async (page, roomForHat) => {
  const hangsClear = async name => {
    const slices = await boxesOf(page, '.spil-ost .skive');
    const signs = await boxesOf(page, '.sal b');
    const touching = signs.flatMap(sign => slices.filter(slice => overlaps(slice, sign)));
    check(name, slices.length > 0 && touching.length === 0, { signs, touching });
  };
  await hangsClear('the cheese hangs clear of the door signs');
  if (!roomForHat) return;
  await wear(page, 'viking');
  await hangsClear('the cheese hangs clear when a hat lifts the signs');
  await wear(page, null);
};

const signpost = async page => {
  await standAt(page, KIOSKEN);
  const posts = await page.evaluate(() =>
    [...document.querySelectorAll('.vejskilt')].map(post => ({
      land: post.closest('li').classList[0],
      boards: [...post.querySelectorAll('b')].map(board => board.textContent).join(),
      hidden: post.getAttribute('aria-hidden'),
    })),
  );
  check(
    'one signpost, where Skyggelandet begins',
    posts.length === 1 && posts[0].land === 'skygge' && posts[0].hidden === 'true',
    posts,
  );
  check('it points to both places', posts[0]?.boards === 'Skyggeborgen,Bolleflugten', posts);
  const names = ['.vejskilt', '.vejskilt b', '.vejskilt b + b', '.h-kiosk', '.vogter'];
  names.push('use[href$="#tp-skygge-lanterne"]');
  const [post, first, second, ...others] = await Promise.all(names.map(name => rectOf(page, name)));
  check(
    'each name fits its board',
    [first, second].every(name => name?.left >= post.left && name.right <= post.right),
    { post, first, second },
  );
  check('it leaves Kiosken, Vogteren and the lantern free', !others.some(o => overlaps(o, post)), {
    post,
    others,
  });
};

const castleSigns = async page => [
  ...(await boxesOf(page, '.sal b')),
  ...(await boxesOf(page, '.sol-port b')),
];

const keepApart = signs => {
  const shown = signs.filter(sign => sign.shown);
  return !shown.some((sign, i) => shown.slice(i + 1).some(other => overlaps(sign, other)));
};

const doorSigns = async (page, touch) => {
  await standAt(page, SMAGSPROFILEN);
  const signs = await castleSigns(page);
  check(
    'both door signs hang at one height',
    Math.abs(signs[0].bottom - signs[1].bottom) <= 1,
    signs,
  );
  check('the room he stands at shows its sign', signs[1].shown, signs);
  check('no sign on the castle touches another', keepApart(signs), signs);
  if (touch) return;
  await page.hover('.borg .s1');
  await page.waitForTimeout(600);
  const pointed = await castleSigns(page);
  check(
    'the door under the mouse shows its name, clear of the others',
    pointed[0].shown && keepApart(pointed),
    pointed,
  );
};

const lulu = async page => {
  await standAt(page, BOLLETEKET);
  const drawn = house => `.h-${house} .facade use`;
  const names = ['.lulu', drawn('tek'), '.bollenaut', '.ting.soejle', drawn('kasino')];
  const [she, home, ...others] = await Promise.all(names.map(name => rectOf(page, name)));
  check(
    'Lulu stands before her own house',
    she.left >= home.left - she.width * 0.1 && she.right <= home.right,
    { she, home },
  );
  check(
    'Lulu leaves the Bollenaut, the column and Kasinoet free',
    !others.some(other => overlaps(she, other)),
    { she, others },
  );
};

const drawbridges = async page => {
  const gates = await page.evaluate(() =>
    ['.borg', '.skyggeborg'].map(name => {
      const castle = document.querySelector(name);
      const port = castle.querySelector('.port');
      const light = port.querySelector('.port-lys').getBoundingClientRect();
      return {
        free: (port.getBoundingClientRect().bottom - light.bottom) / castle.offsetWidth,
        fill: getComputedStyle(port).backgroundColor,
      };
    }),
  );
  check(
    'nothing in the two gates covers the drawbridge',
    gates.every(({ free, fill }) => free > 0.05 && fill === 'rgba(0, 0, 0, 0)'),
    gates,
  );
};

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  for (const [, width, height] of SIZES.filter(([own]) => own === engine)) {
    const size = `${width}x${height}`;
    if (!wanted(size)) continue;
    begin(size);
    const touch = engine === webkit;
    const viewport = { width, height };
    const { page, troubles, close } = await openVisitor(browser, BASE, {
      device: { viewport, screen: viewport, hasTouch: touch, isMobile: touch },
      store: { 'bmo-hatte': ['viking'] },
    });
    await page.goto(`${BASE}/`);
    await page.waitForSelector('.spil-ost .skive', { state: 'attached' });
    await page.waitForTimeout(1200);
    await lightSigns(page);
    await cheese(page, width > 320);
    await signpost(page);
    await doorSigns(page, touch);
    await lulu(page);
    await drawbridges(page);
    check('no errors', troubles.length === 0, troubles.join(' | '));
    await close();
  }
  await browser.close();
}
finish();
