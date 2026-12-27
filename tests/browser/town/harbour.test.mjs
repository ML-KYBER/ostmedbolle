import { chromium, webkit } from '../../support/browsers.mjs';
import { siteAddress } from '../../support/server.mjs';
import { standStill, walkTo } from '../../support/town/walk.mjs';
import { createSuite, wanted } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const SIZES = [
  [320, 568],
  [390, 844],
  [430, 932],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
];
const DAY = 'rgb(154, 213, 243)';
const NIGHT = 'rgb(42, 60, 120)';
const FLAGS = ['bmo-by', 'bmo-holger-hej', 'bmo-herold', 'bmo-lulu', 'bmo-vogter'];

const { check, finish } = createSuite();
const wait = (page, ms) => page.waitForTimeout(ms);
const small = ([width, height]) => width < 700 || height < 500;

/** Writes down how the page was handed over to the next one. */
const listen = () => {
  addEventListener('pagereveal', event => {
    window.__change = event.viewTransition ? '' : 'none';
    event.viewTransition?.ready.then(
      () => {
        window.__change = document
          .getAnimations()
          .filter(a => /-(old|new)\(root\)$/.test(a.effect?.pseudoElement))
          .map(a => a.animationName)
          .sort()
          .join(' ');
      },
      () => (window.__change = 'none'),
    );
  });
};

const open = async (browser, [width, height], { calm = false, first = false } = {}) => {
  const consent = { v: 1, valg: 'nej', tid: Date.now() };
  const known = Object.fromEntries(FLAGS.map(flag => [flag, '1']));
  const visitor = await openVisitor(browser, BASE, {
    device: {
      viewport: { width, height },
      hasTouch: small([width, height]),
      reducedMotion: calm ? 'reduce' : 'no-preference',
    },
    first: true,
    store: {
      'bmo-mode': 'light',
      'bmo-rum': '1',
      ...(first ? {} : { 'bmo-samtykke': consent, ...known }),
    },
    session: { 'bmo-nyhed-vist': '1' },
  });
  const { context, page, troubles: errors } = visitor;
  await context.addInitScript(listen);
  await page.goto(`${BASE}/`);
  return { page, context, errors };
};

const ready = async page => {
  await page.waitForSelector('.gade.spil .by-chip');
  await walkTo(page, 0, true);
  await wait(page, 900);
};

const scroll = async (page, to) => {
  await page.evaluate(async to => {
    document.querySelector('.gade-strip').scrollLeft = to;
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  }, to);
  await wait(page, 120);
};

const look = page =>
  page.evaluate(() => {
    const find = s => document.querySelector(s);
    const x = el => new DOMMatrix(getComputedStyle(el).transform).e;
    const layer = find('.gade-havn');
    const scale = layer.offsetWidth / 1280;
    const castle = find('.univers-kort > .borg').getBoundingClientRect();
    const seen = [layer, ...layer.querySelectorAll('.havn-krop, .havn-krop > svg, .havn-baad')];
    return {
      sx: find('.gade-strip').scrollLeft,
      scale,
      harbour: x(layer),
      houses: x(find('.gade-bagby')),
      castle: [castle.left, castle.right],
      clear: Math.min(...seen.map(el => Number(getComputedStyle(el).opacity))),
      hidden: getComputedStyle(layer).visibility === 'hidden',
      asleep: find('.havn-vej').classList.contains('slumrer'),
      wide: document.documentElement.scrollWidth - innerWidth,
    };
  });

const walk = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')}`;
  const { page, context, errors } = await open(browser, size);
  await ready(page);
  const start = (await look(page)).sx;
  check(`${tag} no harbour hint before he has been there`, !(await page.$('.havn-vink')));
  const rows = [];
  for (const share of [1, 0.8, 0.6, 0.4, 0.2, 0]) {
    await scroll(page, Math.round(start * share));
    rows.push(await look(page));
  }
  const gaps = rows.map(row => (row.houses - row.harbour) / row.scale);
  check(
    `${tag} nothing in the harbour is see-through`,
    rows.every(r => r.clear === 1 && !r.hidden),
  );
  check(
    `${tag} harbour and houses move as one`,
    Math.max(...gaps) - Math.min(...gaps) < 1.5,
    gaps.map(g => g.toFixed(1)).join(' '),
  );
  check(
    `${tag} the first tree and house stand on the quay`,
    gaps[0] > 185 && gaps[0] < 330,
    gaps[0].toFixed(0),
  );
  check(
    `${tag} lighthouse and boat are in view at the barrier`,
    rows[5].harbour + 160 * rows[5].scale > 0 &&
      rows[5].harbour + 545 * rows[5].scale < size[0] &&
      rows[5].harbour + 440 * rows[5].scale < rows[5].castle[0] + 40,
    JSON.stringify(rows[5]),
  );
  check(
    `${tag} no sideways scroll`,
    rows.every(r => r.wide <= 0),
  );
  await scroll(page, start * 6);
  const far = await look(page);
  check(
    `${tag} deep in the town the harbour is out of the picture`,
    far.hidden || far.harbour + 960 * far.scale <= Math.max(0, far.castle[1]) + 2,
    JSON.stringify(far),
  );
  check(
    `${tag} no errors`,
    !errors.length && !(await page.evaluate(() => window.__violations.length)),
    errors[0],
  );
  await context.close();
};

const stroll = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} on foot`;
  const { page, context } = await open(browser, size);
  await ready(page);
  await page.evaluate(() => {
    const find = s => document.querySelector(s);
    const [layer, houses, body] = ['.gade-havn', '.gade-bagby', '.havn-krop'].map(find);
    const x = el => new DOMMatrix(el.style.transform).e;
    window.__walk = [];
    const step = () => {
      const see = Math.min(...[layer, body].map(el => Number(getComputedStyle(el).opacity)));
      window.__walk.push([x(layer), x(houses) - x(layer), see]);
      requestAnimationFrame(step);
    };
    step();
  });
  await page.keyboard.press('ArrowLeft');
  const hint = await page.waitForSelector('.havn-vink.vist', { timeout: 9000 }).catch(() => null);
  check(`${tag} the harbour hint shows at the barrier`, hint);
  const steps = await page.evaluate(() => window.__walk);
  const gaps = steps.map(([, gap]) => gap);
  const moves = steps.slice(1).map(([at], i) => at - steps[i][0]);
  check(`${tag} the harbour moved`, moves.filter(m => m > 0.05).length > 10, moves.length);
  check(`${tag} never back and forth`, Math.min(...moves) > -0.2, Math.min(...moves));
  check(`${tag} never see-through`, Math.min(...steps.map(([, , see]) => see)) === 1);
  check(`${tag} glued to the houses`, Math.max(...gaps) - Math.min(...gaps) < 0.3);
  await context.close();
};

const click = async (browser, kind, size, away) => {
  const tag = `${kind} ${size.join('x')} ${away ? 'from the castle' : 'at the barrier'}`;
  const { page, context } = await open(browser, size);
  await ready(page);
  if (!away) await scroll(page, 0);
  await wait(page, 300);
  const point = await page.evaluate(() => {
    const strip = document.querySelector('.havn-vej').getBoundingClientRect();
    const x = Math.max(12, strip.right - 60);
    const y = strip.bottom - 60;
    return { x, y, link: Boolean(document.elementFromPoint(x, y)?.closest('.havn-vej')) };
  });
  check(`${tag} the harbour can be clicked`, point.link, JSON.stringify(point));
  await (small(size) ? page.touchscreen.tap(point.x, point.y) : page.mouse.click(point.x, point.y));
  const there = await page.waitForURL(/\/havet\/?/, { timeout: 9000 }).then(
    () => true,
    () => false,
  );
  check(`${tag} leads to the sea`, there, page.url());
  const change = () =>
    page
      .waitForFunction(() => window.__change, null, { timeout: 4000 })
      .then(value => value.jsonValue())
      .catch(() => 'not told');
  const out = await change();
  check(`${tag} the town melts into the sea`, /^(rejse-ind rejse-ud|none)$/.test(out), out);
  await wait(page, 1500);
  await page.evaluate(() => document.querySelector('#knap-hjem').click());
  await page.waitForURL(url => url.pathname === '/', { timeout: 9000 });
  const home = await change();
  check(`${tag} the sea melts into the town`, /^(havet-ud havnen-ind|none)$/.test(home), home);
  await context.close();
};

const chase = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} during the chase`;
  const { page, context } = await open(browser, size);
  await ready(page);
  await scroll(page, 0);
  await page.evaluate(() => document.documentElement.classList.add('jagt'));
  await wait(page, 200);
  const label = await page.getAttribute('.havn-vej', 'aria-label');
  check(`${tag} the harbour says it is closed`, /lukket/.test(label), label);
  await page.evaluate(() => document.querySelector('.havn-vej').click());
  await wait(page, 2200);
  check(`${tag} a click stays in the town`, !page.url().includes('/havet'), page.url());
  await context.close();
};

const calm = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} reduced motion`;
  const { page, context } = await open(browser, size, { calm: true });
  await ready(page);
  const { sx: start } = await look(page);
  const still = [];
  for (const at of [0, start * 0.5, start, start * 1.6, start * 2.4]) {
    await scroll(page, Math.round(at));
    await wait(page, 500);
    const row = await look(page);
    const covered = row.castle[1] >= row.harbour + 960 * row.scale;
    still.push(row.harbour);
    check(
      `${tag} at ${Math.round(at)} the harbour shows only while the castle hides its end`,
      row.clear === (covered ? 1 : 0) && row.asleep === !covered,
      JSON.stringify(row),
    );
    if (!at) check(`${tag} the harbour is there at the barrier`, row.clear === 1);
  }
  check(
    `${tag} the harbour stands still`,
    new Set(still.map(x => x.toFixed(1))).size === 1,
    still.join(' '),
  );
  await context.close();
};

const dusk = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} night`;
  const { page, context } = await open(browser, size);
  await ready(page);
  await scroll(page, 0);
  const water = () =>
    page.evaluate(() =>
      getComputedStyle(document.querySelector('.gade-havn')).getPropertyValue('--havn-vand-1'),
    );
  check(`${tag} the water starts in its day colour`, (await water()) === DAY, await water());
  await page.evaluate(() => {
    document.documentElement.classList.remove('dawn');
    document.documentElement.classList.add('dark');
  });
  await wait(page, 600);
  const middle = await water();
  check(`${tag} the water changes gradually`, middle !== DAY && middle !== NIGHT, middle);
  await wait(page, 1400);
  check(`${tag} the water ends in its night colour`, (await water()) === NIGHT, await water());
  await context.close();
};

const welcome = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} first visit`;
  const { page, context } = await open(browser, size, { first: true });
  await page.waitForSelector('html.velkomst .gade-havn', { state: 'attached' });
  const state = () =>
    page.evaluate(() => {
      const layer = document.querySelector('.gade-havn');
      const style = getComputedStyle(layer);
      return [style.visibility, Number(style.opacity)];
    });
  check(`${tag} the harbour waits behind the clouds`, (await state())[0] === 'hidden');
  await wait(page, 1500);
  await (small(size) ? page.tap('.velkomst-vink') : page.click('.velkomst-vink'));
  await page.waitForSelector('.dialogue-knap');
  await wait(page, 2600);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.documentElement.classList.contains('velk-rejs'));
  const apart = await page.evaluate(
    () =>
      new Promise(resolve => {
        const [harbour, houses] = ['.gade-havn', '.gade-bagby'].map(s => document.querySelector(s));
        const from = performance.now();
        let most = 0;
        const step = () => {
          const gap =
            Number(getComputedStyle(harbour).opacity) - Number(getComputedStyle(houses).opacity);
          most = Math.max(most, Math.abs(gap));
          if (performance.now() - from < 2500) requestAnimationFrame(step);
          else resolve(most);
        };
        step();
      }),
  );
  check(`${tag} harbour and houses appear together`, apart < 0.05, apart.toFixed(2));
  await page.waitForFunction(() => !document.documentElement.classList.contains('velkomst'), null, {
    timeout: 15000,
  });
  await wait(page, 600);
  const [visibility, opacity] = await state();
  check(
    `${tag} the harbour is there after the welcome`,
    visibility === 'visible' && opacity === 1,
    `${visibility} ${opacity}`,
  );
  await context.close();
};

/** Whether he stands at the barrier, and has not set off for the boats. */
const atBarrier = async page => {
  if (page.url().includes('/havet')) return false;
  await standStill(page);
  return page.evaluate(async street => {
    const [floor] = (await import(street)).streetEnds();
    const gade = document.querySelector('.gade');
    return Math.abs(window.__at - floor) < 3 && !gade.matches('.havn-ud');
  }, '/assets/js/street/street.js');
};

const onFoot = async (browser, size, options) => {
  const visit = await open(browser, size, options);
  const { page } = visit;
  await ready(page);
  await page.evaluate(() =>
    document
      .querySelector('.gade')
      .addEventListener('street:step', ({ detail }) => (window.__at = detail.at)),
  );
  return visit;
};

const sails = page =>
  page.waitForURL(/\/havet\/?$/, { timeout: 9000 }).then(
    () => true,
    () => false,
  );

/**
 * A finger that lands in the middle of the street and pulls it `distance` to the side.
 * WebKit on a computer cannot make touch events, so these are plain ones with the same parts.
 */
const drag = (page, distance) =>
  page.evaluate(async distance => {
    const strip = document.querySelector('.gade-strip');
    const y = innerHeight * 0.45;
    const x = innerWidth * 0.4;
    const fire = (type, clientX) => {
      const touch = { identifier: 1, clientX, clientY: y };
      const touches = type === 'touchend' ? [] : [touch];
      const event = new Event(type, { bubbles: true, cancelable: true });
      strip.dispatchEvent(Object.assign(event, { touches, changedTouches: [touch] }));
    };
    fire('touchstart', x);
    for (let i = 1; i <= 12; i++) {
      await new Promise(requestAnimationFrame);
      fire('touchmove', x + (distance * i) / 12);
    }
    await new Promise(resolve => setTimeout(resolve, 120));
    fire('touchend', x + distance);
  }, distance);

const roll = async (page, distance) => {
  for (let i = 0; i < 30; i++) {
    await page.mouse.wheel(distance / 30, 0);
    await wait(page, 16);
  }
};

/** The first push stops at the barrier, the next one goes down to the boats. */
const twoPushes = async (browser, tag, size, push) => {
  const { page, context } = await onFoot(browser, size);
  await wait(page, 600);
  await push(page);
  check(`${tag} stops at the barrier`, await atBarrier(page), page.url());
  await push(page);
  check(`${tag} goes to the sea the second time`, await sails(page), page.url());
  await context.close();
};

const pushes = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} walking in,`;
  const key = page => page.keyboard.press('ArrowLeft', { delay: 60 });
  await twoPushes(browser, `${tag} a tap on the key`, size, key);
  if (small(size)) {
    const arrow = page => page.locator('.gade-pil.venstre').tap();
    await twoPushes(browser, `${tag} the round arrow`, size, arrow);
    await twoPushes(browser, `${tag} a drag`, size, page => drag(page, 380));
    return;
  }
  const over = async page => page.mouse.move(size[0] / 2, size[1] / 2);
  const notch = page => over(page).then(() => page.mouse.wheel(0, -120));
  await twoPushes(browser, `${tag} a notch of the wheel`, size, notch);
  const swipe = page => over(page).then(() => roll(page, -900));
  await twoPushes(browser, `${tag} two fingers`, size, swipe);
};

const smallMoves = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} at the barrier,`;
  const { page, context } = await onFoot(browser, size);
  await page.keyboard.press('ArrowLeft');
  await atBarrier(page);
  if (small(size)) {
    await drag(page, 20);
    check(`${tag} a twitch of the finger leaves him there`, await atBarrier(page));
    await drag(page, -160);
    check(`${tag} a drag the other way walks back to town`, !(await atBarrier(page)));
  } else {
    await page.mouse.move(size[0] / 2, size[1] / 2);
    await page.mouse.wheel(-20, 0);
    check(`${tag} a twitch of the wheel leaves him there`, await atBarrier(page));
    await page.keyboard.press('ArrowRight');
    check(`${tag} the other way walks back to town`, !(await atBarrier(page)));
  }
  await context.close();
};

const pressed = async page => {
  const box = await page.locator('.gade-pil.venstre').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
};

const holding = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')}`;
  const holds = { 'the key': page => page.keyboard.down('ArrowLeft'), 'the round arrow': pressed };
  for (const [name, hold] of Object.entries(holds)) {
    const { page, context } = await onFoot(browser, size);
    await hold(page);
    check(`${tag} holding ${name} walks straight in`, await sails(page), page.url());
    await context.close();
  }
};

const closed = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} during the chase,`;
  const { page, context } = await onFoot(browser, size);
  await page.evaluate(() => document.documentElement.classList.add('jagt'));
  await page.keyboard.down('ArrowLeft');
  const line = await page.waitForSelector('.havn-vink.vist.lukket', { timeout: 9000 }).then(
    tag => tag.textContent(),
    () => '',
  );
  await wait(page, 1200);
  await page.keyboard.up('ArrowLeft');
  check(`${tag} the barrier says the harbour is closed`, /lukket/.test(line), line);
  const held = await atBarrier(page);
  check(`${tag} the barrier holds`, held, page.url());
  if (!held) return context.close();
  await page.keyboard.press('ArrowLeft');
  await wait(page, 2200);
  check(`${tag} it holds the second time too`, !page.url().includes('/havet'), page.url());
  await context.close();
};

const goesBack = async (browser, kind, size, options) => {
  const tag = `${kind} ${size.join('x')}${options?.calm ? ' reduced motion' : ''} back button,`;
  const { page, context } = await onFoot(browser, size, options);
  await page.keyboard.press('ArrowLeft');
  await atBarrier(page);
  await page.keyboard.press('ArrowLeft');
  const away = await sails(page);
  check(`${tag} he is at sea`, away, page.url());
  if (!away) return context.close();
  await wait(page, 1200);
  await page.goBack();
  await page.waitForSelector('.gade.spil .by-chip');
  await wait(page, 2500);
  const here = await page.evaluate(async street => {
    const [floor] = (await import(street)).streetEnds();
    const [strip, walker] = ['.gade-strip', '.bollenaut'].map(s => document.querySelector(s));
    const home = parseFloat(getComputedStyle(strip.parentElement).getPropertyValue('--gaa')) / 100;
    const box = walker.getBoundingClientRect();
    return box.left + box.width / 2 + strip.scrollLeft - innerWidth * home - floor;
  }, '/assets/js/street/street.js');
  check(`${tag} he stands at the barrier`, Math.abs(here) < 4, here);
  check(`${tag} and stays there`, new URL(page.url()).pathname === '/', page.url());
  await page.reload();
  await ready(page);
  check(`${tag} the mark is used once`, !(await page.evaluate(() => history.state?.harbour)));
  await context.close();
};

const calmWay = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} reduced motion,`;
  const { page, context } = await onFoot(browser, size, { calm: true });
  const arrow = page.locator('.gade-pil.venstre');
  await arrow.click();
  check(`${tag} the arrow goes to the barrier at once`, await atBarrier(page));
  await arrow.click();
  check(`${tag} the next press opens the harbour`, await sails(page), page.url());
  await context.close();
};

/** Turns a mouse wheel up twice in the first second the town is back. */
const rollOnReturn = () =>
  addEventListener('pageshow', () => {
    const shown = performance.now();
    window.__rolls = 0;
    const roll = () => {
      if (performance.now() - shown > 900) return;
      const event = new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true });
      document.querySelector('.gade').dispatchEvent(event);
      window.__rolls++;
    };
    const start = () => {
      if (!document.querySelector('.gade-strip.styret')) return requestAnimationFrame(start);
      roll();
      setTimeout(roll, 450);
    };
    requestAnimationFrame(start);
  });

const stillRolling = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} back button with a rolling wheel,`;
  const { page, context } = await onFoot(browser, size);
  await page.keyboard.press('ArrowLeft');
  await atBarrier(page);
  await page.evaluate(rollOnReturn);
  await context.addInitScript(rollOnReturn);
  await page.keyboard.press('ArrowLeft');
  check(`${tag} he is at sea`, await sails(page), page.url());
  await wait(page, 1200);
  await page.goBack();
  await page.waitForFunction(() => window.__rolls);
  await wait(page, 2500);
  const home = new URL(page.url()).pathname === '/';
  const stands = home && !(await page.$('.gade.havn-ud'));
  check(`${tag} he stays in town`, stands, page.url());
  await context.close();
};

const mapOnItsWay = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} while the map is loading,`;
  const { page, context } = await onFoot(browser, size);
  const frames = () => page.locator('.kortlag iframe').count();
  await page.route('**/kort/js/**', () => {});
  await page.waitForSelector('.kortlag iframe', { state: 'attached', timeout: 9000 });
  await page.keyboard.press('ArrowLeft');
  await atBarrier(page);
  check(`${tag} the map is still on its way`, (await frames()) === 1);
  await page.keyboard.press('ArrowLeft');
  await page.waitForSelector('.gade.havn-ud');
  check(`${tag} it lets go when he leaves`, (await frames()) === 0);
  check(`${tag} he gets to the sea`, await sails(page), page.url());
  await context.close();
};

const board = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} the board,`;
  const { page, context } = await open(browser, size);
  await ready(page);
  const there = await page.$('.gadeskilt .mod-havnen');
  check(`${tag} it is there`, there);
  if (!there) return context.close();
  const read = () =>
    page.evaluate(() => {
      const [town, harbour] = [...document.querySelectorAll('.gadeskilt b')].map(b => {
        const { left, right, top, bottom } = b.getBoundingClientRect();
        return { left, right, top, bottom, size: parseFloat(getComputedStyle(b).fontSize) };
      });
      return { town, harbour, text: document.querySelector('.mod-havnen').textContent };
    });
  const start = await read();
  const cut = [start.town, start.harbour].some(b => b.right > 20 && b.left < 0);
  check(`${tag} it is whole or out of the picture at the castle`, !cut, JSON.stringify(start));
  await scroll(page, 0);
  await walkTo(page, 0, true);
  await page.keyboard.press('ArrowLeft');
  await standStill(page);
  const { town, harbour, text } = await read();
  check(`${tag} it says Havnen`, text === 'Havnen', text);
  check(
    `${tag} it hangs under Bollebyen`,
    harbour.top >= town.bottom && harbour.top < town.bottom + 24,
  );
  check(
    `${tag} it is in the picture at the barrier, large enough to read`,
    harbour.left >= 0 && harbour.right <= size[0] && harbour.size >= 16 && harbour.size < town.size,
    JSON.stringify(harbour),
  );
  await context.close();
};

const kinds = [
  ['Chromium', chromium],
  ['WebKit', webkit],
].filter(([kind]) => wanted(kind));
await Promise.all(
  kinds.map(async ([kind, type]) => {
    const browser = await type.launch();
    const desk = [1440, 900];
    const phone = [390, 844];
    const jobs = [
      ...SIZES.map(size => () => walk(browser, kind, size)),
      ...[desk, phone, [844, 390], [768, 1024]].map(size => () => stroll(browser, kind, size)),
      () => click(browser, kind, desk, true),
      () => click(browser, kind, desk, false),
      () => click(browser, kind, phone, false),
      () => click(browser, kind, [844, 390], true),
      () => chase(browser, kind, phone),
      ...[desk, phone].flatMap(size => [
        () => pushes(browser, kind, size),
        () => smallMoves(browser, kind, size),
        () => closed(browser, kind, size),
        () => goesBack(browser, kind, size),
        () => goesBack(browser, kind, size, { calm: true }),
        () => calmWay(browser, kind, size),
      ]),
      () => holding(browser, kind, desk),
      () => stillRolling(browser, kind, desk),
      () => mapOnItsWay(browser, kind, phone),
      ...[[320, 568], phone, [844, 390], [1313, 616], desk].map(
        size => () => board(browser, kind, size),
      ),
      ...[desk, phone, [844, 390], [1024, 768]].map(size => () => calm(browser, kind, size)),
      () => dusk(browser, kind, desk),
      () => welcome(browser, kind, desk),
      () => welcome(browser, kind, phone),
    ];
    const lane = async () => {
      while (jobs.length) await jobs.shift()();
    };
    await Promise.all([lane(), lane(), lane()]);
    await browser.close();
  }),
);
finish();
